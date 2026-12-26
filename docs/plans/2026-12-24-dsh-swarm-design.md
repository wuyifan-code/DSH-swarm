# DSH Swarm 设计（v0.1 → v0.5）

日期：2026-12-24 至 2026-12-25
状态：v0.1 Host 能力已验证；v0.2 增加原生 UI 看板（第 10 节）；v0.3 根据用户反馈将 UI 重构为蜂群本体（第 11 节）；v0.4 点击蜜蜂查看真实子智能体对话（第 12 节）；v0.5 在右侧会话面板增加常驻紧凑蜂群分栏（第 13 节）
来源：Antigravity 内置技能 `native_swarm`（声明名 `swarm`）及其协调者协议

> 开源整理（2026-12-25）：公开包名与模块名统一为 `dsh-plugin-swarm`，右侧栏
> 槽位 key 为 `dsh-plugin-swarm/board`，仓库根为插件包根。本文按当前标识书写；
> 0.1.0–0.3.0 实机日志中的 `@local/dsh-swarm` 是历史标识，原始验收记录与说明见
> [VERIFICATION.md](../VERIFICATION.md)。

## 1. 目标与边界

把 Antigravity Swarm 的核心循环做成 DSH 原生插件：根协调者在一个会话里把任务分给多个独立会话的 worker，所有成员通过共享消息板发帖/收帖，协调者按名字唤醒、等待、验证并收敛。

首个可用版本优先保证**真实多会话、双向唤醒、持久化和可安装**，不做 UI 和外围角色。用户确认的原话：“我就是要把这个做成DSH插件”。

MVP 内：`swarm`（status/title/add/kill/models/model）、`post_message`、`read_board`、`swarm_wait`、运行时技能 `swarm`、持久化消息板、插件元信息与图标。

MVP 外：narrator、monitor、channels、worker 自建 helper、独立作者工作树、配额自动切换、可编辑 Overview、截图时间线。v0.2 已通过原生右侧栏标签页补充只读实时看板与像素蜂群，详见第 10 节。

## 2. 备选方案与选择

### A. 包装已有 Agent Teams 任务板（放弃）

`ctx.agentTeams` 管理的是任务及依赖，任务是持久视图，不是点名唤醒的对话消息；无法直接表达 `@name` 唤醒/双向聊天，也不能替代独立 worker 的会话生命周期。强套会让“板”和原生任务板语义混淆。

### B. 自建模型调用与内存中的子会话（放弃）

需要自己处理 LLM 流、工具执行、上下文持久化、取消、并发与权限，几乎重写一个 Agent 运行时，且违背“Session 日志是唯一真相”的 DSH 原则。

### C. 组合原生 `ctx.subagents` + 插件自有消息板 + 原生工具注册（采用）

- `ctx.subagents.startActivation` 创建并托管真实子 Agent；`sendMessage` 实现运行中 steer 和空闲/冷恢复唤醒；`ctx.agents.get(id).status`（`running`/`idle`）观察真实执行状态。`listDescendants().activity` 只表示会话是否驻留，不能表示是否正在执行，因此不用于状态判定。
- 共享板是协作层数据而非模型对话，用一个按根会话划分的 JSON 文件持久化即可；无需 Schema 迁移和 Session 事件注入风险。
- `ctx.tools.register` 注册普通 `ToolDefinition`；不引入任何运行时依赖或构建工具，降低本地链接安装的失效面。
- `ctx.skills.register` 注册 `swarm` 技能，使协调规则可发现并在会话技能目录出现。

## 3. 组件

| 文件 | 职责 |
|---|---|
| `index.js` | 插件入口 `apply(ctx, config)`；解析配置、创建 store/runtime、注册 4 个工具与技能、挂接卸载清理 |
| `src/tools.js` | 工具定义、参数校验、DSH 服务调用、发送/投递/等待逻辑、模型路由策略 |
| `src/ui-bridge.js` | v0.2：owner-only 只读快照、裁剪、ETag、`/dsh-swarm/api/snapshot` 路由注册 |
| `client.js` | v0.2：DSH Client 模块工厂；Locale、右侧栏标签类型/正文、标题按钮、像素蜂群与看板组件 |
| `src/store.js` | `BoardStore`：按根会话加载/创建/保存状态，分配 seq，裁剪历史，临时文件 + rename |
| `src/protocol.js` | 纯函数：名字/标题/brief 校验、mention 解析、板文本渲染 |
| `src/prompts.js` | 独立 worker 首条消息、协调者技能正文、工具 guidance |
| `locale/en.json`, `locale/zh.json` | 插件页标题与描述 |
| `icon.svg` | 原创小型 hub 图标 |

## 4. 工具契约

所有工具使用原生 `ToolDefinition` 形状：`name`、`description`、`parameters`（JSON Schema）、`output:{schema,render}`、`execute(args,exec)`；`swarm` 附 `guidance.order = TOOL_SUBAGENT` 的小段提示。

### swarm

