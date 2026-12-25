import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { apply } from '../index.js'
import { BoardStore } from '../src/store.js'
import { createFakeHost } from '../test-support/fake-host.js'

function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-swarm-plugin-'))
  const host = createFakeHost()
  apply(host.ctx, { dataDir, maxPosts: 50 })
  t.after(() => {
    host.disposeAll()
    fs.rmSync(dataDir, { recursive: true, force: true })
  })
  const tool = (name) => host.registered.get(name)
  return { host, dataDir, tool }
}

test('apply registers four tools and the swarm runtime skill', (t) => {
  const { host, tool } = setup(t)
  assert.deepEqual([...host.registered.keys()].sort(), ['post_message', 'read_board', 'swarm', 'swarm_wait'])
  assert.equal(host.skills.length, 1)
  assert.equal(host.skills[0].name, 'swarm')
  assert.match(host.skills[0].content, /DSH Swarm coordinator/)
  assert.deepEqual(host.skills[0].invocation, { modelInvocable: true, userInvocable: true })
  for (const name of ['swarm', 'post_message', 'read_board', 'swarm_wait']) {
    assert.equal(typeof tool(name).execute, 'function')
    assert.equal(typeof tool(name).output.render, 'function')
    assert.equal(tool(name).host, 'independent')
  }
  assert.equal(tool('swarm').guidance.order, 'TOOL_SUBAGENT')
})

test('coordinator titles, adds a worker, posts its brief, and observes working status', async (t) => {
  const { host, tool, dataDir } = setup(t)
  const swarm = tool('swarm')
  const readBoard = tool('read_board')

  const titled = await swarm.execute({ action: 'title', title: 'Parser rewrite' }, host.rootExec())
  assert.equal(titled.title, 'Parser rewrite')

  const brief = 'You own src/a.js. Add the three missing tests and run node --test.'
  const added = await swarm.execute({ action: 'add', name: 'parser', brief }, host.rootExec())
  assert.equal(added.member.name, 'parser')
  assert.equal(added.member.id, 'child-1')
  assert.equal(added.post_seq, 1)
  assert.equal(host.starts.length, 1)
  const spec = host.starts[0]
  assert.equal(spec.provider, 'spawn')
  assert.equal(spec.name, 'parser')
  assert.equal(spec.delivery, 'parent')
  assert.equal(spec.parent, host.root)
  assert.equal(spec.maxDepth, 1, 'add forwards the Host subagent depth policy')
  assert.match(spec.prompt[0].text, /You are "parser", a worker in the DSH Swarm titled "Parser rewrite"/)
  assert.match(spec.prompt[0].text, /@coordinator \[done\]/)
  assert.match(spec.prompt[0].text, /Add the three missing tests/)
  const persisted = new BoardStore({ dataDir }).peek('root-session')
  assert.equal(persisted.members[0].subagentMode, 'continuable', 'roster records the DSH subagent conversation mode')

  const board = await readBoard.execute({ since: 0 }, host.rootExec())
  assert.equal(board.head, 1)
  assert.equal(board.messages.length, 1)
  assert.equal(board.messages[0].from, 'coordinator')
  assert.equal(board.messages[0].kind, 'brief')
  assert.equal(board.messages[0].text, `@parser ${brief}`)

  const status = await swarm.execute({ action: 'status' }, host.rootExec())
  assert.equal(status.title, 'Parser rewrite')
  assert.deepEqual(status.capacity, { running: 1, limit: 8 })
  assert.equal(status.members[0].status, 'working')
  assert.equal(status.members[0].id, 'child-1')

  const rendered = swarm.output.render({ action: 'status' }, status)[0].text
  assert.match(rendered, /root root-session/)
  assert.match(rendered, /parser \(child-1\) — working/)
})

