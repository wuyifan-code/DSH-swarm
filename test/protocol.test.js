import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatPostForDelivery,
  parseMentions,
  renderBoardView,
  validateBrief,
  validateTitle,
  validateWorkerName,
} from '../src/protocol.js'

test('worker names follow DSH naming rules and reserved aliases are rejected', () => {
  assert.equal(validateWorkerName(' parser '), 'parser')
  assert.equal(validateWorkerName('verifier-1'), 'verifier-1')
  for (const bad of ['Parser', '1parser', 'a_b', '', 'a'.repeat(33), 'coordinator', 'all', 'lead', null]) {
    assert.throws(() => validateWorkerName(bad))
  }
})

test('titles and briefs are normalized and validated', () => {
  assert.equal(validateTitle('  parser   rewrite '), 'parser rewrite')
  assert.throws(() => validateTitle('   '))
  assert.throws(() => validateTitle('x'.repeat(121)))
  assert.equal(validateBrief('  own src/a.js  '), 'own src/a.js')
  assert.throws(() => validateBrief(''))
})

test('mention parsing yields unique lowercase names in first-seen order', () => {
  assert.deepEqual(
    parseMentions('@parser fix it; email a@b.com; @coordinator @parser; @verifier-1 please check'),
    ['parser', 'coordinator', 'verifier-1'],
  )
  assert.deepEqual(parseMentions('@all: stop\n@#parser ignored\n@docs later'), ['all', 'docs'])
  assert.deepEqual(parseMentions('no mentions here'), [])
  assert.deepEqual(parseMentions('@Parser uppercase is not a name'), [])
})

test('board rendering reports empty pages, timeout, and paging', () => {
  const empty = renderBoardView('demo', {
    head: 0,
    since: 0,
    next_since: 0,
    has_more: false,
    messages: [],
    timedOut: true,
  })
  assert.match(empty, /timed out/)
  const some = renderBoardView('demo', {
    head: 3,
    since: 1,
    next_since: 2,
    has_more: true,
    messages: [{ seq: 2, ts: '2026-01-01T00:00:00.000Z', from: 'parser', kind: 'brief', text: '@parser do it' }],
  })
  assert.match(some, /#2 .*parser \[brief\]: @parser do it/)
  assert.match(some, /since=2/)
  assert.equal(formatPostForDelivery({ seq: 7, author: 'parser', text: 'hi' }), '[Swarm board #7] parser: hi')
})