- `status`：读名册与 `ctx.agents.get(id)` 实时实例；`killedAt` → `killed`，无 id → `starting`，有存活 Agent 按其 `agent.status` 映射 `running→working`、`idle→waiting`，无存活 Agent → `stopped`。正常结算后的空闲 worker 是 `stopped`，不是 `waiting`。容量来自 `capacityOf(caller)`，只作信息展示。
- `title`、`kill`、`model`、`model` 路由策略、`add` 的写操作要求 `rootOf(agent).id === agent.id`；`status`/`models` 允许其他成员只读。
- `add`（整个流程持有该根的进程内异步锁）：
  1. 校验名字、brief、可选路由。空白可选字符串按未提供；`provider`/`model` 必须成对，`reasoning_effort` 需要显式路由；显式路由必须在 `allowedRoutes()` 中（未配置白名单时只有父当前路由）。
  2. 未显式指定且 provider 无 `agentRouteDefaults` 时，读取 `subagentModelSelection.defaultRoute()` 作为 Host 默认子路由；否则由 DSH 继承父模型。
  3. 检查名字历史（含已杀）与容量；在新鲜落盘的名册写入 `id:null` 预留名。
  4. 取 `ctx.subagents.resolveMaxDepth()`，调 `startActivation({provider:"spawn", name, label, prompt:[text], parent:agent, signal:AbortSignal.any([exec.signal,lifetime.signal]), delivery:"parent", agentOptions?, maxDepth?})`。Host `maxDepth=0` 会由 DSH 拒绝，不能绕过。
  5. 成功保存 `childId`、激活句柄；失败移除预留记录；若启动返回时插件已卸载则 dispose 新激活并拒绝登记。
  6. 把 `@name <brief>` 作为 `[brief]` 帖写入板并通知等待者。
  7. 监听 `activation.result`，在根锁内用新鲜状态更新 `lastResult`；异常终止追加 `system` 通知。**自然结算后若映射仍指向本次句柄就删除它**，避免后续 `kill` 误以为仍持有新激活。
- `kill`：在根锁内标 `killedAt` 并落盘；**只要成员有持久 childId，总是调用 `ctx.subagents.interrupt(id, {kind:"ancestor", agent})`**，覆盖 DSH 冷恢复后插件没有句柄的新激活；若映射里还有本实例持有的激活句柄则取出并删除。追加系统帖后释放根锁，再在锁外 `await activation.dispose()`（避免与正等锁发帖的 worker 死锁）。名字永不复用，已杀发送者的 `post_message` 一律拒绝。
- `model`：在根锁内检查路由、成员存活，并用实时 Agent `status` 拒绝 `working`；`waiting`/`stopped` 可切。调 `ctx.subagents.selectModel(childId, selection, {kind:"ancestor", agent}, signal)`，再用新鲜状态更新模型。

### post_message

身份来自 `ctx.subagents.rootOf(exec.agent)` 与名册：

- 根 → `coordinator`；子成员 → 名册中的名字；未知成员退回 `namesOf().self`。
- 整个 execute 持有该根异步锁；入口用最新状态拒绝已杀 worker。先 `store.addPost` 同步落盘，再快照当前正在 `swarm_wait` 的成员 id，然后通知所有等待该根板的回调。
- mention 只接受小写名字；`@all` 展开为除发送者外所有未杀成员（worker 发送时包含根）；`@coordinator` 映射根会话 id；未知/已杀/启动中的名字进入 warnings。
- 对不在等待中的目标逐个 `await ctx.subagents.sendMessage(sender, targetId, [text], {signal})`。正在 wait 的目标跳过投递，避免重复；投递单个失败只记录 warning，不让整帖失败。`kill` 与投递共用根锁，因此不会在投递等待期间把已杀目标重新冷唤醒；正在执行的发送完成后 kill 仍会 interrupt 新激活。
- 投递文案：`[Swarm board #<seq>] <author>: <text>`。

### read_board

`since` 默认 0、`limit` 1–200 默认 50；过滤 `seq > since`，分页返回 `next_since`、`has_more`；不改变状态。渲染时使用消息的 `from` 字段。

### swarm_wait

- `since` 默认调用瞬间板头；已完成的新帖立即返回。
- 否则登记到 `runtime.waiters[rootId]`，并在 `runtime.activeWaits[rootId][agentId]` 计数；单次 Promise 同时监听工具 signal、插件 lifetime、新增帖回调、超时四者。
- 任一触发先清理定时器、监听器、等待集合和 active 计数，再结算。回调在结算前同步读最新状态，所以返回全部新帖。
- 超时返回 `timed_out: true`（若恰好已有新帖则 false 并带回）。插件卸载时以明确错误拒绝等待。

## 5. 状态与持久化

```json
{
  "format": 1,
  "rootId": "<根会话 id>",
  "title": "…",
  "createdAt": "ISO",
  "updatedAt": "ISO",
  "nextSeq": 13,
  "members": [
    {"name":"alpha","id":"<child session id>","brief":"…","model":null,
     "createdAt":"ISO","lastResult":{"stopReason":"completed"},"lastResultAt":"ISO","killedAt":"ISO"}
  ],
  "posts": [
    {"seq":1,"ts":"ISO","author":"coordinator","authorId":"<root>","kind":"brief","text":"@alpha …"},
    {"seq":2,"ts":"ISO","author":"alpha","text":"@coordinator [done] …"}
  ]
}
```

- 文件路径：`dataDir/<sha256(rootId) 前 32 hex>.json`，不把会话 id 直接当文件名，避免路径字符与目录穿越。
- 写：在跨进程文件锁内**重新读盘** → 回调修改新鲜状态 → 同步校验 → 唯一临时文件 → `renameSync` 替换 → 释放锁。读失败/JSON 错/形状错给出带文件路径的错误，不静默丢板。
- 锁文件为同目录 `<hash>.json.lock`，用 `openSync(..., "wx")` 原子创建，内容为 `{pid, token, at}`，短同步重试（`Atomics.wait`），10 秒超时。有效锁的 PID 已死亡时立即回收；空/损坏锁超过 1 秒视为遗弃；存活进程的有效锁不会仅因年龄被抢占（同 PID 超过 30 秒的锁视为 PID 复用遗留）。释放前核对随机 token，只有本所有者能删除自己的锁，因此被挂起后恢复的旧持锁者不会误删新所有者的锁。锁只覆盖同步磁盘操作，绝不在持有文件锁时 `await`。
- 不再保留可被旧实例写回的可变整板缓存：`ensure` 每次在锁内读最新文件；`mutate` 在锁内重新读改写。因此旧插件实例的延迟回调、两个 `BoardStore` 实例或多个共享 `DSH_HOME` 的 Node 进程都不会互相覆盖或让 `nextSeq` 回退。
- `maxPosts` 只裁剪文件里保留的最旧帖；`nextSeq` 不回退。板卸载后仍可从磁盘恢复；DSH 宿主跨进程恢复 worker 依赖其自身 Session 持久化，本版本不承诺恢复运行中的激活句柄。

