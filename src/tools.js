/** Tool definitions for the DSH Swarm host plugin. */

import {
  formatPostForDelivery,
  parseMentions,
  renderBoardView,
  validateBrief,
  validateTitle,
  validateWorkerName,
} from './protocol.js'
import { buildWorkerPrompt, SWARM_TOOL_GUIDANCE } from './prompts.js'

const OBJECT_OUTPUT = { type: 'object' }

function textBlock(text) {
  return [{ type: 'text', text }]
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function requiredString(args, field, label = field) {
  const value = args?.[field]
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${label} must be a non-empty string.`)
  }
  return value.trim()
}

/** Optional string argument where null, undefined and whitespace-only mean omitted. */
function optionalText(args, field) {
  const value = args?.[field]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new Error(`${field} must be a string when provided.`)
  const trimmed = value.trim()
  return trimmed.length === 0 ? undefined : trimmed
}

function integerArg(value, name, { min, max, fallback }) {
  if (value === undefined) return fallback
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer from ${min} through ${max}.`)
  }
  return value
}

function plainModel(model) {
  if (model === null || model === undefined) return null
  const result = { provider: model.provider, model: model.model }
  if (model.reasoningEffort !== undefined) result.reasoningEffort = model.reasoningEffort
  return result
}

/** Routes DSH currently permits this caller to use, mirroring the built-in subagent tool policy. */
function routeInfo(ctx, agent) {
  const settings = ctx.get?.('subagentModelSelection')
  const allowed = settings?.allowedRoutes?.()
  if (allowed !== undefined) {
    return { mode: 'explicit', routes: allowed.map(plainModel).filter(Boolean) }
  }
  const current = agent.model?.current?.()
  return { mode: 'inherited-only', routes: current ? [plainModel(current)] : [] }
}

function isModelAllowed(routes, provider, model) {
  return routes.some((route) => route.provider === provider && route.model === model)
}

