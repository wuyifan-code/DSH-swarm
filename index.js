/**
 * DSH Swarm — an open-source DSH plugin bringing the Antigravity Swarm
 * coordination model (coordinator, independent workers, shared board) onto
 * DSH's native subagent runtime.
 */

import os from 'node:os'
import path from 'node:path'
import {
  SWARM_SKILL_CONTENT,
  SWARM_SKILL_DESCRIPTION,
  SWARM_SKILL_NAME,
  SWARM_SKILL_WHEN_TO_USE,
} from './src/prompts.js'
import { BoardStore } from './src/store.js'
import { buildSwarmTools } from './src/tools.js'
import { registerSwarmUiBridge } from './src/ui-bridge.js'

export const name = 'dsh-swarm'
export const inject = ['tools', 'subagents']

function positiveInteger(value, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  return Number.isSafeInteger(value) && value >= min && value <= max ? value : fallback
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ subagentProvider?: string, dataDir?: string, maxPosts?: number, defaultWaitTimeoutMs?: number }} [config]
 */
export function apply(ctx, config = {}) {
  const settings = config !== null && typeof config === 'object' ? config : {}
  const subagentProvider = typeof settings.subagentProvider === 'string' && settings.subagentProvider.trim()
    ? settings.subagentProvider.trim()
    : 'spawn'
  const dshHome = process.env.DSH_HOME && process.env.DSH_HOME.trim()
    ? process.env.DSH_HOME
    : path.join(os.homedir(), '.dsh')
  const dataDir = typeof settings.dataDir === 'string' && settings.dataDir.trim()
    ? path.resolve(settings.dataDir)
    : path.join(dshHome, 'storages', 'dsh-swarm')
  const store = new BoardStore({
    dataDir,
    maxPosts: positiveInteger(settings.maxPosts, 1000),
  })
  const runtime = {
    closed: false,
    activations: new Map(),
    roots: new Map(),
    locks: new Map(),
    waiters: new Map(),
    activeWaits: new Map(),
    lifetime: new AbortController(),
  }
  const toolConfig = {
    subagentProvider,
    defaultWaitTimeoutMs: positiveInteger(settings.defaultWaitTimeoutMs, 60_000, { min: 1000, max: 3_600_000 }),
  }

  const tools = buildSwarmTools(ctx, store, runtime, toolConfig)
  for (const definition of tools) {
    ctx.effect(() => ctx.tools.register(definition))
  }
  registerSwarmUiBridge(ctx, store)

  const skills = ctx.get?.('skills')
  if (skills?.register) {
    ctx.effect(() => skills.register({
      name: SWARM_SKILL_NAME,
      description: SWARM_SKILL_DESCRIPTION,
      whenToUse: SWARM_SKILL_WHEN_TO_USE,
      source: 'bundled',
      provider: 'dsh-plugin-swarm',
      content: SWARM_SKILL_CONTENT,
      invocation: { modelInvocable: true, userInvocable: true },
    }))
  } else {
    ctx.logger?.warn?.('dsh-swarm: skills service unavailable; the swarm skill was not registered')
  }

  ctx.effect(() => () => {
    runtime.closed = true
    runtime.lifetime.abort(new Error('dsh-swarm plugin unloaded'))
    const running = [...runtime.activations.values()]
    const roots = [...runtime.roots.entries()]
    runtime.activations.clear()
    runtime.roots.clear()
    runtime.waiters.clear()
    runtime.activeWaits.clear()
    // Cold-resumed children have no activation handle in this instance. Ask DSH
    // to interrupt every non-killed durable child so a plugin reload does not
    // leave workers running without their board tools.
    for (const [rootId, root] of roots) {
      try {
        const state = store.ensure(rootId)
        for (const member of state.members) {
          if (!member.id || member.killedAt) continue
          try {
            ctx.subagents.interrupt(member.id, { kind: 'ancestor', agent: root })
          } catch (error) {
            ctx.logger?.warn?.(`dsh-swarm: failed to interrupt ${member.name} during plugin teardown: ${error instanceof Error ? error.message : String(error)}`)
          }
        }
      } catch (error) {
        ctx.logger?.warn?.(`dsh-swarm: failed to read swarm state during plugin teardown: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    for (const activation of running) {
      Promise.resolve().then(() => activation.dispose()).catch((error) => {
        ctx.logger?.warn?.(`dsh-swarm: failed to dispose a worker during plugin teardown: ${error instanceof Error ? error.message : String(error)}`)
      })
    }
  })

  ctx.logger?.info?.(`dsh-swarm ready (provider=${subagentProvider}, dataDir=${dataDir})`)
}