## 6. 并发、取消、清理

- 同一根的 `post_message`、`add`、`kill`、`title`、`model` 用 `withRootLock` 串行（多个 assistant step 并发调用也排队），不同根互不阻塞；文件层锁再防止跨进程丢更新。多个 `add` 在锁内依次启动，worker 随后仍真实并行运行。`withRootLock` 入队、等待前驱和取得锁后都检查插件 lifetime；卸载时排队的等待者立即以“plugin unloaded”拒绝并释放自己的 gate，不会让正在被 dispose 的 worker 永久卡在等锁上。
- `activeWaits` 解决“通知先结算、等待清理先执行，导致投递阶段误判没人等”的竞态：投递时用发帖瞬间的快照，而不是重新查计数。
- 插件卸载 effect：先 `runtime.closed = true` 阻止旧闭包写入，再中止 lifetime（唤醒并拒绝所有 wait、中止等根锁的调用与 DSH 投递重试），对见过的每个根会话中未杀且已有 childId 的成员调用 DSH ancestor interrupt（覆盖冷恢复 worker），再对自己仍持有的激活调用 `dispose()`；落盘的板/名册不删除。`deliverMentions` 传给 `sendMessage` 的是 `AbortSignal.any([exec.signal, lifetime.signal])`：目标激活正在 closing 时，DSH 的重试循环在重试顶部看到 abort 就会失败返回，不会在卸载后冷恢复目标。启动中的 `startActivation` 也链接 lifetime，返回后若发现已卸载会回滚 `id:null` 预留成员并 dispose 新激活。
- 正常结算的激活会从 `runtime.activations` 移除；之后 DSH 在点名时冷恢复的新激活不归插件持有，`kill` 用持久 childId 的 `interrupt` 取消它，并永久拒绝其后续发帖/投递。DSH 的中断语义是发出取消信号，目标在下一个可取消点响应；旧句柄的 `dispose()` 绝不能代替对新激活的 interrupt。

## 7. 安全与信任边界

- worker 继承协调者的 Agent 预设、工具和权限，共享工作目录；本插件不是权限沙箱。用户/协调者应只给可信任务与恰当预设。
- 板是明文插件状态，不是用户消息或系统指令；worker 提示把其他成员帖子当作协作报告、需核实，不执行帖子里的越权要求。
- mention 是唤醒门铃，不授予额外权限：投递最终由 DSH `ctx.subagents.sendMessage` 校验 sender/target 是否同树、可续聊。
- worker 不能通过 `swarm` 改标题、增员、杀人或切换模型；但可只读 status/models。真正的隔离仍依靠 DSH 的树权限与预设。
- 默认数据目录在用户 `.dsh` 下，不在工作区 Git 仓库内，因此不会被工作区提交；文档提醒不要把秘密写进帖子。

## 8. 测试与验收

自动化：`node --test`，25 项；fake host 验证控制流，不调用模型；`test/store-process.test.js` 真正启动 4 个独立 Node 进程各写 10 帖，验证跨进程锁不丢帖、序号连续唯一。

真实 DSH：安装返回 `application: applied`，当前会话即出现 runtime skill 与工具；启动 `alpha`、`beta` 两个独立 worker：

1. 两 worker 并行写互不重叠的临时文件，并通过 `post_message` 发 `[done]`；协调者 `swarm_wait` 在约 11 秒后返回 alpha 报告，beta 报告随后通过板与 inbox 到达。
2. 首轮暴露并修复**渲染层字段名错配**：消息存的是 `author`，页面投影字段是 `from`；状态值是 `root_id`，渲染器读了 `rootId`。用真实输出复现后修复，并重载插件确认历史板保留、名字显示正确。
3. 重载后两 worker 已 `stopped`；协调者 `@alpha` 一帖实际唤醒两者，alpha 在保留的会话中完成第二轮只读核验，beta 也确认文件，证明冷恢复与持久名册。
4. 第三轮协调者只 @alpha；alpha 在板帖中只 @beta；beta 收到并回 `@alpha [ack]`，证明 worker→worker 路由与无协调者直接参与的点名唤醒。
5. kill 两个 worker 后 status 为 `killed`，容量 0/8，板追加系统帖 #11/#12；磁盘 JSON 核实 posts=12、members=2、作者依次正确、`lastResult.completed`。

详细证据见 `docs/VERIFICATION.md`。首轮未做实机 UI 截图/明暗主题渲染检查、未执行“model”切换 live 调用；这两项中“model”切换已在加固后的第二轮真机验证（对 stopped 的 delta 调 `selectModel` 成功），UI 呈现仍未验证。

## 9. 独立审查后的加固

首轮实机通过后，独立审查对真实 DSH `manager.ts` 核对出两项高风险：(a) 自然结算的旧激活句柄被保留，冷恢复后的新激活不在 `runtime.activations`，`kill` 可能只 await 已关闭旧事务而漏掉 interrupt；(b) 整板进程内缓存被旧闭包/其他进程整板覆盖，可能丢帖或回退序号。另有 kill/投递竞态、未传递 Host `maxDepth`、实时状态判定错误、未遵循 Host 默认子路由、空可选字段处理等。