function briefPreview(brief, max = 220) {
  const flat = String(brief ?? '').replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

function renderStatus(value) {
  const lines = [`Swarm "${value.title}" — root ${value.root_id}; board head #${value.head}.`]
  if (value.capacity) {
    lines.push(`Workers running: ${value.capacity.running}/${value.capacity.limit}.`)
  }
  if (value.members.length === 0) {
    lines.push('Members: (none yet). Add one with swarm({action:"add", name, brief}).')
  } else {
    lines.push('Members:')
    for (const member of value.members) {
      const model = member.model ? ` [${member.model.provider}/${member.model.model}]` : ''
      const last = member.last_result ? ` last=${member.last_result.stopReason}` : ''
      lines.push(`- @${member.name} (${member.id ?? 'starting'}) — ${member.status}${model}${last}: ${member.brief_preview}`)
    }
  }
  if (value.warning) lines.push(`Warning: ${value.warning}`)
  lines.push('Use read_board({since:N}) or swarm_wait({since:N}) to read posts.')
  return lines.join('\n')
}

function renderSwarm(value) {
  switch (value.action) {
    case 'status':
      return renderStatus(value)
    case 'title':
      return `Swarm title set to "${value.title}".`
    case 'add':
      return `Started swarm worker "${value.member.name}" (${value.member.id}). Board brief is #${value.post_seq}; head is #${value.head}.`
    case 'kill':
      return value.already_killed
        ? `Worker "${value.name}" was already killed.`
        : `Killed swarm worker "${value.name}". Killed names cannot be reused.${value.warnings?.length ? ` Warnings: ${value.warnings.join('; ')}` : ''}`
    case 'models': {
      const lines = [`Allowed worker model routes (${value.mode}):`]
      if (value.routes.length === 0) lines.push('(none reported)')
      else for (const route of value.routes) lines.push(`- ${route.provider}/${route.model}${route.reasoningEffort ? ` (reasoning_effort=${route.reasoningEffort})` : ''}`)
      return lines.join('\n')
    }
    case 'model':
      return `Worker "${value.name}" will use ${value.model.provider}/${value.model.model}${value.model.reasoningEffort ? ` with reasoning_effort=${value.model.reasoningEffort}` : ''} for future steps.`
    default:
      return JSON.stringify(value)
  }
}

function renderPost(value) {
  const parts = [`Posted #${value.seq} as ${value.from}; board head #${value.head}.`]
  if (value.delivered.length > 0) parts.push(`Woke: ${value.delivered.map((name) => `@${name}`).join(', ')}.`)
  if (value.skipped.length > 0) parts.push(`Already waiting on board: ${value.skipped.map((item) => `@${item.name}`).join(', ')}.`)
  if (value.warnings.length > 0) parts.push(`Delivery warnings: ${value.warnings.map((item) => item.message).join('; ')}`)
  return parts.join(' ')
}

/**
 * Build the four raw DSH ToolDefinitions. Raw definitions keep the plugin free of
 * runtime npm dependencies; every action validates its own inputs.
 */
export function buildSwarmTools(ctx, store, runtime, config) {
  const { lifetime } = runtime
  const defaultWaitTimeoutMs = config.defaultWaitTimeoutMs ?? 60_000

  function unloadingError() {
    return new Error('dsh-swarm plugin unloaded')
  }

  /** Combine a tool call's signal with the plugin lifetime for DSH calls that can wait or retry. */
  function lifecycleSignal(exec) {
    return typeof AbortSignal.any === 'function'
      ? AbortSignal.any([exec.signal, lifetime.signal])
      : exec.signal
  }

  function callingAgent(exec, toolName) {
    if (!exec?.agent) throw new Error(`${toolName} requires a calling agent.`)
    return exec.agent
  }

  function rootContext(exec, toolName) {
    const agent = callingAgent(exec, toolName)
    const root = ctx.subagents.rootOf(agent)
    runtime.roots.set(root.id, root)
    return { agent, root, rootId: root.id, isRoot: root.id === agent.id }
  }

  function requireCoordinator(exec, action) {
    const info = rootContext(exec, 'swarm')
    if (!info.isRoot) throw new Error(`Only the swarm coordinator (root agent) can use swarm({action:"${action}"}).`)
    return info
  }

  function notifyBoard(rootId) {
    const listeners = runtime.waiters.get(rootId)
    if (!listeners || listeners.size === 0) return 0
    let count = 0
    for (const wake of [...listeners]) {
      count += 1
      wake()
    }
    return count
  }

  /**
   * Serialize same-root board mutations and mention delivery in this process.
   * Never hold this lock across activation.dispose(): the worker being stopped
   * may itself be waiting for this lock to post its last update.
   */
  function waitForTurn(previous) {
    if (runtime.closed || lifetime.signal.aborted) return Promise.reject(unloadingError())
    return new Promise((resolve, reject) => {
      let settled = false
      const onAbort = () => {
        if (settled) return
        settled = true
        lifetime.signal.removeEventListener('abort', onAbort)
        reject(unloadingError())
      }
      lifetime.signal.addEventListener('abort', onAbort, { once: true })
      previous.catch(() => {}).then(() => {
        if (settled) return
        settled = true
        lifetime.signal.removeEventListener('abort', onAbort)
        resolve()
      })
    })
  }

  async function withRootLock(rootId, task) {
    if (runtime.closed || lifetime.signal.aborted) throw unloadingError()
    const previous = runtime.locks.get(rootId) ?? Promise.resolve()
    let release
    const gate = new Promise((resolve) => { release = resolve })
    const tail = previous.catch(() => {}).then(() => gate)
    runtime.locks.set(rootId, tail)
    try {
      // A queued worker must stop waiting when the plugin unloads; otherwise
      // teardown's dispose could wait for an Agent blocked on this lock forever.
      await waitForTurn(previous)
      if (runtime.closed || lifetime.signal.aborted) throw unloadingError()
      return await task()
    } finally {
      release()
      if (runtime.locks.get(rootId) === tail) runtime.locks.delete(rootId)
    }
  }

  function waitingIds(rootId) {
    return new Set(runtime.activeWaits.get(rootId)?.keys() ?? [])
  }

  function addActiveWait(rootId, agentId) {
    let members = runtime.activeWaits.get(rootId)
    if (!members) {
      members = new Map()
      runtime.activeWaits.set(rootId, members)
    }
    members.set(agentId, (members.get(agentId) ?? 0) + 1)
  }

  function removeActiveWait(rootId, agentId) {
    const members = runtime.activeWaits.get(rootId)
    if (!members) return
    const next = (members.get(agentId) ?? 0) - 1
    if (next > 0) members.set(agentId, next)
    else members.delete(agentId)
    if (members.size === 0) runtime.activeWaits.delete(rootId)
  }

  function readBoardValue(state, { since, limit, timedOut }) {
    const head = state.nextSeq - 1
    const filtered = state.posts.filter((post) => post.seq > since)
    const page = filtered.slice(0, limit).map((post) => ({
      seq: post.seq,
      ts: post.ts,
      from: post.author,
      text: post.text,
      ...(post.kind === undefined ? {} : { kind: post.kind }),
    }))
    const nextSince = page.length > 0 ? page[page.length - 1].seq : since
    return {
      root_id: state.rootId,
      title: state.title,
      head,
      since,
      next_since: nextSince,
      has_more: filtered.length > page.length,
      messages: page,
      ...(timedOut === undefined ? {} : { timed_out: timedOut }),
    }
  }

  function authorName(agent, rootId, state) {
    if (agent.id === rootId) return 'coordinator'
    const member = state.members.find((candidate) => candidate.id === agent.id)
    if (member) return member.name
    try {
      return ctx.subagents.namesOf(agent).self
    } catch {
      return agent.id
    }
  }

  function appendSystemNotice(rootId, text) {
    const post = store.addPost(rootId, { author: 'system', text })
    notifyBoard(rootId)
    return post
  }

  async function deliverMentions({ sender, rootId, state, post, exec, waitingAtPost }) {
    const mentions = parseMentions(post.text)
    const delivered = []
    const skipped = []
    const warnings = []
    if (mentions.length === 0) return { delivered, skipped, warnings }

    const targets = new Map()
    const addTarget = (id, name) => {
      if (id === undefined || id === null || id === sender.id) return
      if (!targets.has(id)) targets.set(id, { id, name })
    }

    for (const mention of mentions) {
      if (mention === 'all') {
        if (sender.id !== rootId) addTarget(rootId, 'coordinator')
        for (const member of state.members) {
          if (member.id && !member.killedAt) addTarget(member.id, member.name)
        }
        continue
      }
      if (mention === 'coordinator') {
        addTarget(rootId, 'coordinator')
        continue
      }
      const member = state.members.find((candidate) => candidate.name === mention)
      if (!member) {
        warnings.push({ name: mention, message: `@${mention} did not match any swarm member` })
      } else if (member.killedAt) {
        warnings.push({ name: mention, message: `@${mention} is killed and cannot receive messages` })
      } else if (member.id === null) {
        warnings.push({ name: mention, message: `@${mention} is still starting` })
      } else {
        addTarget(member.id, member.name)
      }
    }

    for (const target of targets.values()) {
      if (waitingAtPost.has(target.id)) {
        skipped.push({ name: target.name, reason: 'waiting on board' })
        continue
      }
      if (runtime.closed || lifetime.signal.aborted) {
        warnings.push({ name: target.name, message: `did not wake @${target.name}: dsh-swarm plugin unloaded` })
        continue
      }
      try {
        await ctx.subagents.sendMessage(
          sender,
          target.id,
          [{ type: 'text', text: formatPostForDelivery(post) }],
          { signal: lifecycleSignal(exec) },
        )
        delivered.push(target.name)
      } catch (error) {
        warnings.push({ name: target.name, message: `could not wake @${target.name}: ${errorMessage(error)}` })
      }
    }
    return { delivered, skipped, warnings }
  }

  async function statusValue(exec) {
    const { agent, rootId } = rootContext(exec, 'swarm')
    const state = store.ensure(rootId)
    const agents = ctx.get?.('agents')
    const members = state.members.map((member) => {
      let status
      if (member.killedAt) status = 'killed'
      else if (member.id === null) status = 'starting'
      else {
        // The subagent catalog's `activity` only says whether the child Session
        // is resident. Live execution state comes from the actual Agent instance.
        const liveAgent = agents?.get?.(member.id)
        if (!liveAgent) status = 'stopped'
        else status = liveAgent.status === 'running' ? 'working' : 'waiting'
      }
      return {
        name: member.name,
        id: member.id,
        status,
        model: member.model ?? null,
        brief_preview: briefPreview(member.brief),
        ...(member.lastResult ? { last_result: member.lastResult } : {}),
      }
    })
    let capacity = null
    try {
      const observed = ctx.subagents.capacityOf(agent)
      capacity = { running: observed.running, limit: observed.limit }
    } catch {
      // Capacity is informational; status still works if the tree is between owners.
    }
    return {
      kind: 'swarm',
      action: 'status',
      root_id: rootId,
      title: state.title,
      head: state.nextSeq - 1,
      members,
      capacity,
    }
  }

  async function addWorker(args, exec) {
    const { agent, rootId } = requireCoordinator(exec, 'add')
    if (args === null || typeof args !== 'object') throw new Error('swarm add requires arguments.')
    const name = validateWorkerName(args.name)
    const brief = validateBrief(args.brief)
    const explicitProvider = optionalText(args, 'provider')
    const explicitModel = optionalText(args, 'model')
    const explicitEffort = optionalText(args, 'reasoning_effort')
    if ((explicitProvider === undefined) !== (explicitModel === undefined)) {
      throw new Error('provider and model must be provided together.')
    }
    if (explicitEffort !== undefined && explicitProvider === undefined) {
      throw new Error('reasoning_effort requires provider and model.')
    }
    let explicitAgentOptions
    if (explicitProvider !== undefined) {
      const routes = routeInfo(ctx, agent)
      if (!isModelAllowed(routes.routes, explicitProvider, explicitModel)) {
        const allowed = routes.routes.map((route) => `${route.provider}/${route.model}`).join(', ') || '(none)'
        throw new Error(`Route ${explicitProvider}/${explicitModel} is not allowed for swarm workers. Allowed routes: ${allowed}.`)
      }
      explicitAgentOptions = {
        provider: explicitProvider,
        model: explicitModel,
        ...(explicitEffort ? { reasoningEffort: explicitEffort } : {}),
      }
    }

    return await withRootLock(rootId, async () => {
      if (runtime.lifetime.signal.aborted) throw new Error('dsh-swarm plugin is unloading; no worker was started.')
      const subagentProvider = ctx.subagents.getProvider?.(config.subagentProvider)
      if (!subagentProvider) {
        throw new Error(`Subagent provider "${config.subagentProvider}" is not registered in this DSH host.`)
      }

      let agentOptions = explicitAgentOptions
      if (agentOptions === undefined && subagentProvider.agentRouteDefaults === undefined) {
        // Mirror dsh-tool-subagent: an explicit Host default child route replaces
        // parent inheritance; no setting means the child inherits the parent.
        const defaultRoute = ctx.get?.('subagentModelSelection')?.defaultRoute?.()
        if (defaultRoute?.provider && defaultRoute?.model) {
          agentOptions = { provider: defaultRoute.provider, model: defaultRoute.model }
        }
      }

      const state = store.ensure(rootId)
      const existing = state.members.find((member) => member.name === name)
      if (existing) {
        throw new Error(existing.killedAt
          ? `Worker name "${name}" belonged to a killed worker and cannot be reused; choose a new name.`
          : `A worker named "${name}" already exists in this swarm.`)
      }
      let capacity = null
      try {
        capacity = ctx.subagents.capacityOf(agent)
      } catch {
        // startActivation is the authority on admission.
      }
      if (capacity && capacity.running >= capacity.limit) {
        throw new Error(`Subagent capacity is full (${capacity.running}/${capacity.limit}). Wait for a worker to finish or kill one before adding another.`)
      }

      const model = agentOptions ? plainModel(agentOptions) : null
      store.mutate(rootId, (current) => {
        const duplicate = current.members.find((member) => member.name === name)
        if (duplicate) {
          throw new Error(duplicate.killedAt
            ? `Worker name "${name}" belonged to a killed worker and cannot be reused; choose a new name.`
            : `A worker named "${name}" already exists in this swarm.`)
        }
        current.members.push({
          name,
          id: null,
          brief,
          model,
          subagentMode: subagentProvider.continuable === true ? 'continuable' : 'unknown',
          createdAt: new Date().toISOString(),
        })
      })

      const prompt = buildWorkerPrompt({ name, title: state.title, brief })
      const maxDepth = ctx.subagents.resolveMaxDepth?.()
      const signal = lifecycleSignal(exec)
      let started
      try {
        started = await ctx.subagents.startActivation({
          provider: config.subagentProvider,
          label: `Swarm worker: ${name}`,
          name,
          prompt: [{ type: 'text', text: prompt }],
          parent: agent,
          ...(agentOptions ? { agentOptions } : {}),
          ...(maxDepth !== undefined ? { maxDepth } : {}),
          signal,
          delivery: 'parent',
        })
      } catch (error) {
        store.mutate(rootId, (current) => {
          current.members = current.members.filter((candidate) => !(candidate.name === name && candidate.id === null))
        })
        throw new Error(`Failed to start swarm worker "${name}": ${errorMessage(error)}`)
      }

      if (runtime.lifetime.signal.aborted) {
        runtime.activations.delete(started.childId)
        try {
          store.mutate(rootId, (current) => {
            current.members = current.members.filter((candidate) => !(candidate.name === name && candidate.id === null))
          })
        } catch (error) {
          ctx.logger?.warn?.(`dsh-swarm: failed to roll back starting member ${name}: ${errorMessage(error)}`)
        }
        try {
          await started.dispose()
        } catch {
          // The plugin is already unloading; the startup is being discarded.
        }
        throw new Error(`dsh-swarm plugin unloaded while worker "${name}" was starting.`)
      }

      const childId = started.childId
      runtime.activations.set(childId, started)
      const bound = store.mutate(rootId, (current) => {
        const member = current.members.find((candidate) => candidate.name === name && candidate.id === null)
        if (!member) return false
        member.id = childId
        return true
      }).result
      if (!bound) {
        runtime.activations.delete(childId)
        try {
          await started.dispose()
        } catch {
          // The roster entry disappeared; the untracked worker is still stopped.
        }
        throw new Error(`Swarm roster entry for "${name}" disappeared while starting; the worker was disposed.`)
      }

      const settle = (outcome) => {
        if (runtime.closed) return
        void withRootLock(rootId, async () => {
          if (runtime.closed) return
          const notice = store.mutate(rootId, (current) => {
            const currentMember = current.members.find((candidate) => candidate.id === childId)
            if (!currentMember) return null
            currentMember.lastResult = outcome
            currentMember.lastResultAt = new Date().toISOString()
            const failed = !['completed', 'aborted'].includes(outcome.stopReason)
            return failed && !currentMember.killedAt
              ? `Worker "${name}" ended with ${outcome.stopReason}${outcome.diagnostic ? `: ${outcome.diagnostic}` : ''}`
              : null
          }).result
          if (typeof notice === 'string') appendSystemNotice(rootId, notice)
          // A naturally settled activation is closed. Keeping its handle would
          // make kill() await a no-op instead of interrupting a later cold resume.
          if (runtime.activations.get(childId) === started) runtime.activations.delete(childId)
        }).catch((error) => {
          ctx.logger?.warn?.(`dsh-swarm: failed to record result for ${name}: ${errorMessage(error)}`)
        })
      }
      Promise.resolve(started.result).then(
        (result) => settle({
          stopReason: result?.stopReason ?? 'unknown',
          ...(result?.diagnostic ? { diagnostic: result.diagnostic } : {}),
        }),
        (error) => settle({ stopReason: 'error', diagnostic: errorMessage(error) }),
      )

      const post = store.addPost(rootId, {
        author: 'coordinator',
        authorId: rootId,
        kind: 'brief',
        text: `@${name} ${brief}`,
      })
      notifyBoard(rootId)
      return {
        kind: 'swarm',
        action: 'add',
        root_id: rootId,
        title: state.title,
        member: { name, id: childId, status: 'working', model },
        post_seq: post.seq,
        head: store.ensure(rootId).nextSeq - 1,
      }
    })
  }

  async function killWorker(args, exec) {
    const { agent, rootId } = requireCoordinator(exec, 'kill')
    const name = requiredString(args, 'name', 'name')

    const outcome = await withRootLock(rootId, async () => {
      const state = store.ensure(rootId)
      const member = state.members.find((candidate) => candidate.name === name)
      if (!member) throw new Error(`No swarm worker named "${name}".`)
      const marked = store.mutate(rootId, (current) => {
        const target = current.members.find((candidate) => candidate.name === name)
        if (!target) return 'missing'
        if (target.killedAt) return 'already'
        target.killedAt = new Date().toISOString()
        return 'killed'
      }).result
      if (marked === 'missing') throw new Error(`No swarm worker named "${name}".`)
      if (marked === 'already') return { already: true, warnings: [], activation: null }

      const warnings = []
      const activation = member.id ? runtime.activations.get(member.id) : undefined
      if (member.id) {
        runtime.activations.delete(member.id)
        // Always interrupt the durable child id: after cold resume DSH owns a
        // new activation that this plugin never received a handle for.
        try {
          ctx.subagents.interrupt(member.id, { kind: 'ancestor', agent })
        } catch (error) {
          warnings.push(`interrupt failed: ${errorMessage(error)}`)
        }
      }
      appendSystemNotice(rootId, `Worker "${name}" was killed by the coordinator.`)
      return { already: false, warnings, activation }
    })

    if (outcome.already) {
      return { kind: 'swarm', action: 'kill', root_id: rootId, name, already_killed: true, warnings: [] }
    }
    // Release the root lock before awaiting disposal: a worker may be queued on
    // that lock while finishing its interrupted post_message call.
    if (outcome.activation) {
      try {
        await outcome.activation.dispose()
      } catch (error) {
        outcome.warnings.push(`dispose failed: ${errorMessage(error)}`)
      }
    }
    return { kind: 'swarm', action: 'kill', root_id: rootId, name, already_killed: false, warnings: outcome.warnings }
  }

  const swarm = {
    name: 'swarm',
    host: 'independent',
    description:
      'Manage a DSH swarm (Preview). Actions: status (who is working/waiting/stopped/killed and live capacity), title (name the swarm), add (start a named worker with a complete standalone brief), kill (permanently remove a worker from the swarm), models (list allowed worker LLM routes), model (switch a non-running worker\'s LLM route). Load the `swarm` skill before coordinating. Only the root coordinator can call this tool. Workers use post_message, read_board, and swarm_wait.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['status', 'title', 'add', 'kill', 'models', 'model'],
          description: 'The swarm management action to perform.',
        },
        title: { type: 'string', description: 'New title for action=title (1-120 characters).' },
        name: { type: 'string', description: 'Worker name for add/kill/model. Lowercase letters, digits, hyphens; 1-32 chars; not coordinator/all/lead.' },
        brief: { type: 'string', description: 'For action=add: the complete standalone assignment. Workers cannot see your conversation.' },
        provider: { type: 'string', description: 'Optional LLM provider id for add/model. Requires model and an allowed DSH route.' },
        model: { type: 'string', description: 'Optional LLM model id for add/model. Requires provider.' },
        reasoning_effort: { type: 'string', description: 'Optional reasoning effort id for add/model.' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: OBJECT_OUTPUT,
      render: (_args, value) => textBlock(renderSwarm(value)),
    },
    guidance: { order: 'TOOL_SUBAGENT', text: SWARM_TOOL_GUIDANCE },
    isConcurrencySafe: (args) => args?.action === 'status' || args?.action === 'models',
    async execute(args, exec) {
      const action = requiredString(args, 'action', 'action')
      switch (action) {
        case 'status':
          return await statusValue(exec)
        case 'title': {
          const { rootId } = requireCoordinator(exec, 'title')
          const title = validateTitle(args.title)
          return await withRootLock(rootId, async () => {
            const { state } = store.mutate(rootId, (current) => { current.title = title })
            return { kind: 'swarm', action: 'title', root_id: rootId, title: state.title }
          })
        }
        case 'add':
          return await addWorker(args, exec)
        case 'kill':
          return await killWorker(args, exec)
        case 'models': {
          const { agent } = rootContext(exec, 'swarm')
          return { kind: 'swarm', action: 'models', ...routeInfo(ctx, agent) }
        }
        case 'model': {
          const { agent, rootId } = requireCoordinator(exec, 'model')
          const name = requiredString(args, 'name', 'name')
          const provider = requiredString(args, 'provider', 'provider')
          const modelId = requiredString(args, 'model', 'model')
          const reasoningEffort = optionalText(args, 'reasoning_effort')
          const routes = routeInfo(ctx, agent)
          if (!isModelAllowed(routes.routes, provider, modelId)) {
            const allowed = routes.routes.map((route) => `${route.provider}/${route.model}`).join(', ') || '(none)'
            throw new Error(`Route ${provider}/${modelId} is not allowed for swarm workers. Allowed routes: ${allowed}.`)
          }
          return await withRootLock(rootId, async () => {
            const state = store.ensure(rootId)
            const member = state.members.find((candidate) => candidate.name === name)
            if (!member) throw new Error(`No swarm worker named "${name}".`)
            if (member.killedAt) throw new Error(`Worker "${name}" is killed.`)
            if (!member.id) throw new Error(`Worker "${name}" has not started yet.`)
            const liveAgent = ctx.get?.('agents')?.get?.(member.id)
            if (liveAgent?.status === 'running') {
              throw new Error(`Worker "${name}" is working. Switch its model only while it is not running (idle or stopped).`)
            }
            const selection = {
              provider,
              model: modelId,
              ...(reasoningEffort ? { reasoningEffort } : {}),
            }
            const selected = await ctx.subagents.selectModel(
              member.id,
              selection,
              { kind: 'ancestor', agent },
              lifecycleSignal(exec),
            )
            const chosen = plainModel(selected ?? selection)
            store.mutate(rootId, (current) => {
              const target = current.members.find((candidate) => candidate.name === name)
              if (!target) throw new Error(`No swarm worker named "${name}".`)
              if (target.killedAt) throw new Error(`Worker "${name}" was killed while switching its model.`)
              target.model = chosen
            })
            return { kind: 'swarm', action: 'model', root_id: rootId, name, model: chosen }
          })
        }
        default:
          throw new Error(`Unknown swarm action "${action}". Use status, title, add, kill, models, or model.`)
      }
    },
  }

  const postMessage = {
    name: 'post_message',
    host: 'independent',
    description:
      'Post a message to the shared swarm board. Every @mentioned live member is woken with this post; @all wakes everyone else, @coordinator wakes the root coordinator. A post without mentions is still readable on the board and by swarm_wait, but does not wake an idle member. Returns the assigned sequence number and delivery status.',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Message text. Address members as @name. Use [done] or [blocked] prefixes for final reports or blockers.' },
      },
      required: ['text'],
      additionalProperties: false,
    },
    output: {
      schema: OBJECT_OUTPUT,
      render: (_args, value) => textBlock(renderPost(value)),
    },
    async execute(args, exec) {
      const { agent, rootId } = rootContext(exec, 'post_message')
      const raw = requiredString(args, 'text', 'text')
      if (raw.length > 60_000) throw new Error('Board post is too long (maximum 60000 characters).')
      return await withRootLock(rootId, async () => {
        if (runtime.lifetime.signal.aborted) throw new Error('post_message is unavailable because the dsh-swarm plugin unloaded.')
        const state = store.ensure(rootId)
        if (agent.id !== rootId) {
          const senderMember = state.members.find((member) => member.id === agent.id)
          if (senderMember?.killedAt) {
            throw new Error(`Worker "${senderMember.name}" was killed and may not post to the swarm board.`)
          }
        }
        const author = authorName(agent, rootId, state)
        const post = store.addPost(rootId, { author, authorId: agent.id, text: raw })
        const fresh = store.ensure(rootId)
        const waitingAtPost = waitingIds(rootId)
        notifyBoard(rootId)
        const delivery = await deliverMentions({ sender: agent, rootId, state: fresh, post, exec, waitingAtPost })
        return {
          kind: 'post',
          seq: post.seq,
          from: author,
          head: fresh.nextSeq - 1,
          ...delivery,
        }
      })
    },
  }

  const readBoard = {
    name: 'read_board',
    host: 'independent',
    description:
      'Read messages from the shared swarm board, oldest first. `since` excludes posts with seq <= since (default 0); `limit` caps the page (default 50, maximum 200). Returns messages, the current head sequence, next_since for paging, and has_more.',
    parameters: {
      type: 'object',
      properties: {
        since: { type: 'integer', description: 'Return posts whose seq is greater than this. Defaults to 0.' },
        limit: { type: 'integer', description: 'Maximum posts to return, 1-200. Defaults to 50.' },
      },
      additionalProperties: false,
    },
    output: {
      schema: OBJECT_OUTPUT,
      render: (_args, value) => textBlock(renderBoardView(value.title, value)),
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      const { rootId } = rootContext(exec, 'read_board')
      const state = store.ensure(rootId)
      const since = integerArg(args?.since, 'since', { min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 0 })
      const limit = integerArg(args?.limit, 'limit', { min: 1, max: 200, fallback: 50 })
      return readBoardValue(state, { since, limit })
    },
  }

  const swarmWait = {
    name: 'swarm_wait',
    host: 'independent',
    description:
      'Wait until a new post appears on the shared swarm board, or until timeout_ms elapses. Returns the new messages after `since`. If posts already exist after `since`, returns immediately. `since` defaults to the current board head. Default timeout 60000 ms; allowed 1000-3600000 ms. No polling needed.',
    parameters: {
      type: 'object',
      properties: {
        since: { type: 'integer', description: 'Highest board seq you have already seen. Defaults to the current head.' },
        timeout_ms: { type: 'integer', description: 'Maximum wait in milliseconds, 1000-3600000. Defaults to 60000.' },
      },
      additionalProperties: false,
    },
    output: {
      schema: OBJECT_OUTPUT,
      render: (_args, value) => textBlock(renderBoardView(value.title, { ...value, timedOut: value.timed_out })),
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      const { agent, rootId } = rootContext(exec, 'swarm_wait')
      if (lifetime.signal.aborted) throw new Error('swarm_wait is unavailable because the dsh-swarm plugin unloaded.')
      if (exec.signal.aborted) throw exec.signal.reason ?? new Error('swarm_wait was aborted.')
      const state = store.ensure(rootId)
      const since = integerArg(args?.since, 'since', {
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
        fallback: state.nextSeq - 1,
      })
      const timeoutMs = integerArg(args?.timeout_ms, 'timeout_ms', {
        min: 1000,
        max: 3_600_000,
        fallback: defaultWaitTimeoutMs,
      })
      if (state.nextSeq - 1 > since) {
        return { ...readBoardValue(state, { since, limit: 50 }), timed_out: false }
      }

      addActiveWait(rootId, agent.id)
      return await new Promise((resolve, reject) => {
        let settled = false
        let timer
        const finish = (settle) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          runtime.waiters.get(rootId)?.delete(wake)
          if (runtime.waiters.get(rootId)?.size === 0) runtime.waiters.delete(rootId)
          removeActiveWait(rootId, agent.id)
          exec.signal.removeEventListener('abort', onAbort)
          lifetime.signal.removeEventListener('abort', onUnload)
          settle()
        }
        const wake = () => {
          try {
            const current = store.ensure(rootId)
            const view = readBoardValue(current, { since, limit: 50, timedOut: false })
            finish(() => resolve(view))
          } catch (error) {
            finish(() => reject(error))
          }
        }
        const onAbort = () => finish(() => reject(exec.signal.reason ?? new Error('swarm_wait was aborted.')))
        const onUnload = () => finish(() => reject(new Error('swarm_wait ended because the dsh-swarm plugin unloaded.')))
        let listeners = runtime.waiters.get(rootId)
        if (!listeners) {
          listeners = new Set()
          runtime.waiters.set(rootId, listeners)
        }
        listeners.add(wake)
        exec.signal.addEventListener('abort', onAbort, { once: true })
        lifetime.signal.addEventListener('abort', onUnload, { once: true })
        timer = setTimeout(() => {
          try {
            const current = store.ensure(rootId)
            const view = readBoardValue(current, { since, limit: 50 })
            finish(() => resolve({ ...view, timed_out: view.messages.length === 0 }))
          } catch (error) {
            finish(() => reject(error))
          }
        }, timeoutMs)
        if (exec.signal.aborted) onAbort()
        else if (lifetime.signal.aborted) onUnload()
      })
    },
  }

  return [swarm, postMessage, readBoard, swarmWait]
}