test('a waiting coordinator is woken by a worker post without duplicate inbox delivery', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  const post = tool('post_message')
  const wait = tool('swarm_wait')

  await swarm.execute({ action: 'add', name: 'parser', brief: 'Do the parser work.' }, host.rootExec())
  const waiting = wait.execute({ since: 1, timeout_ms: 5000 }, host.rootExec())
  const posted = await post.execute({ text: '@coordinator [done] Parser work is complete.' }, host.workerExec('child-1'))

  assert.equal(posted.seq, 2)
  assert.equal(posted.from, 'parser')
  assert.deepEqual(posted.delivered, [])
  assert.deepEqual(posted.skipped, [{ name: 'coordinator', reason: 'waiting on board' }])
  assert.deepEqual(posted.warnings, [])
  const woken = await waiting
  assert.equal(woken.timed_out, false)
  assert.equal(woken.head, 2)
  assert.deepEqual(woken.messages.map((message) => message.seq), [2])
  assert.equal(woken.messages[0].from, 'parser')
  assert.match(woken.messages[0].text, /^@coordinator \[done\]/)
  assert.equal(host.sent.length, 0, 'the active board wait replaced a duplicate sendMessage')
})

test('a mention wakes an idle coordinator; a plain post stays readable without waking anyone', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  const post = tool('post_message')
  const readBoard = tool('read_board')
  const wait = tool('swarm_wait')

  await swarm.execute({ action: 'add', name: 'parser', brief: 'Do the parser work.' }, host.rootExec())
  host.endTurn('child-1')

  const status = await swarm.execute({ action: 'status' }, host.rootExec())
  assert.equal(status.members[0].status, 'waiting')

  const quiet = await post.execute({ text: 'Progress note without a mention.' }, host.workerExec('child-1'))
  assert.equal(quiet.seq, 2)
  assert.deepEqual(quiet.delivered, [])
  assert.equal(host.sent.length, 0)

  const poked = await post.execute({ text: '@coordinator [done] Fixed it.' }, host.workerExec('child-1'))
  assert.equal(poked.seq, 3)
  assert.deepEqual(poked.delivered, ['coordinator'])
  assert.equal(host.sent.length, 1)
  assert.equal(host.sent[0].from, 'child-1')
  assert.equal(host.sent[0].to, 'root-session')
  assert.equal(host.sent[0].text, '[Swarm board #3] parser: @coordinator [done] Fixed it.')

  const page = await readBoard.execute({ since: 1, limit: 1 }, host.rootExec())
  assert.equal(page.messages.length, 1)
  assert.equal(page.messages[0].seq, 2)
  assert.equal(page.has_more, true)
  assert.equal(page.next_since, 2)
  const next = await readBoard.execute({ since: page.next_since, limit: 1 }, host.rootExec())
  assert.equal(next.messages[0].seq, 3)
  assert.equal(next.has_more, false)

  const immediate = await wait.execute({ since: 0, timeout_ms: 1000 }, host.rootExec())
  assert.equal(immediate.timed_out, false)
  assert.equal(immediate.messages.length, 3)
})

test('broadcasts and peer mentions route to the right live members', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  const post = tool('post_message')
  await swarm.execute({ action: 'add', name: 'writer', brief: 'Write the code.' }, host.rootExec())
  await swarm.execute({ action: 'add', name: 'verifier', brief: 'Verify the code.' }, host.rootExec())
  host.endTurn('child-1')
  host.endTurn('child-2')

  const peer = await post.execute({ text: '@verifier check #1 please' }, host.workerExec('child-1'))
  assert.deepEqual(peer.delivered, ['verifier'])
  assert.equal(host.sent.at(-1).to, 'child-2')

  const broadcastFromWorker = await post.execute({ text: '@all interface is frozen' }, host.workerExec('child-1'))
  assert.deepEqual(broadcastFromWorker.delivered.sort(), ['coordinator', 'verifier'])
  assert.deepEqual(new Set(host.sent.slice(-2).map((item) => item.to)), new Set(['root-session', 'child-2']))

  const broadcastFromRoot = await post.execute({ text: '@all status?' }, host.rootExec())
  assert.deepEqual(broadcastFromRoot.delivered.sort(), ['verifier', 'writer'])
  assert.deepEqual(new Set(host.sent.slice(-2).map((item) => item.to)), new Set(['child-1', 'child-2']))

  const warnings = await post.execute({ text: '@writer @ghost @verifier' }, host.rootExec())
  assert.deepEqual(warnings.warnings.map((item) => item.name), ['ghost'])
  assert.deepEqual(warnings.delivered.sort(), ['verifier', 'writer'])
})

