import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { BoardStore } from '../src/store.js'
import {
  buildSwarmSnapshot,
  createSnapshotHandler,
  registerSwarmUiBridge,
  SNAPSHOT_PATH,
  UI_BRIEF_TEXT_LIMIT,
  UI_POST_LIMIT,
  UI_POST_TEXT_LIMIT,
} from '../src/ui-bridge.js'

function tempStore(t, options = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-swarm-ui-'))
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }))
  return { dataDir, store: new BoardStore({ dataDir, ...options }) }
}

function fakeCtx() {
  const root = { id: 'root-session' }
  const live = new Map([
    ['root-session', root],
    ['child-running', { id: 'child-running', status: 'running' }],
    ['child-idle', { id: 'child-idle', status: 'idle' }],
  ])
  return {
    root,
    live,
    get(name) {
      if (name === 'agents') return { get: (id) => live.get(id) }
      return undefined
    },
    subagents: {
      rootOf(agent) { return agent },
      capacityOf(agent) {
        if (!live.has(agent?.id)) throw new Error('root unavailable')
        return { running: 2, limit: 8 }
      },
    },
  }
}

function seedBoard(store) {
  store.mutate('root-session', (state) => {
    state.title = 'UI bridge test'
    state.members = [
      { name: 'running', id: 'child-running', brief: 'b'.repeat(UI_BRIEF_TEXT_LIMIT + 5), model: { provider: 'p', model: 'm' }, createdAt: '2026-01-01T00:00:00.000Z' },
      { name: 'idle', id: 'child-idle', brief: 'idle brief', model: null, createdAt: '2026-01-01T00:00:01.000Z' },
      { name: 'stopped', id: 'child-stopped', brief: 'stopped brief', subagentMode: 'unknown', createdAt: '2026-01-01T00:00:02.000Z' },
      { name: 'gone', id: 'child-gone', brief: 'killed brief', killedAt: '2026-01-01T00:00:03.000Z', lastResult: { stopReason: 'completed' } },
      { name: 'newbie', id: null, brief: 'starting brief' },
    ]
    state.nextSeq = 2
    state.posts = [{ seq: 1, ts: '2026-01-01T00:00:00.000Z', author: 'coordinator', kind: 'brief', text: 'hello' }]
  })
}

function mockResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: undefined,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value },
    end(body) { this.body = body ?? '' },
  }
}

function request(overrides = {}) {
  return { method: 'GET', url: `${SNAPSHOT_PATH}?sessionId=root-session`, headers: {}, ...overrides }
}

test('snapshot is read-only and absent sessions return swarm null without creating a board', (t) => {
  const { dataDir, store } = tempStore(t)
  const ctx = fakeCtx()
  const empty = buildSwarmSnapshot(ctx, store, 'untouched-session')
  assert.equal(empty.swarm, null)
  assert.equal(empty.version, 1)
  assert.deepEqual(fs.readdirSync(dataDir), [])
  assert.equal(store.peek('untouched-session'), null)
})

test('snapshot maps live agent status, roster history, capacity, and bounded posts', (t) => {
  const { store } = tempStore(t)
  seedBoard(store)
  for (let i = 2; i <= UI_POST_LIMIT + 6; i++) {
    store.addPost('root-session', { author: i % 2 ? 'worker' : 'coordinator', text: i === UI_POST_LIMIT + 6 ? 'x'.repeat(UI_POST_TEXT_LIMIT + 10) : `message ${i}` })
  }
  const snapshot = buildSwarmSnapshot(fakeCtx(), store, 'root-session')
  assert.equal(snapshot.session_id, 'root-session')
  assert.equal(snapshot.root_id, 'root-session')
  const swarm = snapshot.swarm
  assert.equal(swarm.title, 'UI bridge test')
  assert.equal(swarm.head, store.peek('root-session').nextSeq - 1)
  assert.deepEqual(swarm.capacity, { running: 2, limit: 8 })
  assert.deepEqual(swarm.members.map((member) => [member.name, member.status]), [
    ['running', 'working'], ['idle', 'waiting'], ['stopped', 'stopped'], ['gone', 'killed'], ['newbie', 'starting'],
  ])
  assert.equal(swarm.members[0].brief.length, UI_BRIEF_TEXT_LIMIT)
  assert.equal(swarm.members[0].brief_truncated, true)
  assert.equal(swarm.members[0].brief_length, UI_BRIEF_TEXT_LIMIT + 5)
  assert.equal(swarm.members[3].last_result.stopReason, 'completed')
  assert.equal(swarm.members[0].subagent_mode, 'continuable', 'legacy spawn records fall back to continuable')
  assert.equal(swarm.members[2].subagent_mode, 'unknown', 'persisted non-continuable mode is exposed to the client')
  assert.equal(swarm.posts.length, UI_POST_LIMIT)
  assert.equal(swarm.hidden_older_count, store.peek('root-session').posts.length - UI_POST_LIMIT)
  assert.equal(swarm.posts[0].seq, 7)
  assert.equal(swarm.posts[0].from, 'worker')
  assert.equal(swarm.posts[1].from, 'coordinator')
  assert.equal(swarm.posts[1].kind, undefined)
  const last = swarm.posts.at(-1)
  assert.equal(last.truncated, true)
  assert.equal(last.length, UI_POST_TEXT_LIMIT + 10)
  assert.equal(last.text.length, UI_POST_TEXT_LIMIT)
})