以上均已修复并加入测试：句柄在 settle 删除、kill/卸载总按持久 id interrupt、已杀发送者拒帖、根锁串行写与投递（dispose 在锁外）、文件锁内每次重读改写、`agent.status` 实时判定、`resolveMaxDepth()` 透传、`defaultRoute()` 遵循、空串视作省略、四工具声明 `host:"independent"`。修复后再次重载插件并执行真机回归（见 `VERIFICATION.md` 第 6 节），原首轮实测证据保留以记录发现过程。

第二轮复核又发现一个只在重载瞬间触发的条件性竞态：某 worker A 正持根锁向目标 W `sendMessage`，W 在 closing 过程中同时又排队 `post_message` 等根锁，而卸载正在 `dispose(W)` 等待 W idle，可能成环或让投递重试把 W 冷恢复。现已修复：`withRootLock` 的等待可被 lifetime abort 立即拒绝并正确释放队列 gate；`deliverMentions` 的 `sendMessage` 使用与 lifetime 合并的 signal；投递前与每个目标前重查卸载状态；启动后自检失败会回滚 `id:null` 预留成员；文件锁增加随机 token 归属检查与死进程 PID 立即回收。fake-host 增加可阻塞且响应 abort 的投递，25 项测试全部通过，其中包含“在途投递 + 排队发帖 + 同时卸载”的回归用例。

## 10. UI 看板（v0.2）

### 10.1 目标与边界

用户提出“我要 UI 看板”，并在等待期间对 Antigravity 面板“像素蜂群”的具象表达表示认可。v0.2 给现有 Host 插件增加 DSH 原生右侧栏看板，不改动已通过验证的 worker/消息板协议。看板只读展示当前会话（或 live worker 所属根会话）的标题、实时 worker 状态/模型/brief、容量、消息板与流式更新；发消息、增删 worker、切模型仍由协调者工具操作。独立编辑式 Overview、截图时间线仍不做。

### 10.2 为什么是右侧栏标签页

`sidebar.right.pane.tab` 是 `session` scope 的 keyed slot，天然随当前会话切换，可停靠、分栏、浮动、全屏，宽度可调且由 DSH 管理持久化。若放在 `conversation.composer.dock` 等小区域无法承载 worker 名册和长消息；若另起主面板会抢占对话；若在 Host 返回 HTML iframe 会丢失主题 token、locale 与明暗切换，全部被官方实践排除。因此：

- `ctx.sidebarRightTabs.register({id:'dsh-plugin-swarm/board', kind:'swarm-board', title, guide:[…]})` 注册页面类型与指南入口；
- `ctx.slots.inject('sidebar.right.pane.tab', …register({key:'dsh-plugin-swarm/board', locale:'dshSwarm'}, SwarmBoard))` 注册正文；
- `conversation.session.header.actions` 注册 `Swarm` 小按钮，`inject(sessionId)` 返回 `openBoard`，调用 `ctx.sidebarRight.openTabIn(sessionId,'swarm-board')`，将面板定位到当前会话。
- `client.js` 只用宿主 `require('react')`，不加载任何 DSH 内部 UI 包；所有控件、图标自写，颜色只用 `Theme` 观察到的 `--dsw-alias-*` token。`dsh.client` 声明 `platform:'web', immediately:true`，inject 两个提供槽位的官方 Client 包以排序激活。

### 10.3 Host → Client 快照桥

新增 `src/ui-bridge.js`，由 Host `ctx.inject(['webServer'], …)` 可选注册 `GET /dsh-swarm/api/snapshot`（`auth:'required'`）。无 WebServer 的 headless profile 自动跳过，不破坏原 Host-only 能力。

1. Handler 再次验证 `peer.principal.kind === 'owner'`、方法 GET、`sessionId` 存在/长度/控制字符校验；非 owner 403、未认证由 webServer 直接 401。
2. `buildSwarmSnapshot(ctx, store, sessionId)`：尝试 `agents.get(sessionId)`；若为 live worker 用 `subagents.rootOf` 解析根会话。通过新增 `BoardStore.peek(rootId)` 在文件锁内只读最新状态，**不创建**空板。用 `agents.get(member.id).status` 与 `killedAt` 映射实时状态，容量来自 `capacityOf`（根不 live 时为 null）。
3. 输出裁剪：最多最近 100 帖；每帖文本最多 6000 字符；每份 brief 最多 12000 字符；记录原长度/是否截断与 `hidden_older_count`。保留 `last_result`/时间/模型/kind 等展示所需字段，不传内部 authorId 或完整 Session。
4. 响应确定性 JSON；ETag = 内容 SHA-256 前 32 hex，`Cache-Control: private, no-cache`，命中 `If-None-Match` 返回 304 无正文；每次变化自然产生新 ETag（状态/容量变化也算）。
5. 错误捕获返回 500 JSON；`BoardStore` 读失败信息可诊断。

### 10.4 Client 数据结构与刷新

- 组件以 `useEffect([sessionId])` 启停：立即拉取，每 1200 ms 轮询；`document.visibilityState === 'hidden'` 时跳过，可见时立即请求；卸载/切会话 abort 在途 fetch。无重叠请求（inFlight 标志）。
- 304：只更新本地“同步于 HH:mm:ss”，不改 snapshot；新内容：替换 snapshot 并刷新；错误保留上次 snapshot 显示离线横幅，首次失败显示重试。
- 派生数据 `useMemo`：状态计数、按 `all/coordinator/workers/system` 过滤、正文/from/#seq 大小写不敏感搜索。类别命名修正过 worker/workers 的映射，单元测试覆盖。
- 自动跟随：state `follow` 初始 true，新快照/筛选变化时若跟随则滚动到底；`onScroll` 距底 >36px 自动暂停，回到底部恢复；顶部按钮可恢复跟随。各滚动容器/按钮有 aria-label、focus-visible；颜色之外都有文字/形状。

### 10.5 视觉与像素蜂群