test('route policy, idle-only model switch, and permanent kill', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  const post = tool('post_message')
  await swarm.execute({ action: 'add', name: 'parser', brief: 'Do the parser work.' }, host.rootExec())

  const routes = await swarm.execute({ action: 'models' }, host.rootExec())
  assert.equal(routes.mode, 'explicit')
  assert.deepEqual(routes.routes.map((route) => route.model), ['deepseek-chat', 'deepseek-reasoner'])

  await assert.rejects(
    swarm.execute({ action: 'model', name: 'parser', provider: 'deepseek', model: 'deepseek-reasoner' }, host.rootExec()),
    /is working/,
  )
  await assert.rejects(
    swarm.execute({ action: 'model', name: 'parser', provider: 'other', model: 'model-x' }, host.rootExec()),
    /not allowed/,
  )

  host.endTurn('child-1')
  const switched = await swarm.execute(
    { action: 'model', name: 'parser', provider: 'deepseek', model: 'deepseek-reasoner', reasoning_effort: 'high' },
    host.rootExec(),
  )
  assert.deepEqual(switched.model, { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' })
  assert.equal(host.selected.length, 1)
  assert.equal(host.selected[0].id, 'child-1')
  assert.deepEqual(host.selected[0].authority, { kind: 'ancestor', agent: host.root })

  host.setAllowedRoutes(undefined)
  const inheritedOnly = await swarm.execute({ action: 'models' }, host.rootExec())
  assert.equal(inheritedOnly.mode, 'inherited-only')
  assert.deepEqual(inheritedOnly.routes, [{ provider: 'deepseek', model: 'deepseek-chat' }])

  const killed = await swarm.execute({ action: 'kill', name: 'parser' }, host.rootExec())
  assert.equal(killed.already_killed, false)
  assert.deepEqual(host.disposed, ['child-1'])
  const status = await swarm.execute({ action: 'status' }, host.rootExec())
  assert.equal(status.members[0].status, 'killed')
  const again = await swarm.execute({ action: 'kill', name: 'parser' }, host.rootExec())
  assert.equal(again.already_killed, true)
  await assert.rejects(
    swarm.execute({ action: 'add', name: 'parser', brief: 'Retry.' }, host.rootExec()),
    /cannot be reused/,
  )
  const afterKill = await post.execute({ text: '@parser still there?' }, host.rootExec())
  assert.equal(afterKill.warnings.length, 1)
  assert.match(afterKill.warnings[0].message, /killed/)
  assert.equal((await swarm.execute({ action: 'status' }, host.rootExec())).members.length, 1)
})

test('validation rejects bad input and a failed worker start rolls back its roster entry', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  const post = tool('post_message')

  await assert.rejects(swarm.execute({ action: 'add', name: 'Parser', brief: 'x' }, host.rootExec()), /Invalid worker name/)
  await assert.rejects(swarm.execute({ action: 'add', name: 'worker', brief: '   ' }, host.rootExec()), /brief/)
  await assert.rejects(swarm.execute({ action: 'add', name: 'worker' }, host.rootExec()), /brief/)
  await assert.rejects(swarm.execute({ action: 'explode' }, host.rootExec()), /Unknown swarm action/)
  await assert.rejects(post.execute({ text: '   ' }, host.rootExec()), /text/)
  await assert.rejects(tool('read_board').execute({ since: -1 }, host.rootExec()), /since/)
  await assert.rejects(tool('swarm_wait').execute({ timeout_ms: 10 }, host.rootExec()), /timeout_ms/)

  host.setStartError(new Error('capacity backend exploded'))
  await assert.rejects(
    swarm.execute({ action: 'add', name: 'ghost', brief: 'This start will fail.' }, host.rootExec()),
    /Failed to start swarm worker "ghost": capacity backend exploded/,
  )
  const afterFailure = await swarm.execute({ action: 'status' }, host.rootExec())
  assert.equal(afterFailure.members.length, 0)

  host.setStartError(null)
  const retried = await swarm.execute({ action: 'add', name: 'ghost', brief: 'Now it works.' }, host.rootExec())
  assert.equal(retried.member.id, 'child-1')
  await assert.rejects(
    swarm.execute({ action: 'add', name: 'ghost', brief: 'Duplicate.' }, host.rootExec()),
    /already exists/,
  )
})