test('snapshot resolves a live worker session to its root board and tolerates an unavailable capacity', (t) => {
  const { store } = tempStore(t)
  seedBoard(store)
  const ctx = fakeCtx()
  ctx.live.set('child-running', { id: 'child-running', status: 'running', root: ctx.root })
  ctx.subagents.rootOf = (agent) => agent.root ?? agent
  const snapshot = buildSwarmSnapshot(ctx, store, 'child-running')
  assert.equal(snapshot.root_id, 'root-session')
  assert.equal(snapshot.session_id, 'child-running')
  ctx.subagents.capacityOf = () => { throw new Error('root not live') }
  assert.equal(buildSwarmSnapshot(ctx, store, 'child-running').swarm.capacity, null)
})

test('snapshot handler enforces owner GET, input validation, ETag revalidation, and change detection', (t) => {
  const { store } = tempStore(t)
  seedBoard(store)
  const handler = createSnapshotHandler({ ctx: fakeCtx(), store })
  const peer = { principal: { kind: 'owner' } }

  const response = mockResponse()
  handler(request(), response, peer)
  assert.equal(response.statusCode, 200)
  assert.match(response.headers['content-type'], /application\/json/)
  assert.equal(response.headers['cache-control'], 'private, no-cache')
  assert.ok(response.headers.etag)
  const parsed = JSON.parse(response.body)
  assert.equal(parsed.swarm.title, 'UI bridge test')
  const etag = response.headers.etag

  const revalidated = mockResponse()
  handler(request({ headers: { 'if-none-match': etag } }), revalidated, peer)
  assert.equal(revalidated.statusCode, 304)
  assert.equal(revalidated.body, '')

  store.addPost('root-session', { author: 'worker', text: 'new post' })
  const changed = mockResponse()
  handler(request({ headers: { 'if-none-match': etag } }), changed, peer)
  assert.equal(changed.statusCode, 200)
  assert.notEqual(changed.headers.etag, etag)
  assert.equal(JSON.parse(changed.body).swarm.head, parsed.swarm.head + 1)

  const forbidden = mockResponse()
  handler(request(), forbidden, { principal: { kind: 'guest' } })
  assert.equal(forbidden.statusCode, 403)

  const anonymous = mockResponse()
  handler(request(), anonymous, undefined)
  assert.equal(anonymous.statusCode, 403)

  const post = mockResponse()
  handler(request({ method: 'POST' }), post, peer)
  assert.equal(post.statusCode, 405)
  assert.equal(post.headers.allow, 'GET')

  for (const url of [SNAPSHOT_PATH, `${SNAPSHOT_PATH}?sessionId=`, `${SNAPSHOT_PATH}?sessionId=a%0Ab`]) {
    const bad = mockResponse()
    handler(request({ url }), bad, peer)
    assert.equal(bad.statusCode, 400, url)
  }
})

test('optional bridge registers one owner-auth exact snapshot route and cleans it up with its scope', (t) => {
  const { store } = tempStore(t)
  const disposed = []
  let route
  let injected
  const ctx = {
    inject(services, callback) {
      injected = services
      callback({
        effect(fn) {
          disposed.push(fn())
          return () => {}
        },
        webServer: {
          register(value) {
            route = value
            return () => {}
          },
        },
      })
    },
  }
  registerSwarmUiBridge(ctx, store)
  assert.deepEqual(injected, ['webServer'])
  assert.equal(route.kind, 'exact')
  assert.equal(route.path, SNAPSHOT_PATH)
  assert.equal(route.auth, 'required')
  assert.equal(typeof route.handler, 'function')
  assert.equal(disposed.length, 1)
})
