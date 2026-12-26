/** Durable per-root-session swarm roster and message board. */

import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const FORMAT_VERSION = 1
const DEFAULT_TITLE = 'Untitled swarm'
const LOCK_TIMEOUT_MS = 10_000
const LOCK_STALE_MS = 30_000
const INVALID_LOCK_STALE_MS = 1_000
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4))

function now() {
  return new Date().toISOString()
}

function sleep(ms) {
  Atomics.wait(SLEEP_BUFFER, 0, 0, ms)
}

function fileFor(rootId) {
  return `${createHash('sha256').update(rootId).digest('hex').slice(0, 32)}.json`
}

function processAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM means the process exists but belongs to someone else.
    return error !== null && typeof error === 'object' && error.code === 'EPERM'
  }
}

function freshState(rootId) {
  const at = now()
  return {
    format: FORMAT_VERSION,
    rootId,
    title: DEFAULT_TITLE,
    createdAt: at,
    updatedAt: at,
    nextSeq: 1,
    members: [],
    posts: [],
  }
}

/**
 * The board is plugin-owned state, not Session history.
 *
 * Every operation reloads the file under a cross-process lock, so a stale
 * in-memory object from a previous plugin instance (or another DSH process
 * sharing DSH_HOME) can never overwrite newer posts or roll back nextSeq.
 * The lock only covers synchronous disk work; callers may not return promises
 * from a mutator.
 */
export class BoardStore {
  constructor({ dataDir, maxPosts = 1000, lockTimeoutMs = LOCK_TIMEOUT_MS }) {
    if (typeof dataDir !== 'string' || dataDir.length === 0) throw new Error('dataDir is required')
    if (!Number.isSafeInteger(maxPosts) || maxPosts < 1) throw new Error('maxPosts must be a positive integer')
    this.dataDir = dataDir
    this.maxPosts = maxPosts
    this.lockTimeoutMs = lockTimeoutMs
    fs.mkdirSync(dataDir, { recursive: true })
  }

  pathFor(rootId) {
    return path.join(this.dataDir, fileFor(rootId))
  }

  lockPathFor(rootId) {
    return `${this.pathFor(rootId)}.lock`
  }

