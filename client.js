window.__ModuleLoader__.load({
  id: 'dsh-plugin-swarm',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NAMESPACE = 'dshSwarm'
    const TAB_ID = 'dsh-plugin-swarm/board'
    const TAB_KIND = 'swarm-board'
    const SWARM_PANEL_SECTION_ID = 'dsh-swarm'
    const SWARM_PANEL_ORDER = 150
    const SNAPSHOT_PATH = '/dsh-swarm/api/snapshot'
    const POLL_MS = 1200
    const UNTITLED = 'Untitled swarm'
    const BEE_W = 24
    const BEE_H = 20

    const zh = {
      title: 'Swarm 蜂群看板',
      'panel.title': 'Swarm 蜂群',
      'panel.openBoard': '打开完整看板',
      'panel.openBoardHint': '打开完整蜂群看板，查看工蜂档案与日志',
      'panel.empty': '还没有蜂群。用 swarm 技能开始协作。',
      'panel.stale': '同步中断，正在显示上次蜂群画面',
      'panel.stageAria': '实时蜂群：点一只工蜂打开它的对话',
      headerButton: 'Swarm',
      headerHint: '打开 Swarm 蜂群看板',
      guideDescription: '以像素蜂群为核心的实时看板：工蜂状态、任务与蜂群日志',
      loading: '正在唤醒蜂群…',
      errorTitle: '蜂群暂时失联',
      errorBody: '{message}',
      stale: '同步中断，正在显示上一帧蜂群：{message}',
      retry: '重试',
      refresh: '立即刷新',
      refreshHint: '刷新蜂群状态和日志',
      follow: '跟随最新',
      followHint: '有新日志时自动滚到底部；向上滚动会暂停跟随',
      live: '实时同步',
      offline: '连接中断',
      lastSync: '更新于 {time}',
      untitled: '未命名蜂群',
      capacity: '在岗工蜂',
      capacityUnknown: '—',
      'count.working': '执行中',
      'count.waiting': '空闲',
      'count.stopped': '休息中',
      'count.starting': '苏醒中',
      'count.killed': '已移除',
      'status.working': '执行中',
      'status.waiting': '空闲',
      'status.stopped': '休息中',
      'status.starting': '苏醒中',
      'status.killed': '已移除',
      'stage.aria': '像素蜂群：点击工蜂查看档案',
      'inspector.hint': '点一只蜜蜂，打开它的实时对话与任务档案',
      'inspector.hintEmpty': '还没有工蜂。让协调者用 swarm add 唤醒第一批。',
      'inspector.close': '关闭工蜂档案',
      'inspector.openChat': '查看实时对话',
      'inspector.openChatHint': '在右侧栏打开 @{name} 的子智能体对话',
      'inspector.openChatUnavailable': '子会话尚未就绪',
      'inspector.openChatKilled': '已移除的工蜂仅保留档案，不再打开对话',
      'archive.toggle': '已移除 {count}',
      'archive.aria': '已移除的工蜂',
      'members.brief': '查看完整 brief',
      'members.briefTruncated': 'brief 较长，此处显示前 {length} 字符',
      'members.modelInherited': '沿用协调者模型路由',
      'members.empty': '还没有工蜂。用 swarm add 唤醒第一批。',
      'filters.all': '全部',
      'filters.coordinator': '协调者',
      'filters.workers': '工蜂',
      'filters.system': '系统',
      'search.placeholder': '搜索日志或工蜂…',
      'search.clear': '清除搜索',
      'feed.title': '蜂群日志',
      'feed.empty': '没有符合条件的日志。',
      'feed.hiddenOlder': '仅显示最近 {shown} 条；更早的 {older} 条未显示。',
      'post.coordinator': '协调者',
      'post.system': '系统',
      'post.kindBrief': '任务 brief',
      'post.truncated': '已截断，原文 {length} 字符',
      'empty.title': '这里还没有蜂群',
      'empty.body': '对 DSH 说「用 swarm 技能，帮我并行处理…」启动蜂群。工蜂会飞进这块画布，状态与日志实时同步。',
      'empty.hint1': '在对话里用 swarm 技能启动，或让协调者继续协作。',
      'empty.hint2': '也可以从右侧栏的「+」指南再次打开这个看板。',
      'board.aria': 'Swarm 实时蜂群看板',
      'feed.aria': '蜂群日志',
    }

    const en = {
      title: 'Swarm hive board',
      'panel.title': 'Swarm hive',
      'panel.openBoard': 'Open full board',
      'panel.openBoardHint': 'Open the complete hive with worker profiles and log',
      'panel.empty': 'No swarm yet. Start one with the swarm skill.',
      'panel.stale': 'Sync interrupted — showing the last hive frame',
      'panel.stageAria': 'Live swarm: select a worker bee to open its conversation',
      headerButton: 'Swarm',
      headerHint: 'Open the Swarm hive board',
      guideDescription: 'A pixel-swarm-first live board for worker state, assignments, and the hive log',
      loading: 'Waking the swarm…',
      errorTitle: 'The hive is out of reach',
      errorBody: '{message}',
      stale: 'Sync interrupted. Showing the last swarm frame: {message}',
      retry: 'Retry',
      refresh: 'Refresh now',
      refreshHint: 'Refresh swarm state and the hive log',
      follow: 'Follow latest',
      followHint: 'Auto-scroll to the newest log entry; scrolling up pauses following',
      live: 'Live',
      offline: 'Offline',
      lastSync: 'Updated {time}',
      untitled: 'Untitled swarm',
      capacity: 'On duty',
      capacityUnknown: '—',
      'count.working': 'Working',
      'count.waiting': 'Idle',
      'count.stopped': 'Resting',
      'count.starting': 'Waking',
      'count.killed': 'Removed',
      'status.working': 'Working',
      'status.waiting': 'Idle',
      'status.stopped': 'Resting',
      'status.starting': 'Waking',
      'status.killed': 'Removed',
      'stage.aria': 'Pixel swarm: select a bee to open its profile',
      'inspector.hint': 'Select a bee to open its live conversation and assignment profile',
      'inspector.hintEmpty': 'No workers yet. Ask the coordinator to wake the first ones with swarm add.',
      'inspector.close': 'Close worker profile',
      'inspector.openChat': 'Open live conversation',
      'inspector.openChatHint': "Open @{name}'s subagent conversation in the sidebar",
      'inspector.openChatUnavailable': 'Subagent conversation is not ready yet',
      'inspector.openChatKilled': 'Removed workers keep their profile here; their conversation is not reopened',
      'archive.toggle': 'Removed ({count})',
      'archive.aria': 'Removed workers',
      'members.brief': 'View full brief',
      'members.briefTruncated': 'Long brief; showing the first {length} characters',
      'members.modelInherited': 'Uses the coordinator model route',
      'members.empty': 'No workers yet. Wake the first ones with swarm add.',
      'filters.all': 'All',
      'filters.coordinator': 'Coordinator',
      'filters.workers': 'Workers',
      'filters.system': 'System',
      'search.placeholder': 'Search the log or workers…',
      'search.clear': 'Clear search',
      'feed.title': 'Hive log',
      'feed.empty': 'No log entries match these filters.',
      'feed.hiddenOlder': 'Showing the latest {shown}; {older} older entry(s) are not shown.',
      'post.coordinator': 'Coordinator',
      'post.system': 'System',
      'post.kindBrief': 'Task brief',
      'post.truncated': 'Truncated; original is {length} characters',
      'empty.title': 'No swarm here yet',
      'empty.body': 'Ask DSH to use the swarm skill for parallel work. Pixel bees will fly into this canvas while state and the log update live.',
      'empty.hint1': 'Start with the swarm skill in chat, or ask the coordinator to continue.',
      'empty.hint2': 'Reopen this board from the right sidebar + guide.',
      'board.aria': 'Live Swarm hive board',
      'feed.aria': 'Hive log',
    }

    const STATUS_ORDER = ['working', 'waiting', 'stopped', 'killed']
    const FILTERS = ['all', 'coordinator', 'workers', 'system']
    const WORKER_HUES = Array.from({ length: 24 }, (_, index) => index * 15)
    const QUEEN_HUE = 43
    const BEE_STATES = new Set(['working', 'waiting', 'starting', 'stopped', 'landed', 'killed'])
    const HONEYCOMB_BG = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='24' viewBox='0 0 28 24'%3E%3Cpath d='M7 1l6 3.5v7L7 15 1 11.5v-7zM21 9l6 3.5v7L21 23l-6-3.5v-7z' fill='none' stroke='%23c98a2b' stroke-opacity='.22' stroke-width='1'/%3E%3C/svg%3E\")"
    const rememberedSelection = new Map()

    function pad2(value) {
      return value < 10 ? `0${value}` : String(value)
    }

    function formatClock(value) {
      const date = value instanceof Date ? value : new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      const now = new Date()
      const sameDay = date.getFullYear() === now.getFullYear()
        && date.getMonth() === now.getMonth()
        && date.getDate() === now.getDate()
      const clock = `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
      return sameDay ? clock : `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${clock.slice(0, 5)}`
    }

    function statusKey(status) {
      return STATUS_ORDER.includes(status) || status === 'starting' ? status : 'stopped'
    }

    function countStatuses(members) {
      const counts = { working: 0, waiting: 0, stopped: 0, killed: 0, starting: 0 }
      for (const member of members) {
        const key = statusKey(member.status)
        counts[key] = (counts[key] ?? 0) + 1
      }
      return counts
    }

    function postRole(post) {
      if (post.from === 'coordinator') return 'coordinator'
      if (post.from === 'system') return 'system'
      return 'worker'
    }

    function filterPosts(posts, filter, query) {
      const needle = query.trim().toLowerCase()
      const wanted = filter === 'workers' ? 'worker' : filter
      return posts.filter((post) => {
        const role = postRole(post)
        if (wanted !== 'all' && wanted !== role) return false
        if (needle.length === 0) return true
        return post.text.toLowerCase().includes(needle)
          || String(post.from).toLowerCase().includes(needle)
          || `#${post.seq}`.includes(needle)
      })
    }

    function splitMentions(text) {
      const pieces = []
      const pattern = /(^|[^A-Za-z0-9_-])(@[a-z][a-z0-9-]{0,31}\b)/g
      let last = 0
      for (const match of text.matchAll(pattern)) {
        const start = match.index + match[1].length
        if (start > last) pieces.push({ text: text.slice(last, start), mention: false })
        pieces.push({ text: match[2], mention: true })
        last = start + match[2].length
      }
      if (last < text.length) pieces.push({ text: text.slice(last), mention: false })
      return pieces
    }

    /** Canonical built-in right-sidebar chat resource address for one local subagent conversation. */
    function subagentChatAddress({ parentSessionId, childSessionId, mode = 'continuable' }) {
      const safeMode = mode === 'one-shot' || mode === 'unknown' ? mode : 'continuable'
      return `dsh-resource://subagentchat/session/${encodeURIComponent(childSessionId)}?parent=${encodeURIComponent(parentSessionId)}&mode=${safeMode}`
    }

    function hashName(name) {
      let hash = 2166136261
      for (let index = 0; index < name.length; index++) {
        hash ^= name.charCodeAt(index)
        hash = Math.imul(hash, 16777619)
      }
      hash ^= hash >>> 16
      hash = Math.imul(hash, 0x7feb352d)
      hash ^= hash >>> 15
      hash = Math.imul(hash, 0x846ca68b)
      hash ^= hash >>> 16
      return hash >>> 0
    }

    function hueFor(name, queen = false) {
      if (queen) return QUEEN_HUE
      return WORKER_HUES[hashName(String(name)) % WORKER_HUES.length]
    }

    function hsl(hue, saturation, lightness) {
      const normalized = ((hue % 360) + 360) % 360
      return `hsl(${normalized}, ${saturation}%, ${lightness}%)`
    }

    function accentFor(hue) {
      return hsl(hue, 76, 52)
    }

    function paletteFor(hue) {
      return {
        spec: hsl(hue + 12, 100, 88),
        hi: hsl(hue + 5, 96, 70),
        mid: hsl(hue, 86, 56),
        sh: hsl(hue - 12, 72, 43),
        outline: hsl(hue - 15, 48, 17),
        stripeHi: hsl(hue - 18, 38, 34),
        stripe: hsl(hue - 24, 42, 23),
        stripeDark: hsl(hue - 28, 46, 15),
        wingEdge: 'rgb(132, 150, 184)',
        wingFill: 'rgb(247, 251, 255)',
        wingShade: 'rgb(221, 236, 252)',
        eye: hsl(hue - 20, 60, 12),
        eyeGlint: 'rgb(255, 255, 255)',
        cheek: 'rgb(255, 132, 146)',
        gold: 'rgb(255, 205, 72)',
        goldHi: 'rgb(255, 238, 158)',
        goldSh: 'rgb(204, 137, 37)',
        gem: 'rgb(232, 74, 92)',
        zzz: 'rgb(121, 130, 150)',
      }
    }

    /** Build an original pixel bee sprite: 24x20 pixels, shaded body, expressive face, two wing poses. */
    function buildBeeSprite(hue, state = 'working', frame = 0, queen = false) {
      const normalized = BEE_STATES.has(state) ? state : 'working'
      const P = paletteFor(hue)
      const grid = new Array(BEE_W * BEE_H).fill(null)
      const put = (x, y, fill, opacity = 1) => {
        if (x < 0 || y < 0 || x >= BEE_W || y >= BEE_H) return
        grid[y * BEE_W + x] = { fill, opacity }
      }
      const cx = 12.2
      const cy = 11.5
      const rx = 8.1
      const ry = 5.25
      const inside = (x, y) => {
        const nx = (x + 0.5 - cx) / rx
        const ny = (y + 0.5 - cy) / ry
        return nx * nx + ny * ny <= 1
      }
      const stripeAt = (x, y) => {
        const nx = (x + 0.5 - cx) / rx
        const ny = (y + 0.5 - cy) / ry
        const u = nx + 0.10 * ny * ny
        return (u > 0.02 && u < 0.25) || (u > 0.44 && u < 0.66) || (u > 0.82 && u < 0.97)
      }
      const rows = (spec) => {
        const points = []
        for (const [y, from, to] of spec) {
          for (let x = from; x <= to; x++) points.push([x, y])
        }
        return points
      }
      const parked = normalized === 'stopped' || normalized === 'killed'
      const landed = normalized === 'landed' || parked
      let back
      let front
      if (landed) {
        back = rows([[9, 10, 12], [10, 9, 12]])
        front = rows([[6, 12, 17], [7, 11, 19], [8, 11, 20], [9, 11, 19]])
      } else if (frame === 0) {
        back = rows([[2, 15, 16], [3, 14, 18], [4, 13, 18], [5, 13, 18], [6, 13, 17], [7, 13, 15]])
        front = rows([[1, 11, 13], [2, 10, 14], [3, 9, 14], [4, 8, 14], [5, 8, 13], [6, 8, 12]])
      } else {
        back = rows([[4, 15, 17], [5, 14, 19], [6, 14, 20], [7, 15, 19], [8, 15, 17]])
        front = rows([[3, 10, 12], [4, 9, 15], [5, 9, 16], [6, 10, 16], [7, 11, 15], [8, 12, 14]])
      }
      const drawWing = (points, glint) => {
        if (!points || points.length === 0) return
        const set = new Set(points.map(([x, y]) => `${x},${y}`))
        for (const [x, y] of points) {
          const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !set.has(`${x + dx},${y + dy}`))
          if (edge) put(x, y, P.wingEdge, 0.9)
          else if (x + y > 27) put(x, y, P.wingShade, 0.82)
          else put(x, y, P.wingFill, 0.86)
        }
        if (glint) {
          const top = Math.min(...points.map((point) => point[1]))
          const candidates = points.filter((point) => point[1] === top).map((point) => point[0]).sort((a, b) => a - b)
          if (candidates.length > 0) put(candidates[Math.floor(candidates.length / 2)], top, P.eyeGlint, 0.96)
        }
      }
      drawWing(back, false)

      const light = (() => {
        const raw = [-0.42, -0.64, 0.64]
        const length = Math.hypot(...raw)
        return raw.map((value) => value / length)
      })()
      for (let y = 0; y < BEE_H; y++) {
        for (let x = 0; x < BEE_W; x++) {
          if (!inside(x, y)) continue
          const nx = (x + 0.5 - cx) / rx
          const ny = (y + 0.5 - cy) / ry
          const rr = Math.min(1, nx * nx + ny * ny)
          const nz = Math.sqrt(Math.max(0, 1 - rr))
          const lum = nx * light[0] + ny * light[1] + nz * light[2]
          if (stripeAt(x, y)) {
            put(x, y, lum > 0.83 ? P.stripeHi : lum > 0.38 ? P.stripe : P.stripeDark)
          } else {
            put(x, y, lum > 0.982 ? P.spec : lum > 0.80 ? P.hi : lum > 0.30 ? P.mid : P.sh)
          }
        }
      }
      for (let y = 0; y < BEE_H; y++) {
        for (let x = 0; x < BEE_W; x++) {
          if (inside(x, y)) continue
          if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + dx, y + dy))) continue
          const nx = (x + 0.5 - cx) / rx
          const ny = (y + 0.5 - cy) / ry
          const norm = Math.hypot(nx, ny) || 1
          const directional = (nx / norm) * light[0] + (ny / norm) * light[1]
          put(x, y, directional > 0.48 ? P.sh : P.outline)
        }
      }
      put(21, 11, P.outline)
      put(22, 11, P.outline)
      if (parked) {
        put(6, 11, P.outline)
        put(7, 11, P.outline)
        put(8, 11, P.outline)
      } else {
        put(6, 10, P.eyeGlint)
        put(7, 10, P.eyeGlint)
        put(8, 10, P.eye)
        put(6, 11, P.eye)
        put(7, 11, P.eye)
        put(8, 11, P.eye)
        put(5, 12, P.cheek)
        put(6, 12, P.cheek)
        put(4, 12, P.cheek)
        put(5, 13, P.eye)
      }
      if (queen) {
        for (let x = 7; x <= 14; x++) {
          put(x, 7, P.goldSh)
          put(x, 6, P.gold)
        }
        for (const x of [7, 10, 13]) {
          put(x, 5, P.goldHi)
          put(x, 4, P.goldHi)
        }
        for (const x of [8, 9, 11, 12]) put(x, 4, P.gold)
        put(10, 6, P.gem)
        put(10, 5, P.gem)
        put(7, 6, P.goldHi)
        put(13, 6, P.goldHi)
      } else {
        for (const [x, y] of [[8, 8], [7, 7], [6, 6], [5, 6]]) put(x, y, P.outline)
        for (const [x, y] of [[10, 8], [11, 7], [12, 6], [13, 6]]) put(x, y, P.outline)
        put(5, 5, P.mid)
        put(13, 5, P.mid)
      }
      drawWing(front, true)
      if (normalized === 'stopped') {
        for (const [x, y] of [[1, 2], [2, 2], [3, 2], [2, 3], [1, 4], [2, 4], [3, 4]]) put(x, y, P.zzz, 0.66)
      }

      const grouped = new Map()
      for (let y = 0; y < BEE_H; y++) {
        let x = 0
        while (x < BEE_W) {
          const cell = grid[y * BEE_W + x]
          if (!cell) {
            x += 1
            continue
          }
          let length = 1
          while (x + length < BEE_W) {
            const next = grid[y * BEE_W + x + length]
            if (!next || next.fill !== cell.fill || next.opacity !== cell.opacity) break
            length += 1
          }
          const key = `${cell.fill}|${cell.opacity}`
          const entry = grouped.get(key) ?? { fill: cell.fill, opacity: cell.opacity, d: '' }
          entry.d += `M${x} ${y}h${length}v1h-${length}z`
          grouped.set(key, entry)
          x += length
        }
      }
      return { hue, state: normalized, frame, queen, accent: accentFor(hue), paths: [...grouped.values()] }
    }

    const spriteCache = new Map()
    function beeSprite(hue, state, frame, queen) {
      const key = `${hue}|${state}|${frame}|${queen ? 1 : 0}`
      let sprite = spriteCache.get(key)
      if (!sprite) {
        sprite = buildBeeSprite(hue, state, frame, queen)
        spriteCache.set(key, sprite)
      }
      return sprite
    }

    function stageMembers(members) {
      const visible = members.filter((member) => !member.killed_at && member.status !== 'killed')
      if (visible.length <= 8) return visible
      const rank = { working: 0, starting: 1, waiting: 2, stopped: 3 }
      return [...visible].sort((left, right) => {
        const order = (rank[statusKey(left.status)] ?? 3) - (rank[statusKey(right.status)] ?? 3)
        if (order !== 0) return order
        return String(right.created_at ?? '').localeCompare(String(left.created_at ?? ''))
      }).slice(0, 8)
    }

    function hiveSlots(members) {
      const shown = stageMembers(members)
      const count = shown.length
      return shown.map((member, index) => {
        const status = statusKey(member.status)
        const hue = hueFor(member.name)
        const angle = count === 1 ? -Math.PI / 2 : -Math.PI / 2 + (index * Math.PI * 2) / count
        return {
          member,
          status,
          hue,
          accent: accentFor(hue),
          x: 50 + Math.cos(angle) * 37,
          y: 50 + Math.sin(angle) * 30,
        }
      })
    }

    function queenStatus(counts) {
      if (counts.working > 0 || (counts.starting ?? 0) > 0) return 'working'
      if (counts.waiting > 0) return 'waiting'
      return 'stopped'
    }

    function RefreshIcon({ spinning }) {
      return h('svg', {
        width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none',
        'aria-hidden': true, focusable: false,
        className: spinning ? 'dsh-hive-spin' : undefined,
      },
      h('path', { d: 'M19 8.5V4.8l-2.2 2.2A8 8 0 1 0 19.6 14', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      h('path', { d: 'M19 4.8h-3.8', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }))
    }

    function ArrowDownIcon() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true, focusable: false },
        h('path', { d: 'M12 4.5v14m0 0 5.2-5.2M12 18.5l-5.2-5.2', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function SearchIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true, focusable: false },
        h('circle', { cx: 10.8, cy: 10.8, r: 6.3, stroke: 'currentColor', strokeWidth: 1.8 }),
        h('path', { d: 'm15.5 15.5 4.2 4.2', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }))
    }

    function CloseIcon() {
      return h('svg', { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true, focusable: false },
        h('path', { d: 'M6 6l12 12M18 6 6 18', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }))
    }

    function ChatIcon() {
      return h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true, focusable: false },
        h('path', { d: 'M4.5 6.5A3.5 3.5 0 0 1 8 3h8a3.5 3.5 0 0 1 3.5 3.5v5A3.5 3.5 0 0 1 16 15H9l-4.5 4v-4.3A3.5 3.5 0 0 1 4.5 13z', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round' }),
        h('circle', { cx: 8.5, cy: 9, r: 1, fill: 'currentColor' }),
        h('circle', { cx: 12, cy: 9, r: 1, fill: 'currentColor' }),
        h('circle', { cx: 15.5, cy: 9, r: 1, fill: 'currentColor' }))
    }

    const ENTRY_CSS = `
@keyframes dsh-hive-entry-flutter { 0%, 49.99% { transform: translateY(0); } 50%, 100% { transform: translateY(-1px); } }
.dsh-hive-entry {
  display: inline-flex; align-items: center; gap: 4px; flex: none; height: 28px; padding: 0 8px 0 5px;
  border: 1px solid transparent; border-radius: 999px; background: transparent;
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; font-weight: 600; line-height: 1; white-space: nowrap;
  cursor: pointer; transition: background-color .15s ease, color .15s ease, border-color .15s ease;
}
.dsh-hive-entry:hover {
  color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 20%, transparent);
}
.dsh-hive-entry:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dsh-hive-entry__bee { display: inline-grid; place-items: center; width: 26px; height: 24px; flex: none; }
@container (max-width: 540px) {
  .dsh-hive-entry__label { display: none; }
  .dsh-hive-entry { padding: 0 2px; }
}
@media (prefers-reduced-motion: reduce) { .dsh-hive-entry { transition: none; } }
`

    const BOARD_CSS = `
@keyframes dsh-hive-spin { to { transform: rotate(360deg); } }
@keyframes dsh-hive-flap-a { 0%, 49.99% { opacity: 1; } 50%, 100% { opacity: 0; } }
@keyframes dsh-hive-flap-b { 0%, 49.99% { opacity: 0; } 50%, 100% { opacity: 1; } }
@keyframes dsh-hive-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@keyframes dsh-hive-rest { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-1.5px); } }
@keyframes dsh-hive-flow { to { stroke-dashoffset: -16; } }
@keyframes dsh-hive-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@keyframes dsh-hive-breathe { 0%, 100% { opacity: 1; } 50% { opacity: .45; } }
.dsh-hive-board, .dsh-hive-board * { box-sizing: border-box; }
.dsh-hive-board {
  --dsh-hive-working: var(--dsw-alias-state-warn-primary);
  --dsh-hive-idle: var(--dsw-alias-state-success-primary);
  --dsh-hive-resting: var(--dsw-alias-state-idle-primary);
  --dsh-hive-error: var(--dsw-alias-state-error-primary);
  height: 100%; min-height: 0; width: 100%; display: flex; flex-direction: column; overflow: hidden;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 13px; line-height: 1.5; -webkit-font-smoothing: antialiased;
}
.dsh-hive-board button, .dsh-hive-board input { font: inherit; }
.dsh-hive-board button { -webkit-tap-highlight-color: transparent; }
.dsh-hive-spin { animation: dsh-hive-spin .85s linear infinite; }

/* pixel bee sprites */
.dsh-hive-pixelbee { display: inline-block; position: relative; flex: none; width: var(--bee-w, 48px); aspect-ratio: 24 / 20; line-height: 0; vertical-align: middle; }
.dsh-hive-bee-frame { display: block; width: 100%; height: 100%; overflow: visible; shape-rendering: crispEdges; }
.dsh-hive-bee-frame--b { position: absolute; left: 0; top: 0; opacity: 0; }
.dsh-hive-pixelbee--working .dsh-hive-bee-frame--a,
.dsh-hive-pixelbee--starting .dsh-hive-bee-frame--a { animation: dsh-hive-flap-a .22s steps(1, end) infinite; animation-delay: var(--bee-delay, 0s); }
.dsh-hive-pixelbee--working .dsh-hive-bee-frame--b,
.dsh-hive-pixelbee--starting .dsh-hive-bee-frame--b { animation: dsh-hive-flap-b .22s steps(1, end) infinite; animation-delay: var(--bee-delay, 0s); }
.dsh-hive-pixelbee--waiting .dsh-hive-bee-frame--a { animation: dsh-hive-flap-a .9s steps(1, end) infinite; animation-delay: var(--bee-delay, 0s); }
.dsh-hive-pixelbee--waiting .dsh-hive-bee-frame--b { animation: dsh-hive-flap-b .9s steps(1, end) infinite; animation-delay: var(--bee-delay, 0s); }
.dsh-hive-pixelbee--starting { animation: dsh-hive-breathe 1.1s ease-in-out infinite; }
.dsh-hive-pixelbee--stopped { filter: saturate(.82); }
.dsh-hive-pixelbee--killed { filter: saturate(.2); opacity: .46; }

/* header */
.dsh-hive-header { flex: none; display: flex; align-items: center; gap: 10px; padding: 11px 15px 9px; }
.dsh-hive-heading { flex: 1 1 auto; min-width: 0; }
.dsh-hive-live { display: inline-flex; align-items: center; gap: 5px; font-weight: 700; letter-spacing: .025em; color: var(--dsw-alias-label-secondary); }
.dsh-hive-live__dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsh-hive-resting); }
.dsh-hive-live.is-live .dsh-hive-live__dot { background: var(--dsh-hive-idle); animation: dsh-hive-breathe 2s ease-in-out infinite; }
.dsh-hive-live.is-offline { color: var(--dsh-hive-error); }
.dsh-hive-live.is-offline .dsh-hive-live__dot { background: var(--dsh-hive-error); }
.dsh-hive-title { margin: 0; font-size: 16px; line-height: 1.32; font-weight: 720; letter-spacing: -.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsh-hive-header__actions { flex: none; display: flex; align-items: center; gap: 4px; }
.dsh-hive-iconbtn {
  width: 29px; height: 29px; display: inline-grid; place-items: center; padding: 0; border-radius: 50%;
  border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
  transition: background-color .14s ease, color .14s ease, border-color .14s ease;
}
.dsh-hive-iconbtn:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
.dsh-hive-iconbtn.is-active { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 22%, transparent); }
.dsh-hive-iconbtn:disabled { opacity: .36; cursor: default; }
.dsh-hive-iconbtn:focus-visible, .dsh-hive-bee:focus-visible, .dsh-hive-filter:focus-visible, .dsh-hive-button:focus-visible,
.dsh-hive-search__clear:focus-visible, .dsh-hive-archive-toggle:focus-visible, .dsh-hive-archive-bee:focus-visible, .dsh-hive-close:focus-visible, .dsh-hive-openchat:focus-visible,
.dsh-hive-messages:focus-visible, .dsh-hive-profile__brief summary:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px;
}

/* hive stage */
.dsh-hive-stage {
  flex: none; margin: 0 12px; border-radius: 18px; overflow: hidden; position: relative;
  border: 1px solid color-mix(in srgb, #d79a2e 28%, var(--dsw-alias-border-l1));
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 10px 28px color-mix(in srgb, #b8770a 10%, transparent), 0 1px 0 color-mix(in srgb, #fff7d6 50%, transparent) inset;
}
.dsh-hive-canvas {
  position: relative; height: clamp(240px, 34vh, 300px); overflow: hidden; isolation: isolate;
  background:
    radial-gradient(46% 68% at 50% 47%, rgba(255, 204, 86, .34), rgba(255, 204, 86, 0) 72%),
    radial-gradient(42% 56% at 8% 4%, rgba(255, 176, 70, .16), rgba(255, 176, 70, 0) 70%),
    radial-gradient(40% 50% at 96% 90%, rgba(255, 145, 90, .12), rgba(255, 145, 90, 0) 70%),
    linear-gradient(155deg, color-mix(in srgb, #ffe6a0 24%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 52%, color-mix(in srgb, #ffc95a 12%, var(--dsw-alias-bg-layer-2)));
}
.dsh-hive-canvas::before {
  content: ''; position: absolute; inset: 0; background-image: ${HONEYCOMB_BG}; background-size: 28px 24px; pointer-events: none; opacity: .78;
}
.dsh-hive-canvas::after {
  content: ''; position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(80% 90% at 50% 48%, transparent 52%, color-mix(in srgb, var(--dsw-alias-bg-base) 26%, transparent));
}
.dsh-hive-hud { position: absolute; z-index: 8; left: 11px; right: 11px; top: 10px; display: flex; align-items: center; gap: 7px; pointer-events: none; }
.dsh-hive-hud-chip {
  display: inline-flex; align-items: center; gap: 5px; min-height: 23px; padding: 2px 8px; border-radius: 999px;
  color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 650; line-height: 1.2; white-space: nowrap;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 72%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 55%, transparent);
}
.dsh-hive-hud-capacity { margin-left: auto; color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.dsh-hive-meter { display: inline-flex; align-items: center; gap: 4px; }
.dsh-hive-meter__cells { display: inline-flex; align-items: center; gap: 2px; }
.dsh-hive-cell { width: 9px; height: 10px; display: inline-block; background: color-mix(in srgb, var(--dsw-alias-label-secondary) 18%, transparent); clip-path: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%); }
.dsh-hive-cell.is-filled { background: linear-gradient(180deg, #ffd45c, #f2a51f); box-shadow: 0 0 8px rgba(255, 185, 40, .45); }
.dsh-hive-meter__num { font-size: 10.5px; font-weight: 700; margin-left: 1px; }
.dsh-hive-trails { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }
.dsh-hive-trail { fill: none; stroke-width: 1.35; stroke-linecap: round; stroke-dasharray: 1.5 5.5; vector-effect: non-scaling-stroke; opacity: .26; transition: opacity .3s ease; }
.dsh-hive-trail--working { opacity: .78; animation: dsh-hive-flow .95s linear infinite; animation-delay: var(--trail-delay, 0s); }
.dsh-hive-trail--starting { opacity: .68; animation: dsh-hive-flow .9s linear infinite; }
.dsh-hive-trail--waiting { opacity: .34; }
.dsh-hive-trail--stopped { opacity: .15; stroke-dasharray: 1 6; }
.dsh-hive-queen {
  position: absolute; z-index: 3; left: 50%; top: 50%; transform: translate(-50%, -50%);
  display: flex; flex-direction: column; align-items: center; gap: 1px; pointer-events: none;
}
.dsh-hive-queen__art { display: inline-flex; align-items: center; justify-content: center; filter: drop-shadow(0 5px 6px rgba(127, 76, 0, .18)); }
.dsh-hive-queen[data-status="working"] .dsh-hive-queen__art { animation: dsh-hive-bob 1.5s ease-in-out infinite; }
.dsh-hive-queen[data-status="waiting"] .dsh-hive-queen__art { animation: dsh-hive-rest 3.2s ease-in-out infinite; }
.dsh-hive-bee {
  position: absolute; z-index: 4; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 1px;
  padding: 0; border: 0; background: transparent; color: var(--dsw-alias-label-primary); cursor: pointer; appearance: none;
  transition: transform .16s ease;
}
.dsh-hive-bee:hover { transform: translate(-50%, -50%) scale(1.06); z-index: 5; }
.dsh-hive-bee[data-status="working"] .dsh-hive-bee__art { animation: dsh-hive-bob 1.25s ease-in-out infinite; animation-delay: var(--bob-delay, 0s); }
.dsh-hive-bee[data-status="starting"] .dsh-hive-bee__art { animation: dsh-hive-bob 1.05s ease-in-out infinite; animation-delay: var(--bob-delay, 0s); }
.dsh-hive-bee[data-status="waiting"] .dsh-hive-bee__art { animation: dsh-hive-rest 2.8s ease-in-out infinite; animation-delay: var(--bob-delay, 0s); }
.dsh-hive-bee__art {
  position: relative; display: inline-grid; place-items: center; width: 50px; height: 44px; border-radius: 16px;
  transition: background-color .16s ease, box-shadow .16s ease;
}
.dsh-hive-bee:hover .dsh-hive-bee__art { background: color-mix(in srgb, var(--bee-accent) 10%, transparent); }
.dsh-hive-bee.is-selected .dsh-hive-bee__art {
  background: color-mix(in srgb, var(--bee-accent) 13%, var(--dsw-alias-bg-layer-1));
  box-shadow: 0 0 0 1.5px var(--bee-accent), 0 0 0 5px color-mix(in srgb, var(--bee-accent) 17%, transparent);
}
.dsh-hive-bee[data-status="stopped"] .dsh-hive-bee__art { filter: drop-shadow(0 2px 2px rgba(127, 76, 0, .12)); }
.dsh-hive-bee__label, .dsh-hive-queen__label {
  display: inline-flex; align-items: center; gap: 4px; max-width: 96px; padding: 1px 7px 1.5px; border-radius: 999px;
  font-size: 10.5px; font-weight: 700; line-height: 1.3; letter-spacing: .005em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 80%, transparent);
  border: 1px solid color-mix(in srgb, var(--bee-accent, #d79a2e) 38%, var(--dsw-alias-border-l1));
  backdrop-filter: blur(5px);
}
.dsh-hive-bee__dot { flex: none; width: 5.5px; height: 5.5px; border-radius: 50%; background: var(--dsh-hive-resting); box-shadow: 0 0 0 2px color-mix(in srgb, currentColor 10%, transparent); }
.dsh-hive-bee[data-status="working"] .dsh-hive-bee__dot { background: var(--dsh-hive-working); }
.dsh-hive-bee[data-status="waiting"] .dsh-hive-bee__dot { background: var(--dsh-hive-idle); }
.dsh-hive-bee[data-status="starting"] .dsh-hive-bee__dot { background: var(--dsh-hive-working); animation: dsh-hive-breathe 1s ease-in-out infinite; }
.dsh-hive-queen__label { --bee-accent: #e7a623; padding-left: 8px; padding-right: 8px; color: color-mix(in srgb, #8f5a00 55%, var(--dsw-alias-label-primary)); }
.dsh-hive-queen__crown-dot { width: 5px; height: 5px; background: #e7a623; transform: rotate(45deg); border-radius: 1px; }

/* inspector */
.dsh-hive-inspector {
  position: relative; padding: 10px 13px 11px; background: var(--dsw-alias-bg-layer-1);
  border-top: 1px solid color-mix(in srgb, #d79a2e 16%, var(--dsw-alias-border-l1)); max-height: 208px; overflow-y: auto;
  scrollbar-width: thin;
}
.dsh-hive-summary { display: flex; flex-direction: column; gap: 7px; }
.dsh-hive-summary__row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 10px; }
.dsh-hive-hint { font-size: 11.25px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }
.dsh-hive-stats { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 6px; }
.dsh-hive-stat { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-label-secondary) 7%, transparent); font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dsh-hive-stat b { font-weight: 750; color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.dsh-hive-stat__dot { width: 5.5px; height: 5.5px; border-radius: 50%; background: var(--dsh-hive-resting); }
.dsh-hive-stat--working .dsh-hive-stat__dot { background: var(--dsh-hive-working); }
.dsh-hive-stat--waiting .dsh-hive-stat__dot { background: var(--dsh-hive-idle); }
.dsh-hive-stat--starting .dsh-hive-stat__dot { background: var(--dsh-hive-working); }
.dsh-hive-stat--killed .dsh-hive-stat__dot { background: var(--dsh-hive-error); }
.dsh-hive-archive-toggle {
  display: inline-flex; align-items: center; gap: 4px; height: 23px; padding: 0 8px; border-radius: 999px; cursor: pointer;
  border: 1px dashed var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600;
}
.dsh-hive-archive-toggle:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); }
.dsh-hive-archive-toggle svg { transition: transform .16s ease; }
.dsh-hive-archive-toggle[aria-expanded="true"] svg { transform: rotate(180deg); }
.dsh-hive-archive { display: flex; flex-wrap: wrap; gap: 5px; padding-top: 1px; }
.dsh-hive-archive-bee {
  display: inline-flex; align-items: center; gap: 3px; height: 30px; padding: 0 8px 0 3px; border-radius: 9px; cursor: pointer;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600;
}
.dsh-hive-archive-bee:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.dsh-hive-archive-bee.is-selected { border-color: var(--dsw-alias-state-warn-primary); color: var(--dsw-alias-label-primary); }
.dsh-hive-profile { display: flex; flex-direction: column; gap: 6px; }
.dsh-hive-profile__head { display: flex; align-items: center; gap: 8px; }
.dsh-hive-profile__avatar { flex: none; width: 40px; height: 38px; display: grid; place-items: center; border-radius: 12px; background: color-mix(in srgb, var(--bee-accent) 11%, transparent); }
.dsh-hive-profile__identity { flex: 1 1 auto; min-width: 0; }
.dsh-hive-profile__row { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; }
.dsh-hive-profile__name { font-size: 13px; font-weight: 750; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-hive-profile__model { margin-top: 1px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-hive-close {
  flex: none; width: 27px; height: 27px; display: grid; place-items: center; padding: 0; border-radius: 50%;
  border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
}
.dsh-hive-close:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
.dsh-hive-openchat {
  flex: none; display: inline-flex; align-items: center; gap: 4px; height: 27px; padding: 0 9px; border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 11%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary); font-size: 10.75px; font-weight: 700; white-space: nowrap; cursor: pointer;
  transition: background-color .14s ease, border-color .14s ease;
}
.dsh-hive-openchat:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 19%, var(--dsw-alias-bg-layer-1));
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 46%, var(--dsw-alias-border-l2));
}
.dsh-hive-openchat:disabled { opacity: .42; cursor: default; }
.dsh-hive-openchat svg { flex: none; color: var(--dsw-alias-state-warn-primary); }
.dsh-hive-status { display: inline-flex; align-items: center; gap: 4px; padding: 1.5px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; line-height: 1.35; white-space: nowrap; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 9%, transparent); }
.dsh-hive-status__dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.dsh-hive-status--working { color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 88%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 13%, transparent); }
.dsh-hive-status--working .dsh-hive-status__dot { animation: dsh-hive-breathe 1.5s ease-in-out infinite; }
.dsh-hive-status--waiting { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); }
.dsh-hive-status--starting { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 11%, transparent); }
.dsh-hive-status--killed { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }
.dsh-hive-profile__brief { margin-top: 1px; }
.dsh-hive-profile__brief summary { width: fit-content; cursor: pointer; user-select: none; font-size: 10.75px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dsh-hive-profile__brief summary:hover { color: var(--dsw-alias-label-primary); }
.dsh-hive-profile__brief pre {
  margin: 6px 0 0; padding: 8px 9px; max-height: 112px; overflow: auto; border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
  font: inherit; font-size: 11px; line-height: 1.55; color: var(--dsw-alias-label-secondary); white-space: pre-wrap; overflow-wrap: anywhere;
}
.dsh-hive-profile__truncated { margin-top: 4px; font-size: 10px; color: var(--dsw-alias-label-secondary); }

/* hive log */
.dsh-hive-feed { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; padding: 12px 12px 0; }
.dsh-hive-log-head { flex: none; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 0 2px 7px; }
.dsh-hive-log-title { margin: 0; display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 750; letter-spacing: .06em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }
.dsh-hive-log-title::before { content: ''; width: 7px; height: 8px; display: inline-block; background: linear-gradient(180deg, #ffd45c, #f2a51f); clip-path: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%); }
.dsh-hive-log-count { font-size: 10.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.dsh-hive-toolbar { flex: none; display: flex; align-items: center; flex-wrap: wrap; gap: 7px; padding-bottom: 8px; }
.dsh-hive-filters { display: inline-flex; align-items: center; gap: 2px; flex: none; padding: 2px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 72%, transparent); }
.dsh-hive-filter {
  height: 23px; padding: 0 9px; border: 1px solid transparent; border-radius: 999px; background: transparent;
  color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 650; cursor: pointer; white-space: nowrap;
  transition: background-color .12s ease, color .12s ease, border-color .12s ease;
}
.dsh-hive-filter:hover { color: var(--dsw-alias-label-primary); }
.dsh-hive-filter.is-active {
  color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 82%, var(--dsw-alias-label-primary));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 15%, var(--dsw-alias-bg-layer-1));
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 25%, var(--dsw-alias-border-l1)); font-weight: 750;
}
.dsh-hive-search {
  flex: 1 1 128px; min-width: 110px; height: 29px; display: flex; align-items: center; gap: 5px; padding: 0 6px 0 9px;
  border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary);
}
.dsh-hive-search:focus-within { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 46%, var(--dsw-alias-border-l2)); }
.dsh-hive-search__input { flex: 1 1 auto; min-width: 0; width: 100%; height: 100%; padding: 0; border: 0; outline: 0; background: transparent; color: var(--dsw-alias-label-primary); font-size: 11.5px; }
.dsh-hive-search__input::placeholder { color: var(--dsw-alias-label-secondary); opacity: .82; }
.dsh-hive-search__input::-webkit-search-cancel-button { display: none; }
.dsh-hive-search__clear { flex: none; width: 20px; height: 20px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dsh-hive-search__clear:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.dsh-hive-note { flex: none; margin: -2px 2px 6px; font-size: 10.5px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }
.dsh-hive-messages {
  flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 7px;
  padding: 1px 2px 18px; scrollbar-width: thin; scrollbar-color: var(--dsw-alias-border-l2) transparent;
}
.dsh-hive-messages:focus-visible { outline-offset: -2px; }
.dsh-hive-empty-line { flex: 1; display: grid; place-items: center; text-align: center; padding: 18px 20px 28px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.55; }
.dsh-hive-post {
  --author-accent: #d79a2e; position: relative; flex: none; display: flex; gap: 8px; padding: 8px 10px 9px 8px;
  border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1);
  background: linear-gradient(92deg, color-mix(in srgb, var(--author-accent) 8%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 48%);
  animation: dsh-hive-in .2s ease-out both;
}
.dsh-hive-post--coordinator { background: linear-gradient(92deg, color-mix(in srgb, #f2b53d 11%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 52%); }
.dsh-hive-post--system { border-style: dashed; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 55%, var(--dsw-alias-bg-layer-1)); }
.dsh-hive-post__avatar { flex: none; width: 38px; height: 38px; display: grid; place-items: center; position: relative; margin-top: 1px; }
.dsh-hive-post__avatar::before { content: ''; position: absolute; inset: 2px; border-radius: 50%; background: color-mix(in srgb, var(--author-accent) 14%, transparent); }
.dsh-hive-post__avatar .dsh-hive-pixelbee { position: relative; z-index: 1; }
.dsh-hive-post--system .dsh-hive-post__avatar::before { display: none; }
.dsh-hive-systemmark { width: 23px; height: 25px; display: grid; place-items: center; clip-path: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, var(--dsw-alias-bg-layer-2)); color: var(--dsw-alias-state-warn-primary); font-size: 13px; font-weight: 800; line-height: 1; }
.dsh-hive-post__body { flex: 1 1 auto; min-width: 0; }
.dsh-hive-post__meta { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 6px; margin-bottom: 3px; }
.dsh-hive-post__author { font-size: 11.5px; font-weight: 750; letter-spacing: .005em; color: color-mix(in srgb, var(--author-accent) 68%, var(--dsw-alias-label-primary)); }
.dsh-hive-post--system .dsh-hive-post__author { color: var(--dsw-alias-label-secondary); }
.dsh-hive-post__kind { padding: 1px 5px; border-radius: 4px; font-size: 9px; font-weight: 750; letter-spacing: .05em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 82%, transparent); }
.dsh-hive-post__time { font-size: 10px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.dsh-hive-post__seq { margin-left: auto; font-size: 10px; color: var(--dsw-alias-label-secondary); opacity: .7; font-variant-numeric: tabular-nums; }
.dsh-hive-post__text { margin: 0; font: inherit; font-size: 12px; line-height: 1.58; color: var(--dsw-alias-label-primary); white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; }
.dsh-hive-mention { color: var(--dsw-alias-label-primary); font-weight: 750; background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 15%, transparent); border-radius: 4px; padding: 0 2px; }
.dsh-hive-post__truncated { display: inline-block; margin-top: 6px; padding: 1px 6px; border-radius: 5px; font-size: 10px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }

/* full-panel states */
.dsh-hive-state { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 24px 24px 30px; gap: 8px; position: relative; overflow: auto; }
.dsh-hive-state__hive { width: 142px; height: 142px; display: grid; place-items: center; position: relative; margin-bottom: 2px; border-radius: 50%; background: radial-gradient(circle, rgba(255,204,86,.34), rgba(255,204,86,.08) 55%, transparent 72%); }
.dsh-hive-state__hive::before { content: ''; position: absolute; inset: 8px; background-image: ${HONEYCOMB_BG}; background-size: 28px 24px; opacity: .6; border-radius: 50%; }
.dsh-hive-state__hive .dsh-hive-pixelbee { position: relative; z-index: 1; filter: drop-shadow(0 6px 6px rgba(127, 76, 0, .18)); }
.dsh-hive-state__title { margin: 0; font-size: 15px; font-weight: 750; line-height: 1.4; }
.dsh-hive-state__text { margin: 0; max-width: 390px; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }
.dsh-hive-state__hints { max-width: 360px; margin-top: 6px; display: flex; flex-direction: column; gap: 6px; text-align: left; }
.dsh-hive-state__hint { display: flex; align-items: flex-start; gap: 7px; padding: 7px 9px; border-radius: 9px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); font-size: 11px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.dsh-hive-state__hint b { flex: none; width: 16px; height: 16px; display: grid; place-items: center; border-radius: 50%; font-size: 9px; font-weight: 800; color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 75%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 16%, transparent); }
.dsh-hive-button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 30px; padding: 0 13px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 650; cursor: pointer; }
.dsh-hive-button:hover { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, var(--dsw-alias-border-l2)); }
.dsh-hive-loading { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-hive-loading__dots { display: inline-flex; gap: 3px; }
.dsh-hive-loading__dots i { width: 5px; height: 5px; border-radius: 1px; background: var(--dsw-alias-state-warn-primary); transform: rotate(45deg); animation: dsh-hive-breathe 1s ease-in-out infinite; }
.dsh-hive-loading__dots i:nth-child(2) { animation-delay: .16s; }
.dsh-hive-loading__dots i:nth-child(3) { animation-delay: .32s; }
.dsh-hive-banner { flex: none; margin: 0 12px 8px; padding: 7px 10px; border-radius: 9px; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, var(--dsw-alias-bg-layer-1)); }

@container (max-width: 560px) {
  .dsh-hive-hud__time { display: none; }
  .dsh-hive-header { padding-left: 12px; padding-right: 12px; }
  .dsh-hive-stage { margin-left: 9px; margin-right: 9px; }
  .dsh-hive-feed { padding-left: 9px; padding-right: 9px; }
}
@container (max-width: 410px) {
  .dsh-hive-bee__label, .dsh-hive-queen__label { max-width: 74px; padding-left: 6px; padding-right: 6px; font-size: 10px; }
  .dsh-hive-title { font-size: 15px; }
  .dsh-hive-filter { padding-left: 8px; padding-right: 8px; }
}
@media (max-height: 720px) {
  .dsh-hive-canvas { height: 232px; }
}

/* compact Session panel section */
.dsh-hive-panel, .dsh-hive-panel * { box-sizing: border-box; }
.dsh-hive-panel {
  --dsh-hive-working: var(--dsw-alias-state-warn-primary);
  --dsh-hive-idle: var(--dsw-alias-state-success-primary);
  --dsh-hive-resting: var(--dsw-alias-state-idle-primary);
  --dsh-hive-error: var(--dsw-alias-state-error-primary);
  width: 100%; min-width: 0; display: flex; flex-direction: column; gap: 7px;
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; line-height: 1.4; -webkit-font-smoothing: antialiased;
}
.dsh-hive-panel button { font: inherit; -webkit-tap-highlight-color: transparent; }
.dsh-hive-panel__meta { display: flex; align-items: center; gap: 7px; min-width: 0; padding: 0 1px; }
.dsh-hive-panel__name { flex: 1 1 auto; min-width: 0; font-size: 11.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsh-hive-panel .dsh-hive-live { flex: none; gap: 4px; font-size: 10px; font-weight: 650; letter-spacing: .01em; }
.dsh-hive-panel .dsh-hive-live__dot { width: 5px; height: 5px; }
.dsh-hive-panel__canvas {
  height: 216px; border-radius: 14px;
  border: 1px solid color-mix(in srgb, #d79a2e 30%, var(--dsw-alias-border-l1));
  box-shadow: 0 7px 18px color-mix(in srgb, #b8770a 9%, transparent), 0 1px 0 color-mix(in srgb, #fff7d6 45%, transparent) inset;
}
.dsh-hive-panel .dsh-hive-hud { left: 8px; right: 8px; top: 8px; }
.dsh-hive-panel .dsh-hive-hud-chip { min-height: 20px; padding: 1px 6px; font-size: 9.5px; }
.dsh-hive-panel .dsh-hive-cell { width: 7px; height: 8px; }
.dsh-hive-panel .dsh-hive-meter__num { font-size: 9.5px; }
.dsh-hive-panel .dsh-hive-bee__art { width: 38px; height: 34px; border-radius: 12px; }
.dsh-hive-panel .dsh-hive-bee__label { max-width: 74px; gap: 2.5px; padding: 1px 4px 1.5px; font-size: 9.25px; }
.dsh-hive-panel .dsh-hive-bee__dot { width: 4.5px; height: 4.5px; }
.dsh-hive-panel .dsh-hive-bee:disabled { cursor: default; opacity: .72; }
.dsh-hive-panel .dsh-hive-bee:disabled:hover { transform: translate(-50%, -50%); }
.dsh-hive-panel .dsh-hive-queen__label { max-width: 68px; gap: 3px; padding: 1px 6px 1.5px; font-size: 10px; }
.dsh-hive-panel__footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 8px; }
.dsh-hive-panel .dsh-hive-stats { gap: 4px 5px; }
.dsh-hive-panel .dsh-hive-stat { height: 20px; padding: 0 6px; gap: 3px; font-size: 9.5px; }
.dsh-hive-panel .dsh-hive-stat b { font-weight: 700; }
.dsh-hive-panel__open, .dsh-hive-panel__retry {
  flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 26px; padding: 0 9px; border-radius: 999px;
  color: var(--dsw-alias-label-primary); font-size: 10px; font-weight: 700; line-height: 1; white-space: nowrap; cursor: pointer;
  transition: background-color .14s ease, border-color .14s ease;
}
.dsh-hive-panel__open {
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 9%, var(--dsw-alias-bg-layer-1));
}
.dsh-hive-panel__open:hover { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 17%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 44%, var(--dsw-alias-border-l2)); }
.dsh-hive-panel__retry { border: 1px solid var(--dsw-alias-border-l2); background: transparent; }
.dsh-hive-panel__retry:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.dsh-hive-panel__open:focus-visible, .dsh-hive-panel__retry:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dsh-hive-panel__stale {
  padding: 4px 7px; border-radius: 8px; font-size: 10px; line-height: 1.35; color: var(--dsw-alias-label-primary);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 11%, transparent);
}
.dsh-hive-panel__state {
  display: flex; align-items: center; flex-wrap: wrap; gap: 7px 8px; min-width: 0; padding: 8px 9px; border-radius: 12px;
  border: 1px solid color-mix(in srgb, #d79a2e 24%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 6%, var(--dsw-alias-bg-layer-1));
}
.dsh-hive-panel__state--error {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 25%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 6%, var(--dsw-alias-bg-layer-1));
}
.dsh-hive-panel__state-art { flex: none; display: inline-flex; align-items: center; justify-content: center; }
.dsh-hive-panel__state-copy { flex: 1 1 110px; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.dsh-hive-panel__state-copy b { font-size: 11.5px; font-weight: 700; overflow-wrap: anywhere; }
.dsh-hive-panel__state-copy span { font-size: 10.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.dsh-hive-panel__state-actions { flex: none; display: inline-flex; align-items: center; gap: 4px; margin-left: auto; }
@media (prefers-reduced-motion: reduce) {
  .dsh-hive-board *, .dsh-hive-board *::before, .dsh-hive-board *::after,
  .dsh-hive-panel *, .dsh-hive-panel *::before, .dsh-hive-panel *::after { animation: none !important; transition: none !important; }
}
`

    function PixelBee({ name, state = 'working', queen = false, size = 48, delay = '0s' }) {
      const normalized = BEE_STATES.has(state) ? state : 'working'
      const hue = hueFor(name, queen)
      const resting = normalized === 'landed' || normalized === 'stopped' || normalized === 'killed'
      const frames = resting ? [0] : [0, 1]
      return h('span', {
        className: `dsh-hive-pixelbee dsh-hive-pixelbee--${normalized}`,
        style: { '--bee-w': `${size}px`, '--bee-delay': delay },
        'aria-hidden': true,
      }, frames.map((frame) => {
        const sprite = beeSprite(hue, normalized, frame, queen)
        return h('svg', {
          key: frame,
          className: `dsh-hive-bee-frame dsh-hive-bee-frame--${frame === 0 ? 'a' : 'b'}`,
          viewBox: `0 0 ${BEE_W} ${BEE_H}`,
          width: size,
          height: Math.round(size * BEE_H / BEE_W),
          shapeRendering: 'crispEdges',
          focusable: false,
          'aria-hidden': true,
        }, sprite.paths.map((path, index) => h('path', { key: index, d: path.d, fill: path.fill, opacity: path.opacity })))
      }))
    }

    function StatusPill({ status, t }) {
      const key = statusKey(status)
      return h('span', { className: `dsh-hive-status dsh-hive-status--${key}` },
        h('span', { className: 'dsh-hive-status__dot', 'aria-hidden': true }),
        t(`status.${status === 'killed' ? 'killed' : key}`))
    }

    function HiveMeter({ capacity, t }) {
      if (!capacity) return null
      const limit = Math.max(0, capacity.limit)
      const running = Math.max(0, capacity.running)
      const cells = Math.min(limit, 12)
      const filled = Math.min(running, cells)
      return h('span', {
        className: 'dsh-hive-meter', role: 'progressbar', 'aria-label': t('capacity'),
        'aria-valuemin': 0, 'aria-valuemax': limit, 'aria-valuenow': Math.min(running, limit),
        title: `${t('capacity')} ${running} / ${limit}`,
      },
      h('span', { className: 'dsh-hive-meter__cells', 'aria-hidden': true },
        Array.from({ length: cells }, (_, index) => h('i', { key: index, className: `dsh-hive-cell${index < filled ? ' is-filled' : ''}` }))),
      h('span', { className: 'dsh-hive-meter__num' }, `${running} / ${limit}`))
    }

    function SwarmHeaderButton({ openBoard, t }) {
      const onClick = useCallback(() => { openBoard() }, [openBoard])
      return h(React.Fragment, null,
        h('style', null, ENTRY_CSS),
        h('button', {
          type: 'button',
          className: 'dsh-hive-entry',
          'data-dsh-swarm': 'header-button',
          'aria-label': t('headerHint'),
          title: t('headerHint'),
          onClick,
        },
        h('span', { className: 'dsh-hive-entry__bee' }, h(PixelBee, { name: 'entry', state: 'landed', size: 26 })),
        h('span', { className: 'dsh-hive-entry__label' }, t('headerButton'))))
    }

    function PostText({ text }) {
      return splitMentions(text).map((piece, index) => piece.mention
        ? h('span', { key: index, className: 'dsh-hive-mention' }, piece.text)
        : piece.text)
    }

    function PostCard({ post, t }) {
      const role = postRole(post)
      const author = role === 'coordinator'
        ? t('post.coordinator')
        : role === 'system' ? t('post.system') : `@${post.from}`
      const kind = post.kind === 'brief' ? t('post.kindBrief') : post.kind
      const hue = role === 'coordinator' ? QUEEN_HUE : hueFor(post.from)
      const accent = role === 'system' ? 'var(--dsw-alias-state-warn-primary)' : accentFor(hue)
      let avatar
      if (role === 'system') {
        avatar = h('span', { className: 'dsh-hive-systemmark', 'aria-hidden': true }, '!')
      } else {
        avatar = h(PixelBee, {
          name: role === 'coordinator' ? 'coordinator' : post.from,
          state: 'landed',
          queen: role === 'coordinator',
          size: 36,
        })
      }
      return h('article', {
        className: `dsh-hive-post dsh-hive-post--${role}`,
        style: { '--author-accent': accent },
        'data-seq': post.seq,
      },
      h('div', { className: 'dsh-hive-post__avatar' }, avatar),
      h('div', { className: 'dsh-hive-post__body' },
        h('div', { className: 'dsh-hive-post__meta' },
          h('span', { className: 'dsh-hive-post__author' }, author),
          kind ? h('span', { className: 'dsh-hive-post__kind' }, kind) : null,
          h('time', { className: 'dsh-hive-post__time', dateTime: post.ts, title: new Date(post.ts).toLocaleString() }, formatClock(post.ts)),
          h('span', { className: 'dsh-hive-post__seq' }, `#${post.seq}`)),
        h('div', { className: 'dsh-hive-post__text' }, h(PostText, { text: post.text })),
        post.truncated ? h('span', { className: 'dsh-hive-post__truncated' }, t('post.truncated', { length: post.length })) : null))
    }

    function panelViewState(snapshot, loading, error) {
      if (snapshot) return snapshot.swarm ? 'ready' : 'empty'
      if (loading) return 'loading'
      if (error) return 'error'
      return 'empty'
    }

    function useSwarmSnapshot(sessionId) {
      const [snapshot, setSnapshot] = useState(null)
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState(null)
      const [refreshing, setRefreshing] = useState(false)
      const [lastSync, setLastSync] = useState(null)
      const etagRef = useRef('')
      const refreshRef = useRef(null)

      useEffect(() => {
        let alive = true
        let inFlight = false
        let timer = null
        let controller = null
        setSnapshot(null)
        setLoading(true)
        setError(null)
        setRefreshing(false)
        setLastSync(null)
        etagRef.current = ''

        const tick = async (manual) => {
          if (!alive || inFlight) return
          inFlight = true
          if (manual) setRefreshing(true)
          controller = new AbortController()
          try {
            const headers = { Accept: 'application/json' }
            if (etagRef.current) headers['If-None-Match'] = etagRef.current
            const response = await fetch(`${SNAPSHOT_PATH}?sessionId=${encodeURIComponent(sessionId)}`, {
              method: 'GET', headers, credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
            })
            if (!alive) return
            if (response.status === 304) {
              setError(null)
              setLastSync(new Date().toISOString())
              return
            }
            if (!response.ok) {
              let message = `HTTP ${response.status}`
              try {
                const payload = await response.json()
                if (payload && typeof payload.message === 'string') message = payload.message
              } catch {}
              throw new Error(message)
            }
            const etag = response.headers.get('etag')
            if (etag) etagRef.current = etag
            const data = await response.json()
            if (!alive) return
            setSnapshot(data)
            setError(null)
            setLoading(false)
            setLastSync(new Date().toISOString())
          } catch (cause) {
            if (!alive || (cause && cause.name === 'AbortError')) return
            setError(cause instanceof Error ? cause.message : String(cause))
            setLoading(false)
          } finally {
            inFlight = false
            if (alive && manual) setRefreshing(false)
          }
        }

        refreshRef.current = () => { void tick(true) }
        void tick(false)
        timer = setInterval(() => {
          if (document.visibilityState !== 'hidden') void tick(false)
        }, POLL_MS)
        const onVisibility = () => {
          if (document.visibilityState === 'visible') void tick(false)
        }
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          alive = false
          if (timer !== null) clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisibility)
          if (controller) controller.abort()
          refreshRef.current = null
        }
      }, [sessionId])

      const refresh = useCallback(() => {
        if (refreshRef.current) refreshRef.current()
      }, [])
      return { snapshot, loading, error, refreshing, lastSync, refresh }
    }

    function SwarmPanelSection({ sessionId, t, presentation, dismissOverlay, openBoard, openConversation }) {
      const { snapshot, loading, error, refresh } = useSwarmSnapshot(sessionId)
      const swarm = snapshot && snapshot.swarm ? snapshot.swarm : null
      const members = swarm ? swarm.members : []
      const counts = useMemo(() => countStatuses(members), [members])
      const slots = useMemo(() => hiveSlots(members), [members])
      const view = panelViewState(snapshot, loading, error)
      const dismiss = useCallback(() => {
        if (typeof dismissOverlay === 'function') dismissOverlay()
      }, [dismissOverlay])

      const openFullBoard = useCallback(() => {
        if (typeof openBoard !== 'function') return
        let opened = false
        try {
          opened = openBoard() !== false
        } catch (cause) {
          if (typeof console !== 'undefined') console.warn('[dsh-swarm] could not open the full board', cause)
        }
        if (opened) dismiss()
      }, [dismiss, openBoard])

      const openBee = useCallback((member) => {
        if (!member || !member.id || !snapshot || !snapshot.root_id) return
        if (member.killed_at || member.status === 'killed' || member.status === 'starting') return
        if (typeof openConversation !== 'function') return
        rememberedSelection.set(sessionId, member.name)
        let opened = false
        try {
          opened = openConversation({
            parentSessionId: snapshot.root_id,
            childSessionId: member.id,
            mode: member.subagent_mode || 'continuable',
          }) === true
        } catch (cause) {
          if (typeof console !== 'undefined') console.warn('[dsh-swarm] could not open the worker conversation', cause)
        }
        if (opened) dismiss()
      }, [dismiss, openConversation, sessionId, snapshot])

      const className = `dsh-hive-panel${presentation ? ` dsh-hive-panel--${presentation}` : ''}`
      if (view !== 'ready') {
        const isError = view === 'error'
        const isLoading = view === 'loading'
        const artState = isLoading ? 'working' : isError ? 'stopped' : 'landed'
        const heading = isLoading ? t('loading') : isError ? t('errorTitle') : t('empty.title')
        const body = isError ? t('errorBody', { message: error }) : isLoading ? null : t('panel.empty')
        return h('div', { className, 'data-dsh-swarm': 'panel-section', 'data-state': view },
          h('style', null, BOARD_CSS),
          h('div', { className: `dsh-hive-panel__state${isError ? ' dsh-hive-panel__state--error' : ''}`, role: isError ? 'alert' : undefined },
            h('span', { className: 'dsh-hive-panel__state-art' }, h(PixelBee, { name: 'coordinator', state: artState, queen: true, size: 40 })),
            h('div', { className: 'dsh-hive-panel__state-copy' },
              h('b', null, heading),
              body ? h('span', null, body) : null),
            h('div', { className: 'dsh-hive-panel__state-actions' },
              isError ? h('button', {
                type: 'button', className: 'dsh-hive-panel__retry', 'data-dsh-swarm': 'panel-retry', onClick: refresh,
              }, t('retry')) : null,
              !isLoading ? h('button', {
                type: 'button', className: 'dsh-hive-panel__open', 'data-dsh-swarm': 'panel-open-board',
                title: t('panel.openBoardHint'), 'aria-label': t('panel.openBoardHint'), onClick: openFullBoard,
              }, t('panel.openBoard')) : null)))
      }

      const qStatus = queenStatus(counts)
      const title = swarm.title === UNTITLED ? t('untitled') : swarm.title
      const capacity = swarm.capacity
      const liveClass = error ? 'is-offline' : 'is-live'
      const liveLabel = error ? t('offline') : t('live')
      const statsKeys = ['working', ...(counts.starting > 0 ? ['starting'] : []), 'waiting', 'stopped', ...(counts.killed > 0 ? ['killed'] : [])]
      return h('div', { className, 'data-dsh-swarm': 'panel-section', 'data-state': 'ready' },
        h('style', null, BOARD_CSS),
        h('div', { className: 'dsh-hive-panel__meta' },
          h('span', { className: 'dsh-hive-panel__name', title }, title),
          h('span', { className: `dsh-hive-live ${liveClass}`, role: 'status' },
            h('span', { className: 'dsh-hive-live__dot', 'aria-hidden': true }), liveLabel)),
        error ? h('div', { className: 'dsh-hive-panel__stale', role: 'status', title: error }, t('panel.stale')) : null,
        h('div', { className: 'dsh-hive-canvas dsh-hive-panel__canvas', role: 'group', 'aria-label': t('panel.stageAria') },
          capacity ? h('div', { className: 'dsh-hive-hud' },
            h('span', { className: 'dsh-hive-hud-chip dsh-hive-hud-capacity' }, h(HiveMeter, { capacity, t }))) : null,
          h('svg', { className: 'dsh-hive-trails', viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': true, focusable: false },
            slots.map((slot, index) => h('path', {
              key: slot.member.name, d: `M 50 50 L ${slot.x.toFixed(2)} ${slot.y.toFixed(2)}`,
              className: `dsh-hive-trail dsh-hive-trail--${slot.status}`,
              style: { stroke: slot.accent, '--trail-delay': `-${(index * 0.23).toFixed(2)}s` },
            }))),
          h('div', {
            className: 'dsh-hive-queen', 'data-status': qStatus, role: 'img',
            'aria-label': `${t('post.coordinator')} · ${t('status.' + qStatus)}`,
          },
          h('span', { className: 'dsh-hive-queen__art' }, h(PixelBee, { name: 'coordinator', state: qStatus, queen: true, size: 56, delay: '-0.09s' })),
          h('span', { className: 'dsh-hive-queen__label' }, h('i', { className: 'dsh-hive-queen__crown-dot', 'aria-hidden': true }), t('post.coordinator'))),
          slots.map((slot, index) => {
            const statusLabel = t(`status.${slot.status}`)
            const canOpen = Boolean(slot.member.id) && slot.status !== 'starting' && slot.status !== 'killed' && !slot.member.killed_at
            const beeLabel = canOpen
              ? `@${slot.member.name} · ${statusLabel} · ${t('inspector.openChatHint', { name: slot.member.name })}`
              : `@${slot.member.name} · ${statusLabel} · ${t('inspector.openChatUnavailable')}`
            return h('button', {
              key: slot.member.name, type: 'button',
              className: 'dsh-hive-bee', 'data-status': slot.status, 'data-bee-name': slot.member.name,
              'aria-label': beeLabel, title: canOpen ? `@${slot.member.name} · ${statusLabel} · ${t('inspector.openChat')}` : beeLabel,
              disabled: !canOpen,
              style: {
                left: `${slot.x.toFixed(2)}%`, top: `${slot.y.toFixed(2)}%`,
                '--bee-accent': slot.accent,
                '--bee-delay': `-${(index * 0.07).toFixed(2)}s`,
                '--bob-delay': `-${(index * 0.29).toFixed(2)}s`,
              },
              onClick: () => openBee(slot.member),
            },
            h('span', { className: 'dsh-hive-bee__art' }, h(PixelBee, {
              name: slot.member.name, state: slot.status, size: 36, delay: `-${(index * 0.07).toFixed(2)}s`,
            })),
            h('span', { className: 'dsh-hive-bee__label' },
              h('i', { className: 'dsh-hive-bee__dot', 'aria-hidden': true }), `@${slot.member.name}`))
          })),
        h('div', { className: 'dsh-hive-panel__footer' },
          h('div', { className: 'dsh-hive-stats' }, statsKeys.map((key) => h('span', { key, className: `dsh-hive-stat dsh-hive-stat--${key}` },
            h('i', { className: 'dsh-hive-stat__dot', 'aria-hidden': true }),
            h('b', null, String(counts[key] ?? 0)),
            h('span', null, t(`count.${key}`))))),
          h('button', {
            type: 'button', className: 'dsh-hive-panel__open', 'data-dsh-swarm': 'panel-open-board',
            title: t('panel.openBoardHint'), 'aria-label': t('panel.openBoardHint'), onClick: openFullBoard,
          }, t('panel.openBoard'))))
    }

    function SwarmBoard({ sessionId, t, openConversation }) {
      const { snapshot, loading, error, refreshing, lastSync, refresh } = useSwarmSnapshot(sessionId)
      const [filter, setFilter] = useState('all')
      const [query, setQuery] = useState('')
      const [follow, setFollow] = useState(true)
      const [selectedName, setSelectedNameState] = useState(() => rememberedSelection.get(sessionId) ?? null)
      const [showArchive, setShowArchive] = useState(false)
      const scrollerRef = useRef(null)

      const setSelectedName = useCallback((name) => {
        if (name) rememberedSelection.set(sessionId, name)
        else rememberedSelection.delete(sessionId)
        setSelectedNameState(name)
      }, [sessionId])

      useEffect(() => {
        setFilter('all')
        setQuery('')
        setFollow(true)
        setSelectedNameState(rememberedSelection.get(sessionId) ?? null)
        setShowArchive(false)
      }, [sessionId])

      const swarm = snapshot && snapshot.swarm ? snapshot.swarm : null
      const members = swarm ? swarm.members : []
      const posts = swarm ? swarm.posts : []
      const counts = useMemo(() => countStatuses(members), [members])
      const slots = useMemo(() => hiveSlots(members), [members])
      const visiblePosts = useMemo(() => filterPosts(posts, filter, query), [posts, filter, query])
      const selected = selectedName ? members.find((member) => member.name === selectedName) ?? null : null
      const killed = members.filter((member) => member.status === 'killed' || member.killed_at)
      const head = swarm ? swarm.head : -1

      useEffect(() => {
        if (!follow) return
        const el = scrollerRef.current
        if (el) el.scrollTop = el.scrollHeight
      }, [follow, head, filter, query, visiblePosts.length, sessionId])

      const handleScroll = useCallback((event) => {
        const el = event.currentTarget
        const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 36
        setFollow((current) => current === nearBottom ? current : nearBottom)
      }, [])

      const followLatest = useCallback(() => {
        setFollow(true)
        const el = scrollerRef.current
        if (el) el.scrollTop = el.scrollHeight
      }, [])

      const openMemberChat = useCallback((member) => {
        if (!member) return
        setSelectedName(member.name)
        if (member.killed_at || member.status === 'killed') return
        if (!member.id || !snapshot || !snapshot.root_id || typeof openConversation !== 'function') return
        openConversation({
          parentSessionId: snapshot.root_id,
          childSessionId: member.id,
          mode: member.subagent_mode || 'continuable',
        })
      }, [openConversation, setSelectedName, snapshot])

      const title = swarm
        ? (swarm.title === UNTITLED ? t('untitled') : swarm.title)
        : t('title')
      const capacity = swarm ? swarm.capacity : null
      const liveClass = error ? 'is-offline' : snapshot ? 'is-live' : 'is-idle'
      const liveLabel = error ? t('offline') : snapshot ? t('live') : t('loading')

      let content
      if (loading && !snapshot) {
        content = h('div', { className: 'dsh-hive-state' },
          h('div', { className: 'dsh-hive-state__hive' }, h(PixelBee, { name: 'coordinator', state: 'working', queen: true, size: 84, delay: '-0.08s' })),
          h('div', { className: 'dsh-hive-loading' },
            h('span', { className: 'dsh-hive-loading__dots', 'aria-hidden': true }, h('i'), h('i'), h('i')),
            t('loading')))
      } else if (error && !snapshot) {
        content = h('div', { className: 'dsh-hive-state', role: 'alert' },
          h('div', { className: 'dsh-hive-state__hive' }, h(PixelBee, { name: 'coordinator', state: 'stopped', queen: true, size: 84 })),
          h('h3', { className: 'dsh-hive-state__title' }, t('errorTitle')),
          h('p', { className: 'dsh-hive-state__text' }, t('errorBody', { message: error })),
          h('button', { type: 'button', className: 'dsh-hive-button', onClick: refresh, 'data-dsh-swarm': 'retry' }, t('retry')))
      } else if (!swarm) {
        content = h('div', { className: 'dsh-hive-state' },
          h('div', { className: 'dsh-hive-state__hive' }, h(PixelBee, { name: 'coordinator', state: 'landed', queen: true, size: 96 })),
          h('h3', { className: 'dsh-hive-state__title' }, t('empty.title')),
          h('p', { className: 'dsh-hive-state__text' }, t('empty.body')),
          h('div', { className: 'dsh-hive-state__hints' },
            h('div', { className: 'dsh-hive-state__hint' }, h('b', null, '1'), h('span', null, t('empty.hint1'))),
            h('div', { className: 'dsh-hive-state__hint' }, h('b', null, '2'), h('span', null, t('empty.hint2')))))
      } else {
        const qStatus = queenStatus(counts)
        const statsKeys = ['working', ...(counts.starting > 0 ? ['starting'] : []), 'waiting', 'stopped', 'killed']
        const selectedAccent = selected ? accentFor(hueFor(selected.name)) : null
        const selectedStatus = selected ? (selected.killed_at ? 'killed' : statusKey(selected.status)) : null
        const model = selected && selected.model && selected.model.model ? selected.model.model : t('members.modelInherited')
        const modelTitle = selected && selected.model && selected.model.provider && selected.model.model
          ? `${selected.model.provider}/${selected.model.model}` : model

        content = h(React.Fragment, null,
          error ? h('div', { className: 'dsh-hive-banner', role: 'status' }, t('stale', { message: error })) : null,
          h('section', { className: 'dsh-hive-stage', 'data-dsh-swarm': 'scene' },
            h('div', { className: 'dsh-hive-canvas' },
              h('div', { className: 'dsh-hive-hud' },
                h('span', { className: `dsh-hive-hud-chip dsh-hive-live ${liveClass}`, role: 'status' },
                  h('span', { className: 'dsh-hive-live__dot', 'aria-hidden': true }), liveLabel),
                lastSync ? h('span', { className: 'dsh-hive-hud-chip dsh-hive-hud__time' }, t('lastSync', { time: formatClock(lastSync) })) : null,
                capacity ? h('span', { className: 'dsh-hive-hud-chip dsh-hive-hud-capacity' }, h(HiveMeter, { capacity, t })) : null),
              h('svg', { className: 'dsh-hive-trails', viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': true, focusable: false },
                slots.map((slot, index) => h('path', {
                  key: slot.member.name, d: `M 50 50 L ${slot.x.toFixed(2)} ${slot.y.toFixed(2)}`,
                  className: `dsh-hive-trail dsh-hive-trail--${slot.status}`,
                  style: { stroke: slot.accent, '--trail-delay': `-${(index * 0.23).toFixed(2)}s` },
                }))),
              h('div', {
                className: 'dsh-hive-queen', 'data-status': qStatus, role: 'img',
                'aria-label': `${t('post.coordinator')} · ${t('status.' + qStatus)}`,
              },
              h('span', { className: 'dsh-hive-queen__art' }, h(PixelBee, { name: 'coordinator', state: qStatus, queen: true, size: 72, delay: '-0.09s' })),
              h('span', { className: 'dsh-hive-queen__label' }, h('i', { className: 'dsh-hive-queen__crown-dot', 'aria-hidden': true }), t('post.coordinator'))),
              slots.map((slot, index) => {
                const isSelected = selectedName === slot.member.name
                const statusLabel = t(`status.${slot.status}`)
                return h('button', {
                  key: slot.member.name, type: 'button',
                  className: `dsh-hive-bee${isSelected ? ' is-selected' : ''}`,
                  'data-status': slot.status,
                  'data-bee-name': slot.member.name,
                  'aria-pressed': isSelected,
                  'aria-label': `@${slot.member.name} · ${statusLabel} · ${t('inspector.openChatHint', { name: slot.member.name })}`,
                  title: `@${slot.member.name} · ${statusLabel} · ${t('inspector.openChat')}`,
                  style: {
                    left: `${slot.x.toFixed(2)}%`, top: `${slot.y.toFixed(2)}%`,
                    '--bee-accent': slot.accent,
                    '--bee-delay': `-${(index * 0.07).toFixed(2)}s`,
                    '--bob-delay': `-${(index * 0.29).toFixed(2)}s`,
                  },
                  onClick: () => openMemberChat(slot.member),
                },
                h('span', { className: 'dsh-hive-bee__art' }, h(PixelBee, {
                  name: slot.member.name, state: slot.status, size: 48, delay: `-${(index * 0.07).toFixed(2)}s`,
                })),
                h('span', { className: 'dsh-hive-bee__label' },
                  h('i', { className: 'dsh-hive-bee__dot', 'aria-hidden': true }), `@${slot.member.name}`))
              }),
              slots.length === 0 ? h('div', { className: 'dsh-hive-empty-line', style: { position: 'absolute', left: 0, right: 0, bottom: 8, padding: '4px 18px', zIndex: 5 } }, t('inspector.hintEmpty')) : null),
            h('div', { className: 'dsh-hive-inspector' },
              selected
                ? h('div', { className: 'dsh-hive-profile', style: { '--bee-accent': selectedAccent } },
                  h('div', { className: 'dsh-hive-profile__head' },
                    h('span', { className: 'dsh-hive-profile__avatar' }, h(PixelBee, {
                      name: selected.name, state: selectedStatus === 'killed' ? 'killed' : selected.status, size: 36, delay: '-0.05s',
                    })),
                    h('div', { className: 'dsh-hive-profile__identity' },
                      h('div', { className: 'dsh-hive-profile__row' },
                        h('span', { className: 'dsh-hive-profile__name' }, `@${selected.name}`),
                        h(StatusPill, { status: selectedStatus, t })),
                      h('div', { className: 'dsh-hive-profile__model', title: modelTitle }, model)),
                    h('button', {
                      type: 'button', className: 'dsh-hive-openchat',
                      disabled: !selected.id || selectedStatus === 'killed',
                      title: selectedStatus === 'killed' ? t('inspector.openChatKilled') : selected.id ? t('inspector.openChatHint', { name: selected.name }) : t('inspector.openChatUnavailable'),
                      'aria-label': selectedStatus === 'killed' ? t('inspector.openChatKilled') : selected.id ? t('inspector.openChatHint', { name: selected.name }) : t('inspector.openChatUnavailable'),
                      'data-dsh-swarm': 'open-chat',
                      onClick: () => openMemberChat(selected),
                    }, h(ChatIcon), t('inspector.openChat')),
                    h('button', {
                      type: 'button', className: 'dsh-hive-close', title: t('inspector.close'), 'aria-label': t('inspector.close'),
                      onClick: () => setSelectedName(null),
                    }, h(CloseIcon))),
                  selected.brief
                    ? h('details', { className: 'dsh-hive-profile__brief' },
                      h('summary', null, t('members.brief')),
                      h('pre', null, selected.brief),
                      selected.brief_truncated
                        ? h('div', { className: 'dsh-hive-profile__truncated' }, t('members.briefTruncated', { length: selected.brief.length }))
                        : null)
                    : null)
                : h('div', { className: 'dsh-hive-summary' },
                  h('div', { className: 'dsh-hive-summary__row' },
                    h('span', { className: 'dsh-hive-hint' }, killed.length === members.length && members.length > 0 ? t('members.empty') : t('inspector.hint')),
                    h('div', { className: 'dsh-hive-stats' }, statsKeys.map((key) => h('span', { key, className: `dsh-hive-stat dsh-hive-stat--${key}` },
                      h('i', { className: 'dsh-hive-stat__dot', 'aria-hidden': true }),
                      h('b', null, String(counts[key] ?? 0)),
                      h('span', null, t(`count.${key}`))))),
                    killed.length > 0
                      ? h('button', {
                        type: 'button', className: 'dsh-hive-archive-toggle', 'aria-expanded': showArchive,
                        onClick: () => setShowArchive((current) => !current),
                      }, t('archive.toggle', { count: killed.length }), h(ArrowDownIcon))
                      : null),
                  showArchive && killed.length > 0
                    ? h('div', { className: 'dsh-hive-archive', role: 'group', 'aria-label': t('archive.aria') },
                      killed.map((member) => h('button', {
                        key: member.name, type: 'button',
                        className: `dsh-hive-archive-bee${selectedName === member.name ? ' is-selected' : ''}`,
                        'aria-pressed': selectedName === member.name,
                        title: t('inspector.openChatKilled'),
                        onClick: () => openMemberChat(member),
                      }, h(PixelBee, { name: member.name, state: 'killed', size: 24 }), `@${member.name}`)))
                    : null))),
          h('section', { className: 'dsh-hive-feed' },
            h('div', { className: 'dsh-hive-log-head' },
              h('h3', { className: 'dsh-hive-log-title' }, t('feed.title')),
              h('span', { className: 'dsh-hive-log-count' }, `${visiblePosts.length}/${posts.length}`)),
            h('div', { className: 'dsh-hive-toolbar' },
              h('div', { className: 'dsh-hive-filters', role: 'group' }, FILTERS.map((key) => h('button', {
                key, type: 'button', className: `dsh-hive-filter${filter === key ? ' is-active' : ''}`,
                'aria-pressed': filter === key, onClick: () => setFilter(key),
              }, t(`filters.${key}`)))),
              h('div', { className: 'dsh-hive-search' },
                h(SearchIcon),
                h('input', {
                  className: 'dsh-hive-search__input', type: 'search', value: query,
                  placeholder: t('search.placeholder'), 'aria-label': t('search.placeholder'), spellCheck: false, autoComplete: 'off',
                  onChange: (event) => setQuery(event.target.value),
                }),
                query ? h('button', {
                  type: 'button', className: 'dsh-hive-search__clear', title: t('search.clear'), 'aria-label': t('search.clear'),
                  onClick: () => setQuery(''),
                }, h(CloseIcon)) : null)),
            swarm.hidden_older_count > 0
              ? h('div', { className: 'dsh-hive-note' }, t('feed.hiddenOlder', { shown: posts.length, older: swarm.hidden_older_count }))
              : null,
            h('div', {
              className: 'dsh-hive-messages', ref: scrollerRef, onScroll: handleScroll,
              tabIndex: 0, role: 'feed', 'aria-label': t('feed.aria'),
            }, visiblePosts.length === 0
              ? h('div', { className: 'dsh-hive-empty-line' }, t('feed.empty'))
              : visiblePosts.map((post) => h(PostCard, { key: post.seq, post, t })))))
      }

      return h('div', { className: 'dsh-hive-board', 'data-dsh-swarm': 'board', 'aria-label': t('board.aria') },
        h('style', null, BOARD_CSS),
        h('header', { className: 'dsh-hive-header' },
          h('div', { className: 'dsh-hive-heading' },
            h('h2', { className: 'dsh-hive-title', title }, title)),
          h('div', { className: 'dsh-hive-header__actions' },
            h('button', {
              type: 'button', className: `dsh-hive-iconbtn${follow ? ' is-active' : ''}`,
              title: t('followHint'), 'aria-label': t('followHint'), 'aria-pressed': follow,
              disabled: !swarm, onClick: followLatest, 'data-dsh-swarm': 'follow',
            }, h(ArrowDownIcon)),
            h('button', {
              type: 'button', className: 'dsh-hive-iconbtn', title: t('refreshHint'), 'aria-label': t('refreshHint'),
              disabled: refreshing, onClick: refresh, 'data-dsh-swarm': 'refresh',
            }, h(RefreshIcon, { spinning: refreshing })))),
        content)
    }

    function apply(ctx) {
      const t = ctx.locale.bind(NAMESPACE)
      const openConversation = ({ parentSessionId, childSessionId, mode } = {}) => {
        if (typeof parentSessionId !== 'string' || parentSessionId.length === 0
          || typeof childSessionId !== 'string' || childSessionId.length === 0) return false
        try {
          ctx.sidebarRight.openResource(subagentChatAddress({ parentSessionId, childSessionId, mode }), {
            kind: 'subagentchat',
          })
          return true
        } catch (error) {
          if (typeof console !== 'undefined') console.warn('[dsh-swarm] could not open subagent conversation', error)
          return false
        }
      }
      const openBoard = (sessionId) => {
        if (typeof sessionId !== 'string' || sessionId.length === 0) return false
        try {
          ctx.sidebarRight.openTabIn(sessionId, TAB_KIND)
          return true
        } catch (error) {
          if (typeof console !== 'undefined') console.warn('[dsh-swarm] could not open the full board', error)
          return false
        }
      }
      ctx.effect(() => ctx.locale.register(NAMESPACE, { zh, en }), 'dsh-swarm: ui copy')
      ctx.effect(() => ctx.sidebarRightTabs.register({
        id: TAB_ID,
        kind: TAB_KIND,
        title: () => t('title'),
        guide: [{
          id: 'swarm-board',
          order: 35,
          title: () => t('title'),
          description: () => t('guideDescription'),
          icon: function HiveGuideIcon({ size = 18 }) {
            return h(PixelBee, { name: 'guide', state: 'landed', size: size === 18 ? 24 : size })
          },
        }],
      }), 'dsh-swarm: board tab type')
      ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
        name: 'sidebar.right.pane.tab',
        key: TAB_ID,
        locale: NAMESPACE,
        inject: () => ({ openConversation }),
      }, SwarmBoard)), 'dsh-swarm: board body')
      ctx.effect(() => ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
        name: 'conversation.session.header.actions',
        id: 'dsh-swarm-board',
        order: 20,
        locale: NAMESPACE,
        inject: (sessionId) => ({
          openBoard: () => openBoard(sessionId),
        }),
      }, SwarmHeaderButton)), 'dsh-swarm: header button')
      ctx.effect(() => ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
        name: 'conversation.session.panel.section',
        id: SWARM_PANEL_SECTION_ID,
        order: SWARM_PANEL_ORDER,
        label: () => t('panel.title'),
        locale: NAMESPACE,
        inject: (sessionId) => ({
          openBoard: () => openBoard(sessionId),
          openConversation,
        }),
      }, SwarmPanelSection)), 'dsh-swarm: session panel section')
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply,
      __test: {
        zh, en, STATUS_ORDER, FILTERS, WORKER_HUES, QUEEN_HUE, formatClock, statusKey, countStatuses, postRole, filterPosts,
        splitMentions, subagentChatAddress, hashName, hueFor, paletteFor, accentFor, buildBeeSprite, stageMembers, hiveSlots, queenStatus,
        panelViewState, TAB_ID, TAB_KIND, SWARM_PANEL_SECTION_ID, SWARM_PANEL_ORDER, SNAPSHOT_PATH,
      },
    }
  },
})
