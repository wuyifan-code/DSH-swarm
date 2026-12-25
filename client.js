window.__ModuleLoader__.load({
  id: '@local/dsh-swarm',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NAMESPACE = 'dshSwarm'
    const TAB_ID = '@local/dsh-swarm/board'
    const TAB_KIND = 'swarm-board'
    const SNAPSHOT_PATH = '/dsh-swarm/api/snapshot'
    const POLL_MS = 1200
    const UNTITLED = 'Untitled swarm'

    const zh = {
      title: 'Swarm 看板',
      headerButton: 'Swarm',
      headerHint: '打开 Swarm 看板',
      guideDescription: '实时查看 worker 名册、状态和共享消息板',
      loading: '正在读取 Swarm 看板…',
      errorTitle: '无法读取看板状态',
      errorBody: '{message}',
      stale: '实时连接中断，正在显示上次读取的结果：{message}',
      retry: '重试',
      refresh: '立即刷新',
      refreshHint: '刷新 worker 状态和消息板',
      follow: '跟随最新',
      followHint: '有新消息时自动滚到底部；向上滚动会暂停跟随',
      live: '实时同步',
      offline: '连接中断',
      lastSync: '更新于 {time}',
      untitled: '未命名集群',
      capacity: '运行容量',
      capacityUnknown: '—',
      'count.working': '执行中',
      'count.waiting': '空闲',
      'count.stopped': '已停止',
      'count.killed': '已移除',
      'status.working': '执行中',
      'status.waiting': '空闲',
      'status.stopped': '已停止',
      'status.starting': '启动中',
      'status.killed': '已移除',
      'members.title': 'Worker 名册',
      'members.empty': '还没有 worker。让协调者用 swarm add 启动一个。',
      'members.modelInherited': '继承协调者路由',
      'members.brief': '查看完整 brief',
      'members.briefTruncated': 'brief 较长，此处显示前 {length} 字符',
      'filters.all': '全部',
      'filters.coordinator': '协调者',
      'filters.workers': 'Workers',
      'filters.system': '系统',
      'search.placeholder': '搜索消息或成员…',
      'search.clear': '清除搜索',
      'feed.title': '消息板',
      'feed.empty': '没有符合条件的消息。',
      'feed.hiddenOlder': '仅显示最近 {shown} 条；更早的 {older} 条未显示。',
      'post.coordinator': '协调者',
      'post.system': '系统',
      'post.kindBrief': '任务 brief',
      'post.truncated': '已截断，原文 {length} 字符',
      'empty.title': '这个会话还没有 Swarm',
      'empty.body': '对 DSH 说「用 swarm 技能，帮我并行处理…」启动集群后，worker、状态和共享消息会实时出现在这里。',
      'empty.hint1': '在对话里用 swarm 技能启动，或让协调者继续协作。',
      'empty.hint2': '也可以从右侧栏的「+」指南再次打开这个看板。',
      'board.aria': 'Swarm 实时看板',
      'feed.aria': '消息板',
    }

    const en = {
      title: 'Swarm board',
      headerButton: 'Swarm',
      headerHint: 'Open the Swarm board',
      guideDescription: 'Live worker roster, status, and shared message board',
      loading: 'Reading the Swarm board…',
      errorTitle: 'Could not read the board',
      errorBody: '{message}',
      stale: 'Live connection interrupted. Showing the last snapshot: {message}',
      retry: 'Retry',
      refresh: 'Refresh now',
      refreshHint: 'Refresh worker status and the board',
      follow: 'Follow latest',
      followHint: 'Auto-scroll to the newest post; scrolling up pauses following',
      live: 'Live',
      offline: 'Offline',
      lastSync: 'Updated {time}',
      untitled: 'Untitled swarm',
      capacity: 'Active capacity',
      capacityUnknown: '—',
      'count.working': 'Working',
      'count.waiting': 'Idle',
      'count.stopped': 'Stopped',
      'count.killed': 'Removed',
      'status.working': 'Working',
      'status.waiting': 'Idle',
      'status.stopped': 'Stopped',
      'status.starting': 'Starting',
      'status.killed': 'Removed',
      'members.title': 'Workers',
      'members.empty': 'No workers yet. Ask the coordinator to start one with swarm add.',
      'members.modelInherited': 'Inherits coordinator route',
      'members.brief': 'View full brief',
      'members.briefTruncated': 'Long brief; showing the first {length} characters',
      'filters.all': 'All',
      'filters.coordinator': 'Coordinator',
      'filters.workers': 'Workers',
      'filters.system': 'System',
      'search.placeholder': 'Search messages or members…',
      'search.clear': 'Clear search',
      'feed.title': 'Board',
      'feed.empty': 'No messages match these filters.',
      'feed.hiddenOlder': 'Showing the latest {shown}; {older} older message(s) are not shown.',
      'post.coordinator': 'Coordinator',
      'post.system': 'System',
      'post.kindBrief': 'Task brief',
      'post.truncated': 'Truncated; original is {length} characters',
      'empty.title': 'No swarm in this session yet',
      'empty.body': 'Ask DSH to use the swarm skill for parallel work. Workers, status, and shared messages will appear here live.',
      'empty.hint1': 'Start with the swarm skill in chat, or ask the coordinator to continue.',
      'empty.hint2': 'Reopen this board from the right sidebar + guide.',
      'board.aria': 'Live Swarm board',
      'feed.aria': 'Message board',
    }

    const STATUS_ORDER = ['working', 'waiting', 'stopped', 'killed']
    const FILTERS = ['all', 'coordinator', 'workers', 'system']
    const BEE_PIXELS = [
      '..ww..ww..',
      '.wwwwwwww.',
      '.wwwwwwww.',
      '..bbbbbb..',
      '.bbbbbbbb.',
      '.bbdbbdbb.',
      '..bbbbbb..',
      '...b..b...',
    ]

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

    function sceneNodes(members) {
      const shown = members.slice(-8)
      const count = shown.length
      return shown.map((member, index) => {
        const angle = count === 1 ? -Math.PI / 2 : -Math.PI / 2 + (index * Math.PI * 2) / count
        return {
          member,
          status: statusKey(member.status),
          x: 50 + Math.cos(angle) * 38,
          y: 50 + Math.sin(angle) * 30,
        }
      })
    }

    function SwarmGlyph({ size = 16, className }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        className, 'aria-hidden': true, focusable: false,
      },
      h('path', { d: 'M12 12V5.2M12 12L5.6 17M12 12l6.4 5', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', opacity: 0.65 }),
      h('circle', { cx: 12, cy: 12, r: 3.3, fill: 'currentColor' }),
      h('circle', { cx: 12, cy: 4.3, r: 2.25, fill: 'currentColor', opacity: 0.6 }),
      h('circle', { cx: 4.6, cy: 17.8, r: 2.25, fill: 'currentColor', opacity: 0.6 }),
      h('circle', { cx: 19.4, cy: 17.8, r: 2.25, fill: 'currentColor', opacity: 0.6 }))
    }

    function RefreshIcon({ spinning }) {
      return h('svg', {
        width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none',
        'aria-hidden': true, focusable: false,
        className: spinning ? 'dsh-swarm-spin' : undefined,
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

    const HEADER_CSS = `
.dsh-swarm-header-btn {
  display: inline-flex; align-items: center; gap: 5px; flex: none;
  height: 26px; padding: 0 8px; border: 1px solid transparent; border-radius: 7px;
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 12px; font-weight: 500; line-height: 1; white-space: nowrap;
  cursor: pointer; transition: background-color .14s ease, color .14s ease, border-color .14s ease;
}
.dsh-swarm-header-btn:hover {
  color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
}
.dsh-swarm-header-btn:active {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 13%, transparent);
}
.dsh-swarm-header-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dsh-swarm-header-btn svg { flex: none; }
@container (max-width: 540px) {
  .dsh-swarm-header-btn__label { display: none; }
  .dsh-swarm-header-btn { padding: 0 6px; }
}
@media (prefers-reduced-motion: reduce) { .dsh-swarm-header-btn { transition: none; } }
`

    const BOARD_CSS = `
@keyframes dsh-swarm-spin { to { transform: rotate(360deg); } }
@keyframes dsh-swarm-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: .42; transform: scale(.78); } }
@keyframes dsh-swarm-in { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
@keyframes dsh-swarm-hover { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
@keyframes dsh-swarm-flow { to { stroke-dashoffset: -12; } }
.dsh-swarm-board, .dsh-swarm-board * { box-sizing: border-box; }
.dsh-swarm-board {
  --dsh-swarm-working: var(--dsw-alias-brand-primary);
  --dsh-swarm-idle: var(--dsw-alias-state-success-primary);
  --dsh-swarm-stopped: var(--dsw-alias-state-idle-primary);
  --dsh-swarm-warn: var(--dsw-alias-state-warn-primary);
  --dsh-swarm-error: var(--dsw-alias-state-error-primary);
  height: 100%; min-height: 0; width: 100%; display: flex; flex-direction: column;
  overflow: hidden; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 13px; line-height: 1.5; -webkit-font-smoothing: antialiased;
}
.dsh-swarm-board button, .dsh-swarm-board input { font: inherit; }
.dsh-swarm-board button { -webkit-tap-highlight-color: transparent; }
.dsh-swarm-spin { animation: dsh-swarm-spin .85s linear infinite; }
.dsh-swarm-header {
  flex: none; padding: 13px 14px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1);
  background:
    radial-gradient(120% 150% at 0% 0%, color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent), transparent 58%),
    var(--dsw-alias-bg-layer-1);
}
.dsh-swarm-header__main { display: flex; align-items: center; gap: 10px; min-width: 0; }
.dsh-swarm-header__badge {
  flex: none; width: 34px; height: 34px; display: grid; place-items: center; border-radius: 10px;
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
}
.dsh-swarm-header__titles { flex: 1 1 auto; min-width: 0; }
.dsh-swarm-header__title {
  margin: 0; font-size: 14px; line-height: 1.3; font-weight: 650; letter-spacing: -.005em;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.dsh-swarm-header__sub { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 9px; margin-top: 3px; min-height: 16px; }
.dsh-swarm-live { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dsh-swarm-live__dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.dsh-swarm-live.is-live .dsh-swarm-live__dot { background: var(--dsw-alias-state-success-primary); animation: dsh-swarm-pulse 2.2s ease-in-out infinite; }
.dsh-swarm-live.is-offline { color: var(--dsw-alias-state-error-primary); }
.dsh-swarm-live.is-offline .dsh-swarm-live__dot { background: var(--dsw-alias-state-error-primary); }
.dsh-swarm-header__sync { font-size: 11px; color: var(--dsw-alias-label-secondary); opacity: .82; white-space: nowrap; }
.dsh-swarm-header__actions { flex: none; display: flex; align-items: center; gap: 4px; }
.dsh-swarm-iconbtn {
  width: 28px; height: 28px; display: inline-grid; place-items: center; padding: 0;
  border: 1px solid transparent; border-radius: 8px; background: transparent;
  color: var(--dsw-alias-label-secondary); cursor: pointer;
  transition: background-color .14s ease, color .14s ease, border-color .14s ease;
}
.dsh-swarm-iconbtn:hover:not(:disabled) {
  color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
}
.dsh-swarm-iconbtn.is-active {
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
}
.dsh-swarm-iconbtn:disabled { opacity: .38; cursor: default; }
.dsh-swarm-iconbtn:focus-visible, .dsh-swarm-filter:focus-visible, .dsh-swarm-button:focus-visible, .dsh-swarm-search__clear:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px;
}
.dsh-swarm-scroll {
  flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
  padding: 13px 14px 24px; display: flex; flex-direction: column; gap: 13px;
  scrollbar-width: thin; scrollbar-color: var(--dsw-alias-border-l2) transparent;
}
.dsh-swarm-scroll:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.dsh-swarm-banner {
  padding: 8px 10px; border-radius: 8px; font-size: 11.5px; line-height: 1.45;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 32%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary); overflow-wrap: anywhere;
}
.dsh-swarm-scene {
  position: relative; height: 112px; overflow: hidden; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background:
    radial-gradient(56% 95% at 50% 50%, color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent), transparent 72%),
    var(--dsw-alias-bg-layer-2);
}
.dsh-swarm-scene::before {
  content: ''; position: absolute; inset: 0; pointer-events: none; opacity: .34;
  background-image: radial-gradient(color-mix(in srgb, var(--dsw-alias-label-secondary) 30%, transparent) 1px, transparent 1px);
  background-size: 12px 12px;
}
.dsh-swarm-scene__links { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.dsh-swarm-link {
  stroke: var(--dsw-alias-state-idle-primary); stroke-width: 1.2; stroke-dasharray: 2 4; vector-effect: non-scaling-stroke; opacity: .42;
}
.dsh-swarm-link--working { stroke: var(--dsw-alias-state-warn-primary); opacity: .85; animation: dsh-swarm-flow 1.05s linear infinite; }
.dsh-swarm-link--waiting { stroke: var(--dsw-alias-state-success-primary); opacity: .5; }
.dsh-swarm-link--starting { stroke: var(--dsw-alias-state-warn-primary); opacity: .6; }
.dsh-swarm-link--killed { opacity: .12; }
.dsh-swarm-queen {
  position: absolute; left: 50%; top: 50%; width: 34px; height: 34px; display: grid; place-items: center;
  transform: translate(-50%, -50%); border-radius: 11px; color: var(--dsw-alias-bg-base);
  background: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 5px color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent), 0 0 24px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent);
}
.dsh-swarm-bee {
  position: absolute; display: flex; flex-direction: column; align-items: center; gap: 1px;
  transform: translate(-50%, -50%); color: var(--dsw-alias-state-idle-primary); pointer-events: none;
}
.dsh-swarm-bee__pixel { display: block; overflow: visible; transform-origin: 50% 50%; }
.dsh-swarm-bee .dsh-swarm-pixel--wing { fill: currentColor; opacity: .42; }
.dsh-swarm-bee .dsh-swarm-pixel--body { fill: currentColor; }
.dsh-swarm-bee .dsh-swarm-pixel--stripe { fill: var(--dsw-alias-bg-layer-2); opacity: .72; }
.dsh-swarm-bee__name {
  max-width: 84px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 9.5px; line-height: 1.25; font-weight: 600; opacity: .82; letter-spacing: .005em;
}
.dsh-swarm-bee--working { color: var(--dsw-alias-state-warn-primary); }
.dsh-swarm-bee--working .dsh-swarm-bee__pixel { animation: dsh-swarm-hover 1.3s ease-in-out infinite; }
.dsh-swarm-bee--waiting { color: var(--dsw-alias-state-success-primary); }
.dsh-swarm-bee--waiting .dsh-swarm-bee__pixel { animation: dsh-swarm-hover 3.2s ease-in-out infinite; }
.dsh-swarm-bee--starting { color: var(--dsw-alias-state-warn-primary); }
.dsh-swarm-bee--starting .dsh-swarm-bee__pixel { animation: dsh-swarm-pulse 1.1s ease-in-out infinite; }
.dsh-swarm-bee--killed { color: var(--dsw-alias-state-error-primary); }
.dsh-swarm-bee--killed .dsh-swarm-bee__pixel { opacity: .32; }
.dsh-swarm-bee--killed .dsh-swarm-bee__name { opacity: .4; }
.dsh-swarm-overview {
  display: flex; flex-direction: column; gap: 11px; padding: 11px 12px 12px;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px;
}
.dsh-swarm-eyebrow {
  font-size: 10.5px; font-weight: 650; letter-spacing: .06em; text-transform: uppercase;
  color: var(--dsw-alias-label-secondary);
}
.dsh-swarm-capacity__head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
.dsh-swarm-capacity__value { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.dsh-swarm-meter { height: 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.dsh-swarm-meter__fill {
  display: block; height: 100%; min-width: 2px; border-radius: inherit;
  background: linear-gradient(90deg, var(--dsw-alias-brand-primary), color-mix(in srgb, var(--dsw-alias-brand-primary) 62%, var(--dsw-alias-state-success-primary)));
  transition: width .24s ease;
}
.dsh-swarm-counts { display: flex; flex-wrap: wrap; gap: 6px 12px; padding-top: 9px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dsh-swarm-count { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dsh-swarm-count__dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; flex: none; }
.dsh-swarm-count__num { color: var(--dsw-alias-label-primary); font-weight: 650; font-variant-numeric: tabular-nums; }
.dsh-swarm-count--working .dsh-swarm-count__dot { background: var(--dsh-swarm-working); }
.dsh-swarm-count--waiting .dsh-swarm-count__dot { background: var(--dsh-swarm-idle); }
.dsh-swarm-count--stopped .dsh-swarm-count__dot { background: var(--dsh-swarm-stopped); }
.dsh-swarm-count--killed .dsh-swarm-count__dot { background: var(--dsh-swarm-error); }
.dsh-swarm-section { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dsh-swarm-section__head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 1px; }
.dsh-swarm-section__title { margin: 0; font-size: 11.5px; font-weight: 650; letter-spacing: .035em; color: var(--dsw-alias-label-secondary); }
.dsh-swarm-section__count {
  min-width: 20px; padding: 0 6px; height: 18px; display: inline-grid; place-items: center;
  border-radius: 999px; font-size: 10.5px; font-weight: 650; color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-2); font-variant-numeric: tabular-nums;
}
.dsh-swarm-members { display: grid; grid-template-columns: repeat(auto-fit, minmax(178px, 1fr)); gap: 8px; }
.dsh-swarm-member {
  min-width: 0; padding: 9px 10px 9px 11px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); position: relative; overflow: hidden;
}
.dsh-swarm-member::before {
  content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--dsh-swarm-stopped); opacity: .9;
}
.dsh-swarm-member--working::before { background: var(--dsh-swarm-working); }
.dsh-swarm-member--waiting::before { background: var(--dsh-swarm-idle); }
.dsh-swarm-member--starting::before { background: var(--dsh-swarm-warn); }
.dsh-swarm-member--killed::before { background: var(--dsh-swarm-error); }
.dsh-swarm-member--killed { opacity: .68; }
.dsh-swarm-member__top { display: flex; align-items: flex-start; gap: 7px; min-width: 0; }
.dsh-swarm-member__avatar {
  flex: none; width: 23px; height: 23px; display: grid; place-items: center; border-radius: 7px;
  font-size: 11px; font-weight: 700; color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent);
}
.dsh-swarm-member--working .dsh-swarm-member__avatar {
  color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary);
}
.dsh-swarm-member__identity { flex: 1 1 auto; min-width: 0; }
.dsh-swarm-member__name { font-size: 12.5px; font-weight: 650; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-swarm-member__model { margin-top: 2px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-swarm-member__details { margin: 7px 0 0 30px; }
.dsh-swarm-member__details summary { cursor: pointer; font-size: 10.5px; color: var(--dsw-alias-label-secondary); user-select: none; width: fit-content; }
.dsh-swarm-member__details summary:hover { color: var(--dsw-alias-label-primary); }
.dsh-swarm-member__details summary:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: 3px; }
.dsh-swarm-member__brief {
  margin: 6px 0 0; padding: 7px 8px; max-height: 172px; overflow: auto;
  border-radius: 7px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 11px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere;
}
.dsh-swarm-member__truncated { margin-top: 4px; font-size: 10px; color: var(--dsw-alias-label-secondary); }
.dsh-swarm-pill {
  flex: none; display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: 999px;
  font-size: 10px; font-weight: 650; line-height: 1.35; white-space: nowrap;
  color: var(--dsw-alias-label-secondary);
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent);
}
.dsh-swarm-pill__dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.dsh-swarm-pill--working { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); }
.dsh-swarm-pill--working .dsh-swarm-pill__dot { animation: dsh-swarm-pulse 1.8s ease-in-out infinite; }
.dsh-swarm-pill--waiting { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); }
.dsh-swarm-pill--starting { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); }
.dsh-swarm-pill--killed { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, transparent); }
.dsh-swarm-inline-empty {
  padding: 12px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 10px;
  font-size: 11.5px; color: var(--dsw-alias-label-secondary); text-align: center; line-height: 1.55;
}
.dsh-swarm-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
.dsh-swarm-filters {
  display: inline-flex; align-items: center; flex: none; gap: 2px; padding: 2px; border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
}
.dsh-swarm-filter {
  height: 23px; padding: 0 7px; border: 1px solid transparent; border-radius: 6px;
  background: transparent; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600;
  cursor: pointer; white-space: nowrap; transition: background-color .12s ease, color .12s ease, border-color .12s ease;
}
.dsh-swarm-filter:hover { color: var(--dsw-alias-label-primary); }
.dsh-swarm-filter.is-active {
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  border-color: var(--dsw-alias-border-l1); font-weight: 650;
}
.dsh-swarm-search {
  flex: 1 1 120px; min-width: 110px; height: 29px; display: flex; align-items: center; gap: 5px;
  padding: 0 6px 0 8px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary);
}
.dsh-swarm-search:focus-within { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l2)); }
.dsh-swarm-search__input {
  flex: 1 1 auto; min-width: 0; width: 100%; height: 100%; padding: 0; border: 0; outline: 0;
  background: transparent; color: var(--dsw-alias-label-primary); font-size: 11.5px;
}
.dsh-swarm-search__input::placeholder { color: var(--dsw-alias-label-secondary); opacity: .8; }
.dsh-swarm-search__input::-webkit-search-cancel-button { display: none; }
.dsh-swarm-search__clear {
  flex: none; width: 20px; height: 20px; padding: 0; display: grid; place-items: center;
  border: 0; border-radius: 5px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
}
.dsh-swarm-search__clear:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.dsh-swarm-note { margin-top: -3px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.45; }
.dsh-swarm-feed { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.dsh-swarm-post {
  position: relative; min-width: 0; padding: 8px 10px 9px 12px; border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  animation: dsh-swarm-in .18s ease-out both;
}
.dsh-swarm-post::before { content: ''; position: absolute; left: 0; top: 8px; bottom: 8px; width: 3px; border-radius: 0 3px 3px 0; background: var(--dsh-swarm-idle); opacity: .8; }
.dsh-swarm-post--coordinator::before { background: var(--dsh-swarm-working); }
.dsh-swarm-post--worker::before { background: var(--dsh-swarm-idle); }
.dsh-swarm-post--system { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 58%, var(--dsw-alias-bg-layer-1)); border-style: dashed; }
.dsh-swarm-post--system::before { background: var(--dsh-swarm-warn); }
.dsh-swarm-post__meta { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 6px; margin-bottom: 4px; }
.dsh-swarm-post__author { font-size: 11px; font-weight: 650; letter-spacing: .005em; }
.dsh-swarm-post--coordinator .dsh-swarm-post__author { color: var(--dsw-alias-brand-primary); }
.dsh-swarm-post--worker .dsh-swarm-post__author { color: var(--dsw-alias-state-success-primary); }
.dsh-swarm-post--system .dsh-swarm-post__author { color: var(--dsw-alias-state-warn-primary); }
.dsh-swarm-post__kind {
  padding: 1px 5px; border-radius: 4px; font-size: 9px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase;
  color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2);
}
.dsh-swarm-post__time { font-size: 10px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.dsh-swarm-post__seq { margin-left: auto; font-size: 10px; color: var(--dsw-alias-label-secondary); opacity: .72; font-variant-numeric: tabular-nums; }
.dsh-swarm-post__text {
  margin: 0; font: inherit; font-size: 12px; line-height: 1.58; color: var(--dsw-alias-label-primary);
  white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word;
}
.dsh-swarm-mention { color: var(--dsw-alias-brand-primary); font-weight: 600; }
.dsh-swarm-post__truncated { display: inline-block; margin-top: 6px; padding: 2px 6px; border-radius: 5px; font-size: 10px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
.dsh-swarm-state { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 28px 18px; gap: 9px; }
.dsh-swarm-state__icon {
  width: 52px; height: 52px; display: grid; place-items: center; border-radius: 15px; margin-bottom: 2px;
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1));
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent);
}
.dsh-swarm-state__title { margin: 0; font-size: 14px; font-weight: 650; line-height: 1.4; }
.dsh-swarm-state__text { margin: 0; max-width: 360px; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }
.dsh-swarm-state__hints { max-width: 360px; margin-top: 5px; display: flex; flex-direction: column; gap: 6px; text-align: left; }
.dsh-swarm-state__hint {
  display: flex; align-items: flex-start; gap: 7px; font-size: 11px; line-height: 1.55; color: var(--dsw-alias-label-secondary);
  padding: 7px 9px; border-radius: 8px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1);
}
.dsh-swarm-state__hint b { flex: none; width: 16px; height: 16px; display: grid; place-items: center; border-radius: 50%; font-size: 9px; font-weight: 700; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.dsh-swarm-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 30px; padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 600; cursor: pointer;
  transition: background-color .14s ease, border-color .14s ease;
}
.dsh-swarm-button:hover { background: var(--dsw-alias-bg-layer-2); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l2)); }
.dsh-swarm-loading { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-swarm-loading__dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-brand-primary); animation: dsh-swarm-pulse 1.1s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .dsh-swarm-board *, .dsh-swarm-board *::before, .dsh-swarm-board *::after { animation: none !important; transition: none !important; }
}
`

    function PixelBee({ delay }) {
      const pixels = []
      for (let y = 0; y < BEE_PIXELS.length; y++) {
        const row = BEE_PIXELS[y]
        for (let x = 0; x < row.length; x++) {
          const cell = row[x]
          if (cell === '.') continue
          const kind = cell === 'w' ? 'wing' : cell === 'd' ? 'stripe' : 'body'
          pixels.push(h('rect', {
            key: `${x}:${y}`, x, y, width: 1.04, height: 1.04, rx: 0.12,
            className: `dsh-swarm-pixel dsh-swarm-pixel--${kind}`,
          }))
        }
      }
      return h('svg', {
        className: 'dsh-swarm-bee__pixel', width: 22, height: 18, viewBox: '0 0 10 8',
        'aria-hidden': true, focusable: false, style: { animationDelay: delay },
      }, ...pixels)
    }

    function SwarmScene({ members }) {
      const nodes = sceneNodes(members)
      return h('div', { className: 'dsh-swarm-scene', 'data-dsh-swarm': 'scene', 'aria-hidden': true },
        h('svg', { className: 'dsh-swarm-scene__links', viewBox: '0 0 100 100', preserveAspectRatio: 'none' },
          nodes.map((node) => h('line', {
            key: node.member.name, x1: 50, y1: 50, x2: node.x, y2: node.y,
            className: `dsh-swarm-link dsh-swarm-link--${node.status}`,
          }))),
        h('div', { className: 'dsh-swarm-queen' }, h(SwarmGlyph, { size: 18 })),
        nodes.map((node, index) => h('div', {
          key: node.member.name,
          className: `dsh-swarm-bee dsh-swarm-bee--${node.status}`,
          style: { left: `${node.x}%`, top: `${node.y}%` },
        },
        h(PixelBee, { delay: `-${(index * 0.37).toFixed(2)}s` }),
        h('span', { className: 'dsh-swarm-bee__name' }, `@${node.member.name}`))))
    }

    function SwarmHeaderButton({ openBoard, t }) {
      const onClick = useCallback(() => { openBoard() }, [openBoard])
      return h(React.Fragment, null,
        h('style', null, HEADER_CSS),
        h('button', {
          type: 'button',
          className: 'dsh-swarm-header-btn',
          'data-dsh-swarm': 'header-button',
          'aria-label': t('headerHint'),
          title: t('headerHint'),
          onClick,
        },
        h(SwarmGlyph, { size: 15 }),
        h('span', { className: 'dsh-swarm-header-btn__label' }, t('headerButton'))))
    }

    function StatusPill({ status, t }) {
      const key = statusKey(status)
      return h('span', { className: `dsh-swarm-pill dsh-swarm-pill--${key}` },
        h('span', { className: 'dsh-swarm-pill__dot', 'aria-hidden': true }),
        t(`status.${key}`))
    }

    function MemberCard({ member, t }) {
      const key = statusKey(member.status)
      const model = member.model
      const modelLabel = model && model.model ? model.model : t('members.modelInherited')
      const modelTitle = model && model.provider && model.model ? `${model.provider}/${model.model}` : modelLabel
      return h('article', { className: `dsh-swarm-member dsh-swarm-member--${key}` },
        h('div', { className: 'dsh-swarm-member__top' },
          h('span', { className: 'dsh-swarm-member__avatar', 'aria-hidden': true }, member.name.slice(0, 1).toUpperCase()),
          h('div', { className: 'dsh-swarm-member__identity' },
            h('div', { className: 'dsh-swarm-member__name', title: `@${member.name}` }, `@${member.name}`),
            h('div', { className: 'dsh-swarm-member__model', title: modelTitle }, modelLabel)),
          h(StatusPill, { status: key, t })),
        member.brief
          ? h('details', { className: 'dsh-swarm-member__details' },
            h('summary', null, t('members.brief')),
            h('pre', { className: 'dsh-swarm-member__brief' }, member.brief),
            member.brief_truncated
              ? h('div', { className: 'dsh-swarm-member__truncated' }, t('members.briefTruncated', { length: member.brief.length }))
              : null)
          : null)
    }

    function PostText({ text }) {
      return splitMentions(text).map((piece, index) => piece.mention
        ? h('span', { key: index, className: 'dsh-swarm-mention' }, piece.text)
        : piece.text)
    }

    function PostCard({ post, t }) {
      const role = postRole(post)
      const author = role === 'coordinator'
        ? t('post.coordinator')
        : role === 'system' ? t('post.system') : `@${post.from}`
      const kind = post.kind === 'brief' ? t('post.kindBrief') : post.kind
      return h('article', { className: `dsh-swarm-post dsh-swarm-post--${role}`, 'data-seq': post.seq },
        h('div', { className: 'dsh-swarm-post__meta' },
          h('span', { className: 'dsh-swarm-post__author' }, author),
          kind ? h('span', { className: 'dsh-swarm-post__kind' }, kind) : null,
          h('time', { className: 'dsh-swarm-post__time', dateTime: post.ts, title: new Date(post.ts).toLocaleString() }, formatClock(post.ts)),
          h('span', { className: 'dsh-swarm-post__seq' }, `#${post.seq}`)),
        h('div', { className: 'dsh-swarm-post__text' }, h(PostText, { text: post.text })),
        post.truncated
          ? h('span', { className: 'dsh-swarm-post__truncated' }, t('post.truncated', { length: post.length }))
          : null)
    }

    function EmptyState({ t }) {
      return h('div', { className: 'dsh-swarm-state' },
        h('div', { className: 'dsh-swarm-state__icon' }, h(SwarmGlyph, { size: 28 })),
        h('h3', { className: 'dsh-swarm-state__title' }, t('empty.title')),
        h('p', { className: 'dsh-swarm-state__text' }, t('empty.body')),
        h('div', { className: 'dsh-swarm-state__hints' },
          h('div', { className: 'dsh-swarm-state__hint' }, h('b', null, '1'), h('span', null, t('empty.hint1'))),
          h('div', { className: 'dsh-swarm-state__hint' }, h('b', null, '2'), h('span', null, t('empty.hint2')))))
    }

    function ErrorState({ t, message, onRetry }) {
      return h('div', { className: 'dsh-swarm-state', role: 'alert' },
        h('h3', { className: 'dsh-swarm-state__title' }, t('errorTitle')),
        h('p', { className: 'dsh-swarm-state__text' }, t('errorBody', { message })),
        h('button', { type: 'button', className: 'dsh-swarm-button', onClick: onRetry, 'data-dsh-swarm': 'retry' }, t('retry')))
    }

    function SwarmBoard({ sessionId, t }) {
      const [snapshot, setSnapshot] = useState(null)
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState(null)
      const [refreshing, setRefreshing] = useState(false)
      const [lastSync, setLastSync] = useState(null)
      const [filter, setFilter] = useState('all')
      const [query, setQuery] = useState('')
      const [follow, setFollow] = useState(true)
      const etagRef = useRef('')
      const manualRef = useRef(null)
      const scrollerRef = useRef(null)

      useEffect(() => {
        let alive = true
        let inFlight = false
        let timer = null
        let controller = null
        setSnapshot(null)
        setLoading(true)
        setError(null)
        setLastSync(null)
        setFilter('all')
        setQuery('')
        setFollow(true)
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

        manualRef.current = () => { void tick(true) }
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
          manualRef.current = null
        }
      }, [sessionId])

      const swarm = snapshot && snapshot.swarm ? snapshot.swarm : null
      const members = swarm ? swarm.members : []
      const posts = swarm ? swarm.posts : []
      const counts = useMemo(() => countStatuses(members), [members])
      const visiblePosts = useMemo(() => filterPosts(posts, filter, query), [posts, filter, query])
      const head = swarm ? swarm.head : -1

      useEffect(() => {
        if (!follow) return
        const el = scrollerRef.current
        if (el) el.scrollTop = el.scrollHeight
      }, [follow, head, filter, query, visiblePosts.length])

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

      const capacity = swarm ? swarm.capacity : null
      const percent = capacity && capacity.limit > 0
        ? Math.max(0, Math.min(100, Math.round((capacity.running / capacity.limit) * 100)))
        : 0
      const title = swarm
        ? (swarm.title === UNTITLED ? t('untitled') : swarm.title)
        : t('title')
      const liveClass = error ? 'is-offline' : snapshot ? 'is-live' : 'is-idle'
      const liveLabel = error ? t('offline') : snapshot ? t('live') : t('loading')

      let content
      if (loading && !snapshot) {
        content = h('div', { className: 'dsh-swarm-state' },
          h('div', { className: 'dsh-swarm-loading' },
            h('span', { className: 'dsh-swarm-loading__dot', 'aria-hidden': true }),
            t('loading')))
      } else if (error && !snapshot) {
        content = h(ErrorState, { t, message: error, onRetry: () => { if (manualRef.current) manualRef.current() } })
      } else if (!swarm) {
        content = h(EmptyState, { t })
      } else {
        content = h(React.Fragment, null,
          error
            ? h('div', { className: 'dsh-swarm-banner', role: 'status' }, t('stale', { message: error }))
            : null,
          h('section', { className: 'dsh-swarm-overview' },
            members.length > 0 ? h(SwarmScene, { members }) : null,
            h('div', { className: 'dsh-swarm-capacity' },
              h('div', { className: 'dsh-swarm-capacity__head' },
                h('span', { className: 'dsh-swarm-eyebrow' }, t('capacity')),
                h('span', { className: 'dsh-swarm-capacity__value' }, capacity ? `${capacity.running} / ${capacity.limit}` : t('capacityUnknown'))),
              capacity
                ? h('div', {
                  className: 'dsh-swarm-meter', role: 'progressbar', 'aria-label': t('capacity'),
                  'aria-valuemin': 0, 'aria-valuemax': capacity.limit, 'aria-valuenow': Math.min(capacity.running, capacity.limit),
                }, h('span', { className: 'dsh-swarm-meter__fill', style: { width: `${percent}%` } }))
                : null),
            h('div', { className: 'dsh-swarm-counts' }, STATUS_ORDER.map((key) => h('span', { key, className: `dsh-swarm-count dsh-swarm-count--${key}` },
              h('i', { className: 'dsh-swarm-count__dot', 'aria-hidden': true }),
              h('span', { className: 'dsh-swarm-count__num' }, String(counts[key] ?? 0)),
              h('span', { className: 'dsh-swarm-count__label' }, t(`count.${key}`)))))),
          h('section', { className: 'dsh-swarm-section' },
            h('div', { className: 'dsh-swarm-section__head' },
              h('h3', { className: 'dsh-swarm-section__title' }, t('members.title')),
              h('span', { className: 'dsh-swarm-section__count' }, String(members.length))),
            members.length === 0
              ? h('div', { className: 'dsh-swarm-inline-empty' }, t('members.empty'))
              : h('div', { className: 'dsh-swarm-members' }, members.map((member) => h(MemberCard, { key: member.name, member, t })))),
          h('section', { className: 'dsh-swarm-section dsh-swarm-section--feed' },
            h('div', { className: 'dsh-swarm-section__head' },
              h('h3', { className: 'dsh-swarm-section__title' }, t('feed.title')),
              h('span', { className: 'dsh-swarm-section__count' }, `${visiblePosts.length}/${posts.length}`)),
            h('div', { className: 'dsh-swarm-toolbar' },
              h('div', { className: 'dsh-swarm-filters', role: 'group' }, FILTERS.map((key) => h('button', {
                key, type: 'button',
                className: `dsh-swarm-filter${filter === key ? ' is-active' : ''}`,
                'aria-pressed': filter === key,
                onClick: () => setFilter(key),
              }, t(`filters.${key}`)))),
              h('div', { className: 'dsh-swarm-search' },
                h(SearchIcon),
                h('input', {
                  className: 'dsh-swarm-search__input', type: 'search', value: query,
                  placeholder: t('search.placeholder'), 'aria-label': t('search.placeholder'),
                  spellCheck: false, autoComplete: 'off',
                  onChange: (event) => setQuery(event.target.value),
                }),
                query
                  ? h('button', {
                    type: 'button', className: 'dsh-swarm-search__clear',
                    title: t('search.clear'), 'aria-label': t('search.clear'),
                    onClick: () => setQuery(''),
                  }, h(CloseIcon))
                  : null)),
            swarm.hidden_older_count > 0
              ? h('div', { className: 'dsh-swarm-note' }, t('feed.hiddenOlder', { shown: posts.length, older: swarm.hidden_older_count }))
              : null,
            visiblePosts.length === 0
              ? h('div', { className: 'dsh-swarm-inline-empty' }, t('feed.empty'))
              : h('div', { className: 'dsh-swarm-feed', role: 'feed', 'aria-label': t('feed.aria') },
                visiblePosts.map((post) => h(PostCard, { key: post.seq, post, t })))))
      }

      return h('div', { className: 'dsh-swarm-board', 'data-dsh-swarm': 'board', 'aria-label': t('board.aria') },
        h('style', null, BOARD_CSS),
        h('header', { className: 'dsh-swarm-header' },
          h('div', { className: 'dsh-swarm-header__main' },
            h('div', { className: 'dsh-swarm-header__badge' }, h(SwarmGlyph, { size: 21 })),
            h('div', { className: 'dsh-swarm-header__titles' },
              h('h2', { className: 'dsh-swarm-header__title', title }, title),
              h('div', { className: 'dsh-swarm-header__sub' },
                h('span', { className: `dsh-swarm-live ${liveClass}`, role: 'status' },
                  h('span', { className: 'dsh-swarm-live__dot', 'aria-hidden': true }), liveLabel),
                lastSync ? h('span', { className: 'dsh-swarm-header__sync' }, t('lastSync', { time: formatClock(lastSync) })) : null)),
            h('div', { className: 'dsh-swarm-header__actions' },
              h('button', {
                type: 'button', className: `dsh-swarm-iconbtn${follow ? ' is-active' : ''}`,
                title: t('followHint'), 'aria-label': t('followHint'), 'aria-pressed': follow,
                disabled: !swarm, onClick: followLatest, 'data-dsh-swarm': 'follow',
              }, h(ArrowDownIcon)),
              h('button', {
                type: 'button', className: 'dsh-swarm-iconbtn',
                title: t('refreshHint'), 'aria-label': t('refreshHint'),
                disabled: refreshing, onClick: () => { if (manualRef.current) manualRef.current() },
                'data-dsh-swarm': 'refresh',
              }, h(RefreshIcon, { spinning: refreshing }))))),
        h('div', {
          className: 'dsh-swarm-scroll', ref: scrollerRef, onScroll: handleScroll,
          tabIndex: 0, 'aria-label': t('board.aria'),
        }, content))
    }

    function apply(ctx) {
      const t = ctx.locale.bind(NAMESPACE)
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
          icon: SwarmGlyph,
        }],
      }), 'dsh-swarm: board tab type')
      ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
        name: 'sidebar.right.pane.tab',
        key: TAB_ID,
        locale: NAMESPACE,
      }, SwarmBoard)), 'dsh-swarm: board body')
      ctx.effect(() => ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
        name: 'conversation.session.header.actions',
        id: 'dsh-swarm-board',
        order: 20,
        locale: NAMESPACE,
        inject: (sessionId) => ({
          openBoard: () => { ctx.sidebarRight.openTabIn(sessionId, TAB_KIND) },
        }),
      }, SwarmHeaderButton)), 'dsh-swarm: header button')
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply,
      __test: { zh, en, STATUS_ORDER, FILTERS, formatClock, statusKey, countStatuses, postRole, filterPosts, splitMentions, sceneNodes, TAB_ID, TAB_KIND, SNAPSHOT_PATH },
    }
  },
})