  /** Read the latest persisted state, creating an empty board under the lock when absent. */
  ensure(rootId) {
    return this.#withFileLock(rootId, () => {
      const state = this.#load(rootId)
      if (state !== undefined) return state
      const created = freshState(rootId)
      this.#write(created)
      return created
    })
  }

  /** Read the latest persisted state without creating a board for a session that has none. */
  peek(rootId) {
    return this.#withFileLock(rootId, () => this.#load(rootId) ?? null)
  }

  /**
   * Atomically read-modify-write the latest persisted state. The mutator is
   * synchronous and receives a fresh object; returning a Promise is an error.
   * Returns both the persisted state and the mutator's result.
   */
  mutate(rootId, mutator) {
    return this.#withFileLock(rootId, () => {
      const state = this.#load(rootId) ?? freshState(rootId)
      const result = mutator(state)
      if (result !== null && typeof result === 'object' && typeof result.then === 'function') {
        throw new Error('BoardStore.mutate() callback must be synchronous.')
      }
      state.updatedAt = now()
      this.#write(state)
      return { state, result }
    })
  }

  /**
   * Append a post, assign its monotonically increasing seq, and trim retained
   * history to maxPosts (seq numbers are never reused).
   */
  addPost(rootId, { author, authorId, text, kind }) {
    return this.mutate(rootId, (state) => {
      const post = {
        seq: state.nextSeq,
        ts: now(),
        author,
        ...(authorId === undefined ? {} : { authorId }),
        ...(kind === undefined ? {} : { kind }),
        text,
      }
      state.nextSeq += 1
      state.posts.push(post)
      if (state.posts.length > this.maxPosts) state.posts.splice(0, state.posts.length - this.maxPosts)
      return post
    }).result
  }

  #load(rootId) {
    const file = this.pathFor(rootId)
    let raw
    try {
      raw = fs.readFileSync(file, 'utf8')
    } catch (error) {
      if (error !== null && typeof error === 'object' && error.code === 'ENOENT') return undefined
      throw new Error(`Cannot read swarm state ${file}: ${error instanceof Error ? error.message : String(error)}`)
    }
    let state
    try {
      state = JSON.parse(raw)
    } catch (error) {
      throw new Error(`Swarm state ${file} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
    }
    this.#assertShape(state, rootId, file)
    return state
  }

  #assertShape(state, rootId, file) {
    const invalid = (why) => {
      throw new Error(`Swarm state ${file} is invalid: ${why}`)
    }
    if (state === null || typeof state !== 'object') invalid('not an object')
    if (state.format !== FORMAT_VERSION) invalid(`unsupported format ${String(state.format)}`)
    if (state.rootId !== rootId) invalid('rootId does not match')
    if (typeof state.title !== 'string') invalid('title is not a string')
    if (!Number.isSafeInteger(state.nextSeq) || state.nextSeq < 1) invalid('nextSeq is invalid')
    if (!Array.isArray(state.members)) invalid('members is not an array')
    if (!Array.isArray(state.posts)) invalid('posts is not an array')
  }

  #write(state) {
    fs.mkdirSync(this.dataDir, { recursive: true })
    const file = this.pathFor(state.rootId)
    const temp = `${file}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`
    fs.writeFileSync(temp, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
    try {
      fs.renameSync(temp, file)
    } catch (error) {
      try {
        fs.rmSync(temp, { force: true })
      } catch {
        // Preserve the original write failure.
      }
      throw error
    }
  }

  #withFileLock(rootId, task) {
    const lockPath = this.lockPathFor(rootId)
    const deadline = Date.now() + this.lockTimeoutMs
    const token = randomBytes(12).toString('hex')
    let fd
    for (;;) {
      try {
        fd = fs.openSync(lockPath, 'wx')
        break
      } catch (error) {
        const code = error !== null && typeof error === 'object' ? error.code : undefined
        // Windows may report EPERM while another process's lock file is still
        // delete-pending. Treat it as contention so the deadline and stale-lock
        // recovery govern the wait instead of failing the write immediately.
        const contention = code === 'EEXIST' || (process.platform === 'win32' && code === 'EPERM')
        if (!contention) {
          throw new Error(`Cannot lock swarm state ${lockPath}: ${error instanceof Error ? error.message : String(error)}`)
        }
        try {
          const stat = fs.statSync(lockPath)
          if (this.#lockIsStale(lockPath, stat)) {
            fs.unlinkSync(lockPath)
            continue
          }
        } catch (inspectError) {
          if (inspectError !== null && typeof inspectError === 'object' && inspectError.code === 'ENOENT') continue
          throw inspectError
        }
        if (Date.now() >= deadline) {
          throw new Error(`Timed out waiting for swarm state lock ${lockPath}. Another DSH process may have stalled while updating the board.`)
        }
        sleep(5 + Math.floor(Math.random() * 10))
      }
    }
    try {
      fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, token, at: now() }))
      return task()
    } finally {
      try {
        fs.closeSync(fd)
      } finally {
        try {
          // Only the owner of this exact token may remove the lock. This keeps a
          // resumed stale holder from deleting a replacement owner's lock.
          const owner = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
          if (owner?.token === token) fs.unlinkSync(lockPath)
        } catch (error) {
          // The state write already succeeded or failed; do not hide that outcome.
        }
      }
    }
  }

  #lockIsStale(lockPath, stat) {
    let info
    try {
      info = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
    } catch {
      // A creator may be between open and its first write. Only an old malformed
      // or empty lock is considered abandoned.
      return Date.now() - stat.mtimeMs > INVALID_LOCK_STALE_MS
    }
    if (info === null || typeof info !== 'object'
      || !Number.isSafeInteger(info.pid) || info.pid <= 0 || typeof info.token !== 'string') {
      return Date.now() - stat.mtimeMs > INVALID_LOCK_STALE_MS
    }
    // A dead owner (crash, kill) is recovered immediately rather than waiting
    // for an age threshold. A live but slow owner is never stolen out from under
    // its critical section; contenders time out with a clear diagnostic instead.
    if (!processAlive(info.pid)) return true
    // The same live PID in a fresh valid lock means nested use by this process;
    // our synchronous callbacks never do that. An old same-PID lock is a reuse
    // leftover from a previous process whose numeric PID happened to match.
    return info.pid === process.pid && Date.now() - stat.mtimeMs > LOCK_STALE_MS
  }
}
