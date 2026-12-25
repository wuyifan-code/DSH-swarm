/** Host-side read-only snapshot bridge for the DSH Swarm board UI. */

import { createHash } from 'node:crypto'

export const SNAPSHOT_PATH = '/dsh-swarm/api/snapshot'
export const UI_POST_LIMIT = 100
export const UI_POST_TEXT_LIMIT = 6000
export const UI_BRIEF_TEXT_LIMIT = 12000

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function clip(text, limit) {
  const value = typeof text === 'string' ? text : String(text ?? '')
  return {
    text: value.length > limit ? value.slice(0, limit) : value,
    truncated: value.length > limit,
    length: value.length,
  }
}

/**
 * Build the serializable state behind the right-sidebar board. This function
 * is read-only: it never creates a board for a session that has none.
 */
export function buildSwarmSnapshot(ctx, store, requestedSessionId) {
  const agents = ctx.get?.('agents')
  const liveAgent = agents?.get?.(requestedSessionId)
  let root
  let rootId = requestedSessionId
  if (liveAgent) {
    try {
      root = ctx.subagents.rootOf(liveAgent)
      rootId = root.id
    } catch {
      root = undefined
    }
  }
  const state = store.peek(rootId)
  if (state === null || state === undefined) {
    return {
      version: 1,
      session_id: requestedSessionId,
      root_id: rootId,
      swarm: null,
    }
  }

  let capacity = null
  try {
    const observed = ctx.subagents.capacityOf(root ?? liveAgent)
    if (observed) capacity = { running: observed.running, limit: observed.limit }
  } catch {
    // Capacity is optional UI information when the root is not live.
  }

  const members = state.members.map((member) => {
    let status
    if (member.killedAt) status = 'killed'
    else if (member.id === null || member.id === undefined) status = 'starting'
    else {
      const live = agents?.get?.(member.id)
      if (!live) status = 'stopped'
      else status = live.status === 'running' ? 'working' : 'waiting'
    }
    const brief = clip(member.brief, UI_BRIEF_TEXT_LIMIT)
    return {
      name: member.name,
      id: member.id ?? null,
      subagent_mode: member.subagentMode === 'continuable' || member.subagentMode === 'one-shot' || member.subagentMode === 'unknown'
        ? member.subagentMode
        : 'continuable',
      status,
      model: member.model ?? null,
      brief: brief.text,
      brief_truncated: brief.truncated,
      brief_length: brief.length,
      created_at: member.createdAt ?? null,
      killed_at: member.killedAt ?? null,
      last_result: member.lastResult ?? null,
    }
  })

  const retained = state.posts
  const selected = retained.slice(-UI_POST_LIMIT)
  const posts = selected.map((post) => {
    const content = clip(post.text, UI_POST_TEXT_LIMIT)
    return {
      seq: post.seq,
      ts: post.ts,
      from: post.author,
      text: content.text,
      truncated: content.truncated,
      length: content.length,
      ...(post.kind === undefined ? {} : { kind: post.kind }),
    }
  })

  return {
    version: 1,
    session_id: requestedSessionId,
    root_id: rootId,
    swarm: {
      title: state.title,
      head: state.nextSeq - 1,
      created_at: state.createdAt,
      updated_at: state.updatedAt,
      capacity,
      members,
      posts,
      hidden_older_count: Math.max(0, retained.length - selected.length),
    },
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload)
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Length', Buffer.byteLength(body))
  res.end(body)
}

/** The Node-style route handler; exported separately so it can be tested without a listening server. */
export function createSnapshotHandler({ ctx, store }) {
  return (req, res, peer) => {
    if (peer?.principal?.kind !== 'owner') {
      sendJson(res, 403, { error: 'forbidden', message: 'Owner access is required to read the Swarm board.' })
      return
    }
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET')
      sendJson(res, 405, { error: 'method-not-allowed', message: 'Only GET is supported.' })
      return
    }
    let sessionId = ''
    try {
      sessionId = new URL(String(req.url), 'http://dsh-swarm.local').searchParams.get('sessionId') ?? ''
    } catch {
      sendJson(res, 400, { error: 'bad-request', message: 'Invalid request URL.' })
      return
    }
    if (sessionId.length === 0 || sessionId.length > 512 || /[\u0000-\u001f\u007f]/.test(sessionId)) {
      sendJson(res, 400, { error: 'bad-request', message: 'A valid sessionId query parameter is required.' })
      return
    }
    let body
    try {
      body = JSON.stringify(buildSwarmSnapshot(ctx, store, sessionId))
    } catch (error) {
      sendJson(res, 500, { error: 'snapshot-failed', message: errorMessage(error) })
      return
    }
    const etag = `"${createHash('sha256').update(body).digest('hex').slice(0, 32)}"`
    res.setHeader('ETag', etag)
    res.setHeader('Cache-Control', 'private, no-cache')
    if (req.headers['if-none-match'] === etag) {
      res.statusCode = 304
      res.end()
      return
    }
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Content-Length', Buffer.byteLength(body))
    res.end(body)
  }
}

/**
 * Register the snapshot route when the composition has a web server. Headless
 * DSH profiles keep the host-only tools and simply skip this optional bridge.
 */
export function registerSwarmUiBridge(ctx, store) {
  const handler = createSnapshotHandler({ ctx, store })
  const route = { kind: 'exact', path: SNAPSHOT_PATH, auth: 'required', handler }
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (scope) => {
      scope.effect(() => scope.webServer.register(route), 'dsh-swarm: snapshot route')
    })
    return
  }
  const webServer = ctx.get?.('webServer')
  if (webServer?.register) {
    ctx.effect(() => webServer.register(route), 'dsh-swarm: snapshot route')
  }
}