test('workers may inspect status but cannot mutate; a stopped member is still addressable', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  const post = tool('post_message')
  await swarm.execute({ action: 'add', name: 'parser', brief: 'Do the parser work.' }, host.rootExec())
  const observedByWorker = await swarm.execute({ action: 'status' }, host.workerExec('child-1'))
  assert.equal(observedByWorker.members[0].name, 'parser')
  await assert.rejects(
    swarm.execute({ action: 'title', title: 'Hijacked' }, host.workerExec('child-1')),
    /Only the swarm coordinator/,
  )
  await assert.rejects(
    swarm.execute({ action: 'add', name: 'helper', brief: 'Nope.' }, host.workerExec('child-1')),
    /Only the swarm coordinator/,
  )
  const snapshot = await swarm.execute({ action: 'status' }, host.rootExec())
  assert.equal(snapshot.members[0].status, 'working')

  host.unloadWorker('child-1')
  host.endTurn('child-1')
  const stopped = await swarm.execute({ action: 'status' }, host.rootExec())
  assert.equal(stopped.members[0].status, 'stopped')
  const revived = await post.execute({ text: '@parser resume with context #1' }, host.rootExec())
  assert.deepEqual(revived.delivered, ['parser'])
  assert.equal(host.sent.at(-1).to, 'child-1')
})

test('a blank optional route is omitted, and an explicit Host default child route is honored', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  host.setDefaultRoute({ provider: 'deepseek', model: 'deepseek-reasoner' })
  const inheritedDefault = await swarm.execute({ action: 'add', name: 'uses-default', brief: 'Use the Host default.' }, host.rootExec())
  assert.deepEqual(host.starts[0].agentOptions, { provider: 'deepseek', model: 'deepseek-reasoner' })
  assert.deepEqual(inheritedDefault.member.model, { provider: 'deepseek', model: 'deepseek-reasoner' })

  host.setDefaultRoute(null)
  const omitted = await swarm.execute(
    { action: 'add', name: 'blank-fields', brief: 'Treat blank optionals as omitted.', provider: '', model: '', reasoning_effort: '   ' },
    host.rootExec(),
  )
  assert.equal('agentOptions' in host.starts[1], false)
  assert.equal(omitted.member.model, null)

  const explicit = await swarm.execute(
    { action: 'add', name: 'explicit-route', brief: 'Use the allowed explicit route.', provider: 'deepseek', model: 'deepseek-reasoner', reasoning_effort: 'high' },
    host.rootExec(),
  )
  assert.deepEqual(host.starts[2].agentOptions, { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' })
  assert.deepEqual(explicit.member.model, { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' })
  await assert.rejects(
    swarm.execute({ action: 'add', name: 'half-route', brief: 'Missing provider.', provider: 'deepseek' }, host.rootExec()),
    /provided together/,
  )
  await assert.rejects(
    swarm.execute({ action: 'add', name: 'effort-only', brief: 'Missing route.', reasoning_effort: 'high' }, host.rootExec()),
    /requires provider and model/,
  )
})

test('the Host maxDepth policy of zero blocks add and rolls back the roster entry', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  host.setMaxDepth(0)
  await assert.rejects(
    swarm.execute({ action: 'add', name: 'blocked-by-depth', brief: 'Must not start.' }, host.rootExec()),
    /Failed to start swarm worker "blocked-by-depth".*exceeds maxDepth 0/,
  )
  assert.equal(host.starts.length, 0)
  assert.equal((await swarm.execute({ action: 'status' }, host.rootExec())).members.length, 0)
  host.setMaxDepth(1)
  const started = await swarm.execute({ action: 'add', name: 'allowed-by-depth', brief: 'May start.' }, host.rootExec())
  assert.equal(started.member.id, 'child-1')
  assert.equal(host.starts[0].maxDepth, 1)
})

test('natural settlement drops the closed handle; kill interrupts a later cold-resumed activation', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  const post = tool('post_message')
  const wait = tool('swarm_wait')
  await swarm.execute({ action: 'add', name: 'parser', brief: 'Own src/a.js.' }, host.rootExec())
  const id = 'child-1'
  host.finishNatural(id)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal((await swarm.execute({ action: 'status' }, host.rootExec())).members[0].status, 'stopped')
  assert.equal(host.disposed.length, 0)
  assert.equal(host.starts[0].maxDepth, 1)

  const resumed = await post.execute({ text: '@parser round 2: recheck your work.' }, host.rootExec())
  assert.deepEqual(resumed.delivered, ['parser'])
  assert.equal(host.live.has(id), true)
  assert.equal(host.agentsById.get(id).coldResumes, 1)
  assert.equal((await swarm.execute({ action: 'status' }, host.rootExec())).members[0].status, 'working')

  const killed = await swarm.execute({ action: 'kill', name: 'parser' }, host.rootExec())
  assert.equal(killed.already_killed, false)
  assert.ok(host.interrupted.some((item) => item.id === id), 'kill must interrupt the cold-resumed activation')
  assert.equal(host.disposed.includes(id), false, 'the naturally settled handle must not be disposed as if it were still live')
  assert.equal(host.agentsById.get(id).status, 'idle')

  await assert.rejects(
    post.execute({ text: '@coordinator [done] still alive after kill?' }, host.workerExec(id)),
    /was killed and may not post/,
  )
  const afterKill = await post.execute({ text: '@parser are you there?' }, host.rootExec())
  assert.equal(afterKill.warnings.length, 1)
  assert.match(afterKill.warnings[0].message, /killed/)
  assert.equal(host.sent.length, 1, 'only the pre-kill resume was delivered')
  assert.ok((await wait.execute({ since: 0, timeout_ms: 1000 }, host.rootExec())).messages.some(
    (message) => message.from === 'system' && message.text.includes('"parser" was killed'),
  ))
})

test('plugin teardown interrupts cold-resumed workers that no activation handle covers', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  const post = tool('post_message')
  await swarm.execute({ action: 'add', name: 'parser', brief: 'Own src/a.js.' }, host.rootExec())
  const id = 'child-1'
  host.finishNatural(id)
  await new Promise((resolve) => setImmediate(resolve))
  await post.execute({ text: '@parser round 2' }, host.rootExec())
  assert.equal(host.live.has(id), true)
  host.disposeAll()
  assert.ok(host.interrupted.some((item) => item.id === id), 'teardown must interrupt a cold-resumed child')
  assert.equal(host.live.has(id), true, 'fake interrupt marks idle; it is not activation.dispose')
  assert.equal(host.agentsById.get(id).status, 'idle')
})

