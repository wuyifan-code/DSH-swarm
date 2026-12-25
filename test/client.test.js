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
  assert.equal(definitions[0].id, '@local/dsh-swarm')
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

test('client applies locale, right-sidebar tab type, body slot, and header button', () => {
  const plugin = loadClient()
  const namespaces = []
  const tabTypes = []
  const registrations = []
  const opened = []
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
    },
    slots: {
      inject(name, callback) {
        assert.ok(['sidebar.right.pane.tab', 'conversation.session.header.actions'].includes(name))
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

  const button = registrations.find((entry) => entry.meta.name === 'conversation.session.header.actions')
  assert.equal(button.meta.id, 'dsh-swarm-board')
  assert.equal(button.meta.locale, 'dshSwarm')
  assert.equal(typeof button.component, 'function')
  const injected = button.meta.inject('session-123')
  injected.openBoard()
  assert.deepEqual(opened, [['session-123', 'swarm-board']])
  assert.equal(effects.length, 4)
})

test('client pure helpers cover status counts, post roles, filters, mentions, scene nodes, and time formatting', () => {
  const { statusKey, countStatuses, postRole, filterPosts, splitMentions, sceneNodes, formatClock } = loadClient().__test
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

  const sameDay = new Date()
  sameDay.setHours(9, 5, 7, 0)
  assert.equal(formatClock(sameDay.toISOString()), '09:05:07')
  assert.equal(formatClock('not-a-date'), '')

  const lone = sceneNodes([{ name: 'solo', status: 'working' }])
  assert.equal(lone[0].x, 50)
  assert.equal(lone[0].y, 20)
  assert.equal(lone[0].status, 'working')
  const many = Array.from({ length: 10 }, (_, index) => ({ name: `w${index}`, status: index === 9 ? 'killed' : 'stopped' }))
  const ring = plain(sceneNodes(many))
  assert.equal(ring.length, 8)
  assert.equal(ring[0].member.name, 'w2')
  assert.equal(ring[7].status, 'killed')
  for (const node of ring) {
    assert.ok(node.x >= 12 && node.x <= 88, `x ${node.x}`)
    assert.ok(node.y >= 20 && node.y <= 80, `y ${node.y}`)
  }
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
