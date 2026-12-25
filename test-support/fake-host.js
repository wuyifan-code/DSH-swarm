/** Small in-process stand-in for the DSH host services dsh-swarm uses. */

export function createFakeHost() {
  const registered = new Map()
  const disposers = []
  const skills = []
  const starts = []
  const sent = []
  const disposed = []
  const interrupted = []
  const selected = []
  const children = new Map()
  const live = new Map()
  const agentsById = new Map()
  const failures = new Set()
  const deliveryHolds = new Map()
  let counter = 0
  let startError = null
  let maxDepth = 1
  let defaultRoute = null
  let allowedRoutes = [
    { provider: 'deepseek', model: 'deepseek-chat' },
    { provider: 'deepseek', model: 'deepseek-reasoner' },
  ]
  const currentModel = { provider: 'deepseek', model: 'deepseek-chat' }
  const spawnProvider = {
    name: 'spawn',
    capabilities: { agentOptions: true, agentPreset: false, depthLimit: true },
    inheritsParentContext: false,
    continuable: true,
  }

  const root = {
    id: 'root-session',
    model: { current: () => currentModel },
  }
  agentsById.set(root.id, root)

  const ctx = {
    logger: { info() {}, warn() {} },
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') disposers.push(cleanup)
      return cleanup
    },
    tools: {
      register(definition) {
        registered.set(definition.name, definition)
        return () => registered.delete(definition.name)
      },
    },
    get(service) {
      if (service === 'skills') {
        return {
          register(skill) {
            skills.push(skill)
            return () => {}
          },
        }
      }
      if (service === 'agents') return { get: (id) => live.get(id) }
      if (service === 'subagentModelSelection') {
        return {
          allowedRoutes: () => allowedRoutes,
          defaultRoute: () => defaultRoute,
        }
      }
      return undefined
    },
    subagents: {
      rootOf(agent) {
        return agent.root ?? agent
      },
      namesOf(agent) {
        if (agent.id === root.id) return { self: 'lead' }
        return { self: agent.name, parent: 'lead' }
      },
      getProvider(name) {
        return name === 'spawn' ? spawnProvider : undefined
      },
      resolveMaxDepth() {
        return maxDepth
      },
      capacityOf() {
        return { running: live.size, limit: 8 }
      },
      async startActivation(spec) {
        if (startError) throw startError
        if (maxDepth !== undefined && spec.maxDepth !== undefined && 1 > spec.maxDepth) {
          const error = new Error(`subagent depth 1 exceeds maxDepth ${spec.maxDepth}`)
          error.code = 'DEPTH_EXCEEDED'
          throw error
        }
        counter += 1
        const id = `child-${counter}`
        let settle
        const result = new Promise((resolve, reject) => {
          settle = { resolve, reject }
        })
        const worker = { id, name: spec.name, root, spec, status: 'running', coldResumes: 0 }
        const record = {
          kind: 'child',
          id,
          name: spec.name,
          hasChildren: false,
          parentId: root.id,
          depth: 1,
          path: spec.name,
          activationClosed: false,
          settle,
        }
        const activation = {
          childId: id,
          name: spec.name,
          messageId: `message-${counter}`,
          result,
          async dispose() {
            if (record.activationClosed) return
            record.activationClosed = true
            disposed.push(id)
            if (live.get(id) === worker) live.delete(id)
            settle.resolve({ stopReason: 'aborted', output: [] })
            await Promise.resolve()
          },
        }
        children.set(id, record)
        live.set(id, worker)
        agentsById.set(id, worker)
        starts.push(spec)
        return activation
      },
      async sendMessage(sender, targetId, content, options = {}) {
        const hold = deliveryHolds.get(targetId)
        if (hold) {
          try {
            await new Promise((resolve, reject) => {
              const signal = options.signal
              if (signal?.aborted) {
                reject(signal.reason ?? new Error('delivery aborted'))
                return
              }
              const onAbort = () => {
                signal.removeEventListener('abort', onAbort)
                reject(signal.reason ?? new Error('delivery aborted'))
              }
              signal?.addEventListener('abort', onAbort, { once: true })
              hold.promise.then(() => {
                signal?.removeEventListener('abort', onAbort)
                resolve()
              })
            })
          } finally {
            if (deliveryHolds.get(targetId) === hold) deliveryHolds.delete(targetId)
          }
        }
        if (options.signal?.aborted) throw options.signal.reason ?? new Error('delivery aborted')
        if (failures.has(targetId)) throw new Error(`target ${targetId} rejected input`)
        if (!agentsById.has(targetId)) throw new Error(`target ${targetId} unavailable`)
        sent.push({ from: sender.id, to: targetId, text: content[0].text })
        const target = agentsById.get(targetId)
        if (targetId !== root.id && target) {
          if (!live.has(targetId)) {
            target.coldResumes += 1
            live.set(targetId, target)
          }
          target.status = 'running'
        }
        return `delivery-${sent.length}`
      },
      async listDescendants(rootId) {
        return [...children.values()]
          .filter((child) => child.parentId === rootId)
          .map(({ settle: _settle, activationClosed: _closed, ...child }) => ({
            ...child,
            activity: live.has(child.id) ? 'running' : 'inactive',
          }))
      },
      interrupt(id, authority) {
        interrupted.push({ id, authority })
        const worker = live.get(id)
        if (worker) worker.status = 'idle'
      },
      async selectModel(id, selection, authority) {
        selected.push({ id, selection, authority })
        return selection
      },
    },
  }

  function signal() {
    return new AbortController().signal
  }

  return {
    ctx,
    registered,
    skills,
    starts,
    sent,
    disposed,
    interrupted,
    selected,
    children,
    live,
    agentsById,
    root,
    setStartError(error) { startError = error },
    setAllowedRoutes(routes) { allowedRoutes = routes },
    setDefaultRoute(route) { defaultRoute = route },
    setMaxDepth(value) { maxDepth = value },
    failDeliveryTo(id) { failures.add(id) },
    holdDeliveryTo(id) {
      let releaseHold
      const promise = new Promise((resolve) => { releaseHold = resolve })
      const hold = {
        promise,
        release() {
          deliveryHolds.delete(id)
          releaseHold()
        },
      }
      deliveryHolds.set(id, hold)
      return () => hold.release()
    },
    rootExec() { return { agent: root, signal: signal() } },
    workerExec(id) {
      const agent = live.get(id) ?? agentsById.get(id)
      if (!agent) throw new Error(`no fake worker ${id}`)
      return { agent, signal: signal() }
    },
    endTurn(id) {
      const worker = live.get(id)
      if (worker) worker.status = 'idle'
    },
    resume(id) {
      const worker = live.get(id)
      if (worker) worker.status = 'running'
    },
    unloadWorker(id) { live.delete(id) },
    finishNatural(id, stopReason = 'completed') {
      const record = children.get(id)
      if (!record) throw new Error(`no fake child ${id}`)
      record.activationClosed = true
      live.delete(id)
      record.settle?.resolve({ stopReason, output: [] })
    },
    disposeAll() {
      for (const dispose of disposers.reverse()) dispose()
      disposers.length = 0
    },
  }
}