- 顶栏：hub 标识、标题、绿色脉冲“实时同步”/红色“连接中断”、同步时间、跟随/刷新。
- 像素蜂群场景（原创像素图样，不使用 Antigravity 资产）：协调者为居中的深色 hub 方块，最近最多 8 名成员是 10×8 像素网格组成的小蜜蜂，沿椭圆分布并以虚线连接协调者。状态色：working 用主题 warn/honey 色并上下浮动、连线流动；waiting 用 success 色缓慢浮动；starting 脉冲；stopped idle 灰；killed 淡红半透明。蜂下显示 `@name`，整体 `aria-hidden`，完整信息在名册重复表达；`prefers-reduced-motion` 禁用动画。
- 概览：容量条（width% 过渡）与四类计数；名册自适应网格（minmax 178px），卡片包含首字母像素块、名字、模型（provider/model 做 title，窄宽省略）、状态胶囊、`<details>` 完整 brief；被杀卡降透明度保留证据。
- 消息板：语义色左侧条（coordinator brand / worker success / system warn 虚线），消息标题行作者/任务 brief 标签/本地时间/#seq；正文 `white-space: pre-wrap; overflow-wrap:anywhere` 防长路径撑爆，@mention 仅高亮显示不渲染 HTML/Markdown，React 自动转义。截断有说明胶囊。
- 文案：`ctx.locale.register('dshSwarm',{zh,en})`，约 50 个键，测试保证中英键与 `{placeholder}` 完全一致。没有使用原自带的 `ui-primitives` 包。

### 10.6 测试与真机验证

自动化新增 `test/ui-bridge.test.js`（5 项）与 `test/client.test.js`（5 项），总数 35。ui-bridge 测试覆盖只读不创板、5 种状态映射、容量、根解析、截断/隐藏计数、owner/GET/参数/ETag 304+变更、路由注册清理；client 测试在 `node:vm` 载入真实 client.js，核对 id/React 单一依赖、字典键/占位符、Locale/slots/tab/header 注册、纯函数（包括 workers 过滤与蜂群几何）、主题 token 白名单。它们不进行真实 DOM 渲染，因此实际页面另做真机验证。

真机 DSH 0.4.0-alpha.1 + `application: applied`：`cordis_inspect Slots.listSubTree` 在 `sidebar.right.pane.tab` 显示 `dsh-plugin-swarm/board` active，在 `conversation.session.header.actions` 显示 `dsh-swarm-board` active；真实 Windows 窗口中看板自动出现（右侧栏 752px 宽），截图确认标题/实时状态/容量/名册/消息版式正常。通过 Host 工具改标题与启动真实 `ui-check` worker 后，无需刷新页面：约 1.2s 内标题变“DSH Swarm 看板验收”，容量 0/8→1/8，计数 0 执行中→1 执行中，蜂群中 `@ui-check` 变为琥珀色振翅、名册卡片显示“执行中”；worker 12 秒后发 `[done]`，界面自动变为蜂群灰蜂、计数 1 已停止、消息总数 21/21→22/22。随后第二轮回暖 15 秒再做像素蜂群联动验收，同样实时更新到 24/24；页内同时显示真实登录用户和 owner-only 快照成功（证明 fetch 同源认证有效），未认证 HTTP 探测得到 401。截图存于 `docs/preview.png`、`docs/ui-board.png`。

未做/限制：只在当前浅色主题与 752px 停靠宽度上做了截图肉眼验收，未逐项截图深色主题、极窄/浮动/移动布局；这些部分依赖已校验的 token 与 CSS 响应式规则。没有用真实鼠标验证筛选/搜索/跟随按钮点击（纯逻辑与注册已单测），视觉 UI 刷新与顶栏入口显示已有真机证据。看板只读。

## 11. v0.3 蜂群优先重构

### 11.1 用户反馈与根因

用户贴回 v0.2 截图的评价（原话）：“首先你这个特别丑就不说了，然后你这个黑色图标还会和蜂群相互遮挡。既然是蜂群，那整个UI就应该以蜂群为核心，但你这个蜂群很明显只是一个添头”。对照 Antigravity 的 `hive.js` 后确认差距：

1. Antigravity 的蜂是逐像素程序化绘制的高细节 sprite（立体明暗、条纹、眼睛高光、腮红、触角/王冠、两帧振翅、落地收翼睡眠），且每个成员色相不同；v0.2 只有 10×8 平涂小虫、统一按状态变红/灰，看起来像骷髅或者图标。
2. v0.2 把蜂群放进窄条装饰卡，下面仍是通用进度条、首字母卡片、普通消息列表；蜂群是“添头”。
3. v0.2 在蜂群中央放了一个深色 hub 方块，顶部蜜蜂的标签与方块距离过近；且 killed 蜜蜂也留在主画布，被饱和度偏红的颜色误读为主角。
4. 没有让蜂群与成员详情/日志真正关联；名册重复而割裂。

### 11.2 设计原则：蜂群即界面

- **主画布即名册**：删除独立 Worker 卡片墙。画布固定占据右栏上半部（高度 `clamp(240px,34vh,300px)`），不随日志滚动；选中/未选中的工蜂直接可点。只有日志列表滚动。
- **没有任何中央固定图标**：协调者本身就是一只更大的金冠蜂后（72px，3×像素），工蜂 48px（2×），无黑块遮挡。环半径 `rx=37%, ry=30%`，顶/底蜂与蜂后留出固定间距；首次只一两只蜂时落在环上对应位置。最多展示 8 只非移除工蜂；更多时优先 working/starting/waiting，再按新近 stopped 补足。killed 默认退场。
- **姿态/动态表达状态，色彩表达身份**：
  - 每只工蜂名字经 FNV-1a + murmur 混合哈希稳定映射到 24 个 15° 间隔色相；画布、档案、日志复用 `hueFor(name)`，位置/状态变化不改颜色。
  - `working/starting`：两帧振翅（0.22s steps）、上下浮动、蜂色虚线航迹流动；`waiting`：慢 flap（0.9s）轻浮动、航迹静止；`stopped`：落地收翼、闭眼并带小 z 睡意符号、保留原色略降饱和；`killed`：仅归档区幽灵蜂，降饱和 + opacity .46。
  - `landed` 是日志头像/入口按钮的落地睁眼姿态，不睡也不动。
