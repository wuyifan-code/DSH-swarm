import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'

const storeUrl = pathToFileURL(path.join(import.meta.dirname, '..', 'src', 'store.js')).href

function runWriter(dataDir, label, count) {
  const script = [
    `import { BoardStore } from ${JSON.stringify(storeUrl)}`,
    `const store = new BoardStore({ dataDir: ${JSON.stringify(dataDir)}, maxPosts: 500 })`,
    `for (let i = 0; i < ${count}; i++) store.addPost('root-processes', { author: ${JSON.stringify(label)}, text: 'message-' + i })`,
    'process.stdout.write("ok")',
  ].join('\n')
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk) => { out += chunk })
    child.stderr.on('data', (chunk) => { err += chunk })
    child.on('error', reject)
    child.on('exit', (code) => resolve({ code, out, err }))
  })
}

test('independent Node processes sharing one board lose no posts or sequence numbers', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-swarm-procs-'))
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }))
  const writers = 4
  const each = 10
  const results = await Promise.all(Array.from({ length: writers }, (_, i) => runWriter(dataDir, `writer-${i}`, each)))
  for (const result of results) {
    assert.equal(result.code, 0, result.err)
    assert.equal(result.out, 'ok')
  }
  const { BoardStore } = await import('../src/store.js')
  const state = new BoardStore({ dataDir, maxPosts: 500 }).ensure('root-processes')
  assert.equal(state.posts.length, writers * each)
  assert.deepEqual(state.posts.map((post) => post.seq).sort((a, b) => a - b), Array.from({ length: writers * each }, (_, i) => i + 1))
  const counts = new Map()
  for (const post of state.posts) counts.set(post.author, (counts.get(post.author) ?? 0) + 1)
  for (let i = 0; i < writers; i++) assert.equal(counts.get(`writer-${i}`), each)
  assert.equal(state.nextSeq, writers * each + 1)
})