test('plugin unload aborts in-flight delivery and queued worker posts without deadlock or resurrection', async (t) => {
  const { host, tool } = setup(t)
  const swarm = tool('swarm')
  const post = tool('post_message')
  await swarm.execute({ action: 'add', name: 'writer', brief: 'Own the file.' }, host.rootExec())
  await swarm.execute({ action: 'add', name: 'talker', brief: 'Review the work.' }, host.rootExec())

  // talker holds the root lock while its sendMessage to writer is in flight.
  // writer then tries to post and queues on that same root lock.
  const release = host.holdDeliveryTo('child-1')
  const inFlight = post.execute({ text: '@writer please report' }, host.workerExec('child-2'))
  await new Promise((resolve) => setImmediate(resolve))
  let queuedSettled = false
  const queued = post.execute({ text: '@talker ack while unloading' }, host.workerExec('child-1'))
  queued.then(() => { queuedSettled = true }, () => { queuedSettled = true })
  await Promise.resolve()
  assert.equal(queuedSettled, false)

  host.disposeAll()
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('unload left tool calls blocked or resurrected a worker')), 1500)
  })
  const [first, second] = await Promise.race([
    Promise.allSettled([inFlight, queued]),
    timeout,
  ]).finally(() => clearTimeout(timer))
  release()

  assert.equal(first.status, 'fulfilled')
  assert.deepEqual(first.value.delivered, [])
  assert.ok(first.value.warnings.some((item) => /unloaded/.test(item.message)), JSON.stringify(first.value.warnings))
  assert.equal(second.status, 'rejected')
  assert.match(second.reason.message, /unloaded/)
  assert.equal(host.sent.length, 0, 'the aborted in-flight delivery must not be admitted after unload')
  assert.ok(host.interrupted.some((item) => item.id === 'child-1'))
  assert.ok(host.interrupted.some((item) => item.id === 'child-2'))
  assert.equal(host.live.size, 0, 'neither worker is restored by a late retry after unload')
})