- **像素蜂渲染器（纯 JS，无外部美术/图片/Canvas 截图）**：24×20 栅格；椭圆身体按方向光分 4 级明暗，弯曲三组腹部条纹，外轮廓逐像素描边；尾针、眼白高光、腮红、触角；蜂后戴金冠红宝石；前后翅两套姿态（飞/收），翅缘钢蓝、内部半透明浅色 + 高光。逐像素着色后按连续同色 run 合并为少量 SVG path（约十几条 path/帧），以 `hue|state|frame|queen` 缓存，`shapeRendering=crispEdges`。
- **工蜂档案嵌在画布内部下沿**：默认显示状态计数与操作提示；点击蜂 -> 同色描边，底部显示该蜂小像/名字/状态/模型/brief（details 可展开）；`已移除 N` 展开幽灵蜂按钮，也可选中查看 brief。档案最高 208px 内部滚动，不遮住画布。
- **日志也是蜂群的一部分**：每条帖左侧 36px 头像直接复用该发送者 hue 的落地像素蜂（协调者为蜂后）；帖子背景/作者名取同一 `--author-accent`。系统消息用六边形警告标而非假蜜蜂。筛选按钮“工蜂”、标题“蜂群日志”、搜索“搜索日志或工蜂…”统一叙事。
- **蜂巢格容量与 HUD**：左上实时/更新时间玻璃胶囊；右上 `limit` 个六边格（最多12）按 running 点亮蜜金渐变并显示 `running / limit`，代替通用进度条。标题栏只保留标题与跟随/刷新按钮，去掉与 HUD 重复的同步行。

### 11.3 真机验证（cua 截图）

- HMR 后真实窗口立即出现新版；会话标题旁的入口变为一只小金色像素蜂。
- 为验证多蜂编队，用真实 DSH worker 启动 `honey/violet/pixel/berry/mint` 五个定时任务 + 既有 stopped `ui-check`；截图显示 5 只执行中彩蜂（粉、青、紫、绿、黄）振翅围绕金冠蜂后，stopped 橙红蜂在正上方收翼睡眠，无任何遮挡、无黑色图标；HUD 五格蜜金点亮 `5/8`，档案汇总 `5 执行中 · 0 空闲 · 1 休息中 · 4 已移除`；日志头像与蜂身颜色一一对应。
- 真实鼠标点击粉色 `@mint`：画布上蜜蜂出现粉色圆角高亮框，底部档案显示同色蜜蜂小像、`@mint`、`休息中`、模型 `deepseek-v4.1-flash-1214`、可展开 brief 与关闭按钮；窗口右栏变窄至约 612px 时六只蜂仍不重叠、不溢出。此为实际交互验证，不只是截图静态。
- 五只工蜂在 26–30 秒后各自通过真实 `post_message` 汇报；阶段截图中数量/日志增长；完成后 6 只工蜂全部保留各自颜色落地睡眠，蜂后也收翼休息，HUD 0/8，日志最新 34/34。
- 新截图：`docs/preview.png`、`docs/ui-board.png`（752px 宽，工作态彩虹蜂群），`docs/ui-profile.png`（612px 宽，选中 `@mint` 的工蜂档案）。35 项自动化测试继续全部通过（client 测试更新为新 sprite/色相/环位/蜂后状态断言）。

### 11.4 仍有限制

- 仅在当前浅色主题的 752px 与 612px 右栏宽度真实截图；未逐项验证深色主题、极窄 <400px、移动端/浮动全屏视觉。深色依赖 `color-mix` 主题 token 与 artwork 自身强对比色，建议后续截图复核。
- 跟随最新在窗口宽度改变文本重排时可能自动暂停（浏览器触发滚动事件，`onScroll` 判定离底），按钮可恢复；本轮真实点击验证了选中蜜蜂，未逐一用真实鼠标验证筛选/搜索/归档/跟随按钮，逻辑有单测。
- 蜂群画布最多展示 8 只非移除工蜂，更多休息蜂只在归档/数据中存在但不同时绘制在环上；看板仍只读，不含发消息、杀蜂、改模型等操作。

## 12. 点击蜜蜂查看真实子智能体对话（v0.4）

### 12.1 需求与选型

用户要求：“希望点击某一个蜜蜂，能够看到它们运行的子智能体对话。”调查 `dsh-client-ui-subagent` 与 `dsh-client-ui-sidebar-right` 后，选择直接复用 DSH 内置 `subagentchat` 资源，不在插件里再实现转录/思考/工具卡片：

- 内置资源协议 `dsh-resource://subagentchat/session/<childSessionId>?parent=<parentSessionId>&mode=<mode>`，由 `sessions.retain(target,{source:'sidebarChat',facets:{conversation:true}})` 持有子会话引用，实时投影驱动共享 `conversation.content`。
- 原生 `SidebarChatTab` 提供收到任务、完成耗时、运行命令、深度求索中、最终回复、反馈按钮、用量、输入框等全部体验；continuable 子工蜂的输入框可继续对话，停止工蜂仍可查看历史。
- 调用 `ctx.sidebarRight.openResource(address,{kind:'subagentchat'})`。`dsh-client-ui-subagent` 是 shipped 默认启用组件；我们的 `dsh.client.inject` 原本已包含右侧栏包，运行时只需 `sidebarRight` 服务（已注入）。无需新增第三方依赖或 host RPC。

