import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { BoardStore } from '../src/store.js'

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-swarm-test-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('board state persists across store instances and assigns monotonic seq', (t) => {
  const dataDir = tempDir(t)
  const first = new BoardStore({ dataDir, maxPosts: 10 })
  first.mutate('root-a', (state) => { state.title = 'parser rewrite' })
  assert.equal(first.addPost('root-a', { author: 'coordinator', text: 'brief one', kind: 'brief' }).seq, 1)
  assert.equal(first.addPost('root-a', { author: 'parser', text: '@coordinator [done] done' }).seq, 2)
  assert.equal(first.ensure('root-a').nextSeq, 3)

  const second = new BoardStore({ dataDir, maxPosts: 10 })
  const reloaded = second.ensure('root-a')
  assert.equal(reloaded.title, 'parser rewrite')
  assert.deepEqual(reloaded.posts.map((post) => post.seq), [1, 2])
  assert.equal(reloaded.posts[1].author, 'parser')
  assert.equal(second.addPost('root-a', { author: 'coordinator', text: 'follow up' }).seq, 3)
})

test('two store instances never overwrite each other with stale cached state', (t) => {
  const dataDir = tempDir(t)
  const oldInstance = new BoardStore({ dataDir })
  const newInstance = new BoardStore({ dataDir })
  assert.equal(oldInstance.addPost('root-shared', { author: 'old', text: 'one' }).seq, 1)
  assert.equal(newInstance.addPost('root-shared', { author: 'new', text: 'two' }).seq, 2)
  assert.equal(oldInstance.addPost('root-shared', { author: 'old', text: 'three' }).seq, 3)
  const state = new BoardStore({ dataDir }).ensure('root-shared')
  assert.deepEqual(state.posts.map((post) => [post.seq, post.author, post.text]), [
    [1, 'old', 'one'],
    [2, 'new', 'two'],
    [3, 'old', 'three'],
  ])
  assert.equal(state.nextSeq, 4)
})

test('a synchronous mutation returns its result and releases the file lock', (t) => {
  const dataDir = tempDir(t)
  const store = new BoardStore({ dataDir, lockTimeoutMs: 2000 })
  const state = store.mutate('root-lock', (current) => {
    current.title = 'changed'
    return 'result'
  })
  assert.equal(state.result, 'result')
  assert.equal(store.ensure('root-lock').title, 'changed')
  assert.equal(fs.existsSync(store.lockPathFor('root-lock')), false)
})

test('a stale leftover lock file is recovered', (t) => {
  const dataDir = tempDir(t)
  const store = new BoardStore({ dataDir, lockTimeoutMs: 500 })
  const lock = store.lockPathFor('root-stale')
  fs.writeFileSync(lock, 'stale')
  const old = new Date(Date.now() - 60_000)
  fs.utimesSync(lock, old, old)
  assert.equal(store.ensure('root-stale').title, 'Untitled swarm')
  assert.equal(fs.existsSync(lock), false)
})

test('a lock owned by a dead process is recovered without waiting for its age threshold', (t) => {
  const dataDir = tempDir(t)
  const store = new BoardStore({ dataDir, lockTimeoutMs: 2000 })
  const lock = store.lockPathFor('root-dead-owner')
  fs.writeFileSync(lock, JSON.stringify({ pid: 2_147_483_647, token: 'dead-owner', at: new Date().toISOString() }))
  const started = Date.now()
  assert.equal(store.ensure('root-dead-owner').title, 'Untitled swarm')
  assert.ok(Date.now() - started < 1000, 'dead-owner recovery should be immediate, not wait for lockTimeoutMs')
  assert.equal(fs.existsSync(lock), false)
})

test('retained post history trims to maxPosts without reusing seq', (t) => {
  const store = new BoardStore({ dataDir: tempDir(t), maxPosts: 2 })
  store.addPost('root-b', { author: 'coordinator', text: 'one' })
  store.addPost('root-b', { author: 'coordinator', text: 'two' })
  store.addPost('root-b', { author: 'coordinator', text: 'three' })
  const state = store.ensure('root-b')
  assert.deepEqual(state.posts.map((post) => post.seq), [2, 3])
  assert.equal(state.nextSeq, 4)
})

test('different root sessions have separate board files', (t) => {
  const store = new BoardStore({ dataDir: tempDir(t) })
  store.addPost('root-c', { author: 'coordinator', text: 'C' })
  store.addPost('root-d', { author: 'coordinator', text: 'D' })
  assert.equal(store.ensure('root-c').posts[0].text, 'C')
  assert.equal(store.ensure('root-d').posts[0].text, 'D')
  assert.notEqual(store.pathFor('root-c'), store.pathFor('root-d'))
  assert.ok(!store.pathFor('root-c').includes('root-c'), 'file name is hashed rather than path-derived')
})
