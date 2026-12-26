import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import vm from 'node:vm'

const clientPath = path.join(import.meta.dirname, '..', 'client.js')
const source = fs.readFileSync(clientPath, 'utf8')
const plain = (value) => JSON.parse(JSON.stringify(value))

function loadClient() {
  const definitions = []
  const sandbox = { window: { __ModuleLoader__: { load(definition) { definitions.push(definition) } } } }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  assert.equal(definitions.length, 1)
  assert.equal(definitions[0].id, 'dsh-plugin-swarm')
  const ReactStub = {
    createElement() {},
    Fragment: Symbol('Fragment'),
    useState() {}, useEffect() {}, useMemo() {}, useRef() {}, useCallback() {},
  }
  const requested = []
  const plugin = definitions[0].factory((name) => {
    requested.push(name)
    return ReactStub
  })
  assert.deepEqual(requested, ['react'])
  return plugin
}

test('client module registers with the exact package id and only requires host React', () => {
  const plugin = loadClient()
  assert.equal(typeof plugin.apply, 'function')
  assert.deepEqual(plain(plugin.inject), ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'])
})

test('client locale dictionaries have identical keys, non-empty copy, and matching placeholders', () => {
  const { zh, en } = loadClient().__test
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  assert.ok(Object.keys(zh).length > 40)
  for (const key of Object.keys(zh)) {
    assert.equal(typeof zh[key], 'string', key)
    assert.ok(zh[key].trim().length > 0, key)
    assert.ok(en[key].trim().length > 0, key)
    const placeholders = (value) => [...value.matchAll(/\{([a-z]+)\}/g)].map((match) => match[1]).sort()
    assert.deepEqual(placeholders(zh[key]), placeholders(en[key]), key)
  }
})

test('client applies locale, right-sidebar tab, header button, and Session panel section', () => {
  const plugin = loadClient()
  const namespaces = []
  const tabTypes = []
  const registrations = []
  const opened = []
  const openedResources = []
  const effects = []
  const ctx = {
    effect(fn) {
      const cleanup = fn()
      effects.push(cleanup)
      return cleanup
    },
    locale: {
      bind(namespace) {
        namespaces.push(namespace)
        return (key) => key
      },
      register(namespace, dicts) {
        namespaces.push(namespace)
        assert.deepEqual(Object.keys(dicts).sort(), ['en', 'zh'])
        return () => {}
      },
    },
    sidebarRightTabs: {
      register(definition) {
        tabTypes.push(definition)
        return () => {}
      },
    },
    sidebarRight: {
      openTabIn(sessionId, kind) { opened.push([sessionId, kind]) },
      openResource(address, options) { openedResources.push({ address, options }) },
    },
    slots: {
      inject(name, callback) {
        assert.ok(['sidebar.right.pane.tab', 'conversation.session.header.actions', 'conversation.session.panel.section'].includes(name))
        return callback()
      },
      register(meta, component) {
        registrations.push({ meta, component })
        return () => {}
      },
    },
  }
  plugin.apply(ctx)
  assert.deepEqual(namespaces, ['dshSwarm', 'dshSwarm'])
  assert.equal(tabTypes.length, 1)
  assert.equal(tabTypes[0].id, plugin.__test.TAB_ID)
  assert.equal(tabTypes[0].kind, plugin.__test.TAB_KIND)
  assert.equal(tabTypes[0].title(), 'title')
  assert.equal(tabTypes[0].guide.length, 1)
  assert.equal(tabTypes[0].guide[0].title(), 'title')
  assert.equal(typeof tabTypes[0].guide[0].icon, 'function')

  const body = registrations.find((entry) => entry.meta.name === 'sidebar.right.pane.tab')
  assert.equal(body.meta.key, plugin.__test.TAB_ID)
  assert.equal(body.meta.locale, 'dshSwarm')
  assert.equal(typeof body.component, 'function')
  assert.equal(typeof body.meta.inject, 'function')
  const boardInjected = body.meta.inject('session-123')
  assert.equal(typeof boardInjected.openConversation, 'function')
  assert.equal(boardInjected.openConversation({
    parentSessionId: 'root-session', childSessionId: 'child-session', mode: 'continuable',
  }), true)
  assert.deepEqual(plain(openedResources), [{
    address: 'dsh-resource://subagentchat/session/child-session?parent=root-session&mode=continuable',
    options: { kind: 'subagentchat' },
  }])
  assert.equal(boardInjected.openConversation({ parentSessionId: 'root-session', childSessionId: '', mode: 'continuable' }), false)
  assert.equal(boardInjected.openConversation({ parentSessionId: '', childSessionId: 'child-session' }), false)
  assert.equal(openedResources.length, 1)

  const button = registrations.find((entry) => entry.meta.name === 'conversation.session.header.actions')
  assert.equal(button.meta.id, 'dsh-swarm-board')
  assert.equal(button.meta.locale, 'dshSwarm')
  assert.equal(typeof button.component, 'function')
  const injected = button.meta.inject('session-123')
  injected.openBoard()
  assert.deepEqual(opened, [['session-123', 'swarm-board']])

  const section = registrations.find((entry) => entry.meta.name === 'conversation.session.panel.section')
  assert.equal(section.meta.id, plugin.__test.SWARM_PANEL_SECTION_ID)
  assert.equal(section.meta.order, plugin.__test.SWARM_PANEL_ORDER)
  assert.equal(section.meta.locale, 'dshSwarm')
  assert.equal(section.meta.label(), 'panel.title')
  assert.equal(typeof section.component, 'function')
  const panelInjected = section.meta.inject('session-123')
  assert.equal(typeof panelInjected.openBoard, 'function')
  assert.equal(typeof panelInjected.openConversation, 'function')
  assert.equal(panelInjected.openBoard(), true)
  assert.deepEqual(opened, [['session-123', 'swarm-board'], ['session-123', 'swarm-board']])
  const resourcesBefore = openedResources.length
  assert.equal(panelInjected.openConversation({
    parentSessionId: 'root-session', childSessionId: 'child-session', mode: 'continuable',
  }), true)
  assert.equal(openedResources.length, resourcesBefore + 1)
  assert.equal(
    openedResources.at(-1).address,
    'dsh-resource://subagentchat/session/child-session?parent=root-session&mode=continuable',
  )
  assert.equal(effects.length, 5)
})

test('panel view state distinguishes loading, error, empty, ready, and stale snapshot', () => {
  const { panelViewState } = loadClient().__test
  assert.equal(panelViewState(null, true, null), 'loading')
  assert.equal(panelViewState(null, false, 'offline'), 'error')
  assert.equal(panelViewState(null, false, null), 'empty')
  assert.equal(panelViewState({ swarm: null }, false, null), 'empty')
  assert.equal(panelViewState({ swarm: { title: 'build' } }, false, null), 'ready')
  assert.equal(panelViewState({ swarm: { title: 'build' } }, false, 'offline'), 'ready')
})

test('client pure helpers cover status, filters, mentions, hues, pixel sprites, swarm slots, and time', () => {
  const {
    statusKey, countStatuses, postRole, filterPosts, splitMentions, subagentChatAddress, formatClock,
    hashName, hueFor, QUEEN_HUE, WORKER_HUES, accentFor, buildBeeSprite, stageMembers, hiveSlots, queenStatus,
  } = loadClient().__test
  assert.equal(statusKey('working'), 'working')
  assert.equal(statusKey('starting'), 'starting')
  assert.equal(statusKey('unexpected'), 'stopped')
  assert.deepEqual(plain(countStatuses([
    { status: 'working' }, { status: 'working' }, { status: 'waiting' }, { status: 'stopped' }, { status: 'killed' }, { status: 'weird' },
  ])), { working: 2, waiting: 1, stopped: 2, killed: 1, starting: 0 })

  const posts = [
    { seq: 1, from: 'coordinator', kind: 'brief', text: 'Alpha owns src/a.js' },
    { seq: 2, from: 'alpha', text: '@coordinator [done] finished' },
    { seq: 3, from: 'beta', text: 'reviewing alpha work' },
    { seq: 4, from: 'system', text: 'Worker beta was killed' },
  ]
  assert.equal(postRole(posts[0]), 'coordinator')
  assert.equal(postRole(posts[1]), 'worker')
  assert.equal(postRole(posts[3]), 'system')
  assert.deepEqual(plain(filterPosts(posts, 'all', '').map((post) => post.seq)), [1, 2, 3, 4])
  assert.deepEqual(plain(filterPosts(posts, 'coordinator', '').map((post) => post.seq)), [1])
  assert.deepEqual(plain(filterPosts(posts, 'workers', '').map((post) => post.seq)), [2, 3])
  assert.deepEqual(plain(filterPosts(posts, 'system', '').map((post) => post.seq)), [4])
  assert.deepEqual(plain(filterPosts(posts, 'all', 'ALPHA').map((post) => post.seq)), [1, 2, 3])
  assert.deepEqual(plain(filterPosts(posts, 'all', '#4').map((post) => post.seq)), [4])
  assert.deepEqual(plain(filterPosts(posts, 'workers', 'killed')), [])

  const text = 'Ask @alpha and @coordinator-? not @bad_thing or a@b.com, then @beta.'
  const pieces = splitMentions(text)
  assert.equal(pieces.map((piece) => piece.text).join(''), text)
  assert.deepEqual(plain(pieces.filter((piece) => piece.mention).map((piece) => piece.text)), ['@alpha', '@coordinator', '@beta'])
  assert.deepEqual(plain(splitMentions('plain').map((piece) => piece.text)), ['plain'])
  assert.equal(
    subagentChatAddress({ parentSessionId: 'parent id', childSessionId: 'child/id', mode: 'one-shot' }),
    'dsh-resource://subagentchat/session/child%2Fid?parent=parent%20id&mode=one-shot',
  )
  assert.equal(
    subagentChatAddress({ parentSessionId: 'p', childSessionId: 'c', mode: 'unexpected' }),
    'dsh-resource://subagentchat/session/c?parent=p&mode=continuable',
  )
  assert.equal(
    subagentChatAddress({ parentSessionId: 'p', childSessionId: 'c', mode: 'unknown' }),
    'dsh-resource://subagentchat/session/c?parent=p&mode=unknown',
  )

  const sameDay = new Date()
  sameDay.setHours(9, 5, 7, 0)
  assert.equal(formatClock(sameDay.toISOString()), '09:05:07')
  assert.equal(formatClock('not-a-date'), '')

  assert.equal(hueFor('coordinator', true), QUEEN_HUE)
  assert.equal(hashName('alpha'), hashName('alpha'))
  assert.notEqual(hashName('alpha'), hashName('beta'))
  const alphaHue = hueFor('alpha')
  assert.ok(WORKER_HUES.includes(alphaHue))
  assert.notEqual(alphaHue, hueFor('beta'))
  assert.match(accentFor(alphaHue), /^hsl\(/)

  for (const hue of [QUEEN_HUE, alphaHue, hueFor('beta')]) {
    for (const state of ['working', 'waiting', 'starting', 'stopped', 'landed', 'killed']) {
      const sprite = buildBeeSprite(hue, state, 0, hue === QUEEN_HUE)
      assert.ok(sprite.paths.length > 8, `${state} hue ${hue} should have shaded color layers`)
      assert.ok(sprite.paths.every((path) => path.d.startsWith('M') && path.fill))
    }
  }
  const queenSprite = plain(buildBeeSprite(QUEEN_HUE, 'working', 0, true))
  const workerSprite = plain(buildBeeSprite(alphaHue, 'working', 0, false))
  assert.ok(queenSprite.paths.some((path) => path.fill === 'rgb(255, 205, 72)'), 'queen wears the gold crown')
  assert.equal(workerSprite.paths.some((path) => path.fill === 'rgb(255, 205, 72)'), false)
  const frameA = JSON.stringify(buildBeeSprite(alphaHue, 'working', 0, false).paths)
  const frameB = JSON.stringify(buildBeeSprite(alphaHue, 'working', 1, false).paths)
  const landed = JSON.stringify(buildBeeSprite(alphaHue, 'landed', 0, false).paths)
  assert.notEqual(frameA, frameB, 'the two flying poses differ for wing flapping')
  assert.notEqual(frameA, landed, 'landed wings differ from flying wings')
  assert.equal(buildBeeSprite(alphaHue, 'unknown-state', 0, false).state, 'working')

  const members = [
    { name: 'alpha', status: 'working', created_at: '1' },
    { name: 'beta', status: 'stopped', created_at: '2' },
    { name: 'gone', status: 'killed', killed_at: 'x' },
    { name: 'delta', status: 'waiting', created_at: '3' },
  ]
  const ring = plain(hiveSlots(members))
  assert.deepEqual(ring.map((slot) => slot.member.name), ['alpha', 'beta', 'delta'])
  assert.deepEqual(ring.map((slot) => slot.status), ['working', 'stopped', 'waiting'])
  assert.equal(ring[0].hue, hueFor('alpha'))
  assert.equal(ring[0].x, 50)
  assert.ok(Math.abs(ring[0].y - 20) < 1e-9)
  for (const slot of ring) {
    assert.ok(slot.x >= 13 && slot.x <= 87, `x ${slot.x}`)
    assert.ok(slot.y >= 20 && slot.y <= 80, `y ${slot.y}`)
    assert.equal(slot.accent, accentFor(slot.hue))
  }

  const many = Array.from({ length: 10 }, (_, index) => ({
    name: `w${index}`,
    status: index < 2 ? 'working' : index === 9 ? 'starting' : 'stopped',
    created_at: String(100 - index),
  }))
  const picked = plain(stageMembers(many).map((member) => member.name))
  assert.equal(picked.length, 8)
  for (const required of ['w0', 'w1', 'w9', 'w2']) assert.ok(picked.includes(required), required)
  assert.equal(picked.includes('w8'), false)
  assert.equal(stageMembers(members).length, 3)
  assert.equal(queenStatus({ working: 1, waiting: 0, stopped: 2, starting: 0 }), 'working')
  assert.equal(queenStatus({ working: 0, waiting: 1, stopped: 1, starting: 0 }), 'waiting')
  assert.equal(queenStatus({ working: 0, waiting: 0, stopped: 2, starting: 1 }), 'working')
  assert.equal(queenStatus({ working: 0, waiting: 0, stopped: 2, starting: 0 }), 'stopped')
})

test('client styles use only the observed DSH alias tokens and prefix every class', () => {
  const allowed = new Set([
    '--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2', '--dsw-alias-bg-overlay',
    '--dsw-alias-border-l1', '--dsw-alias-border-l2', '--dsw-alias-brand-primary',
    '--dsw-alias-label-primary', '--dsw-alias-label-secondary',
    '--dsw-alias-state-error-primary', '--dsw-alias-state-idle-primary',
    '--dsw-alias-state-success-primary', '--dsw-alias-state-warn-primary', '--dsw-specific-sidebar-fill',
  ])
  const used = new Set([...source.matchAll(/var\((--dsw-[a-z0-9-]+)\)/g)].map((match) => match[1]))
  for (const token of used) assert.ok(allowed.has(token), `unexpected theme token ${token}`)
  assert.ok(!source.includes('--dsh-alias-'))
})