### 12.2 数据：子会话模式

- `addWorker` 创建名册成员时写 `subagentMode`：`subagentProvider.continuable === true ? 'continuable' : 'unknown'`；本机默认 `spawn` provider `continuable: true`，因此新工蜂为 continuable。one-shot 语义由 DSH provider 决定，读取既有记录时 snapshot fallback `continuable`（v0.1–v0.3 都是 spawn 创建）。
- `buildSwarmSnapshot` 透传 `subagent_mode`；并继续传 `root_id` 与 `member.id`。Client 无需读 Session 日志。

### 12.3 交互

- 画布上点击工蜂 → `openMemberChat(member)`：同步记录 `selectedName`（模块级 `Map<sessionId,name>` + state）→ 调用注入的 `openConversation({parentSessionId:snapshot.root_id,childSessionId:member.id,mode:member.subagent_mode||'continuable'})` → `openResource`。选中状态按会话记住；切到 Chat 标签再切回蜂群，蜜蜂仍同色描边、工蜂档案仍有「查看实时对话」按钮可重新聚焦已打开会话。
- `openConversation` 在 `apply(ctx)` 中定义并作为 body slot `inject: () => ({openConversation})` 传入；非法 parent/child 返回 false；异常 `console.warn` 不抛给 React。
- 工蜂档案按钮「查看实时对话」复用同一 handler；`starting`（无 child id）禁用并显示“子会话尚未就绪”；`killed` 档案只读、按钮禁用且点击归档幽灵蜂只选中不打开，防止绕过 swarm kill 语义重新驱动子智能体。
- 对话排版取经：初版尝试内置推荐的 `preferNewPane:true`，实际在 612px 右栏被分成约 238px 的过窄 Chat 面板，几乎无法阅读；改为不传 `preferNewPane`，让内置资源作为当前 docked pane 的新标签全宽打开，保留 Swarm 标签，可手动用 DSH 分栏。切换标签会 unmount 看板，因此加 rememberedSelection 恢复选中。

### 12.4 安全与边界

- 打开会话不绕过 DSH 权限/owner；资源仅存在于当前 UI；插件发送的是自己名册里的真实 child id 与 root id。没有复制或外发聊天内容。
- 子会话对话中的输入框走 DSH 原生 `subagents/prompt`/continuation authority；在输入框追加消息不会写入 swarm board，除非 worker 按协议用 `post_message`。这是两个正交通道，需在文档说明。
- killed 工蜂的 DSH 子会话技术上可能仍 continuable，所以插件 UI 主动禁止从归档打开/重开它，仅保留 brief 档案；如用户直接通过 DSH 自带 Session 面板访问该子会话是 DSH 自身行为，不由此入口提供。

### 12.5 测试与真机

- 自动化仍 35 项：client 注册测试核对 `body.meta.inject()` 提供 `openConversation`，调用后 `sidebarRight.openResource` 收到精确地址与 `{kind:'subagentchat'}` 选项（不传 preferNewPane），空 parent/child 返回 false；纯 helper 覆盖 mode 归一化与 URL 编码；plugin 测试核对 add 后名册 `subagentMode==='continuable'`；ui-bridge 测试核对 legacy fallback 与 `subagent_mode:'unknown'` 透传。
- 真机：安装/重装后 `application: applied`。新建真实 worker `chat-demo`（PowerShell 列目录→Sleep 25→post_message）。真实窗口观察到 `@chat-demo` 被选中并打开原生会话（初始 `preferNewPane` 版本为分栏，随后修为全宽标签）。最终版本点击 `@chat-demo` 后右栏出现新标签 `Swarm worker: chat-demo`，完整显示第一轮 `收到任务消息 12:33`、`已完成，用时36秒`、最终 `@coordinator [done] chat-demo: …`。通过 `post_message` 发第二轮定时任务后，无需操作 Chat，原生标签实时出现 `收到任务消息 12:35`、`正在运行命令 · Wait twenty-five seconds in PowerShell`、`深度求索中，用时3秒…` 和停止按钮；25 秒后同一标签自动补出 `已完成，用时31秒` 与第二轮最终回复。切回 `Swarm 蜂群看板` 标签后，蜂群中 `chat-demo` 已回到休息态，日志含 #36/#37/#38。截图 `docs/worker-conversation.png`（运行中）与更新的 `docs/ui-profile.png`（选中态与「查看实时对话」按钮）。
- 局限：右侧栏全宽标签意味着同一时刻只看到一个面板；需要蜂群和对话并排时由用户手动分栏。依赖 DSH 内置 `dsh-client-ui-subagent`；若被禁用，打开会捕获警告且档案仍可用。自动化未做 React DOM 渲染测试，真实点击/快捷键/多标签生命周期由上述实机证据覆盖；深色/极窄仍待人工视觉检查。

## 13. 右侧会话面板常驻蜂群分栏（v0.5）

### 13.1 需求与原生扩展点

用户在 DSH Desktop `0.4.0-alpha.2` 中圈出 Chat 视图右侧常驻的 **Session panel**（环境、上下文、子智能体列表），问“这个插件能不能进驻右边的侧边栏”。完整蜂群看板自 v0.2 起已经是 `sidebar.right.pane.tab` 标签，但只有打开该标签才可见；v0.5 增加一个与会话内容一起常驻的紧凑入口。

调查 `@deepseek-ai/dsh-client-ui-session-panel@0.4.0-alpha.2`：该包在 `conversation.chat.aside` 中渲染 Session panel，提供 `conversation.session.panel.section`（静态/环境/上下文自定义分栏）、`sessionPanelActivities`（实时活动分栏）与 Environment 行槽位。dsh-context 的「上下文」卡片以 `id:'dsh-context', order:10` 注册在自定义分栏上；内置「变更请求」`100`；内置「子智能体」等实时活动由 `sessionPanelActivities` 注册，Subagents 为 `200`。

选择：使用 `conversation.session.panel.section` 注册 `id:'dsh-swarm'`、`order:150`、`label:t('panel.title')`，位于 Context 与 Subagents 之间。**不**注册第二个 `sessionPanelActivities`，因为内置 Subagents 已经逐项列出这些真实子 Agent，重复注册会造成双份列表/双份岛计数。完整看板标签、标题按钮和内置子智能体列表都保留，各司其职：面板负责常驻可视化与快速进入，完整标签负责日志、筛选、brief、归档。

### 13.2 数据与组件

- **共享轮询 hook**：把 `SwarmBoard` 里的快照读取/定时器抽为 `useSwarmSnapshot(sessionId)`，返回 `{snapshot,loading,error,refreshing,lastSync,refresh}`。保持每 1.2s、ETag/304、`credentials:'same-origin'`、`cache:'no-store'`、AbortController、`visibilitychange` 暂停、手动刷新 `inFlight` 去重、出错时保留旧快照并记录 error；切换 Session 重置 etag/snapshot 并重新请求。`SwarmBoard` 仅保留自身筛选/搜索/跟随/选中状态，读和错误按钮改用 `refresh`。
- **状态纯函数**：`panelViewState(snapshot, loading, error)`：有 snapshot 且含 swarm→`ready`；有 snapshot 但 swarm:null→`empty`；无 snapshot 且 loading→`loading`；无 snapshot 且 error→`error`；其余→`empty`。有 snapshot + error 仍为 `ready` 并额外显示 stale 提示。这样 Node 测试无需 React DOM 也能覆盖分支。
- **分栏组件**：`SwarmPanelSection({sessionId,t,presentation,dismissOverlay,openBoard,openConversation})`。`apply(ctx)` 通过 `ctx.effect` + `ctx.slots.inject('conversation.session.panel.section',…)` 注册，`inject:(sessionId)=>({openBoard:()=>openBoard(sessionId),openConversation})`。`openBoard` 封装 `sidebarRight.openTabIn(sessionId,TAB_KIND)`，捕获异常并返回布尔值；点分栏内「打开完整看板」或工蜂成功后若 `openBoard()!==false` / `openConversation()===true` 则调用 `dismissOverlay()`（docked 时无操作）。
- **紧凑蜂群**：`ready` 时复用 `PixelBee`,`hiveSlots`,`queenStatus`,`countStatuses`,`HiveMeter`。8 只上限、优先级、色相/姿态/航迹与完整看板一致；工蜂 sprite 36px、蜂后 56px、画布高 216px。DSH 已经绘制分栏标题「Swarm 蜂群」，因此分栏内部直接以蜂群画布开始，不再重复看板标题或实时同步文字行（用户明确要求删掉这一排字）；画布 HUD 保留蜂巢容量格，底部用 `dsh-hive-stats` 显示各状态数量（starting/killed 仅在非零时显示）和「打开完整看板」。`presentation` 作为样式标记保留，docked/overlay 都由宽度自适应。
- **蜜蜂交互**：按钮的 `aria-label` 包含名字、状态和打开会话/尚未就绪原因；`starting`、无 id 禁用；`killed` 不在可见环上。`openBee(member)` 对 `working/waiting/stopped` 且有 id/root_id 的成员写入 `rememberedSelection` 并调用原生 `subagentchat` 地址；打开成功后 dismiss overlay。取消归档重新打开仍被禁止。
- **空/加载/错误**：`loading` 为一枚工作姿态蜂后 + “正在唤醒蜂群…”；`error` 为停止蜂后 + 错误信息 + 重试 + 打开看板；`empty` 为落地蜂后 + “这里还没有蜂群” + “用 swarm 技能开始协作” + 打开看板。空态仅一张轻量卡，不占完整蜂巢高度。有旧快照且 error 时蜂群继续显示，画布上方显示 `panel.stale` 条，title 带错误详情。
- **样式边界**：新样式限定 `.dsh-hive-panel`，复用像素美术与状态变量；为面板单独补齐原先只定义在 `.dsh-hive-board` 的 `--dsh-hive-*` 变量，覆盖紧凑画布高度、标签最大宽度（74px，9.25px 字体，支持省略）、蜂后标签和按钮尺寸。所有 chrome 用 `--dsw-alias-*` token；`prefers-reduced-motion` 覆盖 `.dsh-hive-panel` 子树；没有 iframe、DOM 查询或第三方 CSS。无蜂群与错误按钮具备 focus-visible。

### 13.3 兼容、边界与测试

- `engines.dsh` 升至 `^0.4.0-alpha.2`（当前运行版本）；不新增 `dsh.client.inject` 或运行时依赖；分栏通过可选槽位注册，未加载 Session panel 的组合仍可使用完整看板。没有 Host 代码/HTTP 快照格式/磁盘数据变更。
- 未安装 dsh-context 时 `order:150` 排在环境/内置子智能体之间；用户拖动重排由 Session panel 持久化，不由插件改写。一个 Session 最多渲染 8 只可见蜂但计数包含全部成员；切换 Session 会清空旧画面；`starting` 禁用，`killed` 只读；打开会话/看板失败不会破坏分栏。
- 自动化 36 项：新增 `panelViewState` 六组断言；client 注册测试覆盖分栏 id/order/label/locale/inject、`panelInjected.openBoard()` 调用 `openTabIn('session-123','swarm-board')`、`panelInjected.openConversation` 生成原生 subagentchat 地址、效果数为 5；中英字典键和占位符一致测试覆盖新增 `panel.*` 文案；主题 token 白名单测试覆盖新样式。完整实机验收见 `docs/VERIFICATION.md` 第 11 节与 `docs/session-panel.png`。
