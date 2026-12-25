# 验收记录 — DSH Swarm 0.1.0 → 0.2.0

日期：2026-12-24 至 2026-12-25（Asia/Singapore）
运行实例：DSH Desktop `0.4.0-alpha.1`，profile `desktop`
根会话：`session-1e3a61ac-a159-45b7-b762-017eb4549dff`
状态文件：`C:\Users\weixi\.dsh\storages\dsh-swarm\3c7fbc6d65df214c4f5ff9d8d036c565.json`

## 1. 安装与装配

`plugin_manager install_bundle`，target `D:\Deepseek workspace\dsh-swarm`：

- `stage: enable`、`enabled: true`、`changed: true`
- **`application: applied`**
- `bundle: @local/dsh-swarm`、`version: 0.1.0`、`warnings: []`
- pnpm 输出：`+ @local/dsh-swarm 0.1.0 <- D:\Deepseek workspace\dsh-swarm`，退出码 0

安装后当前会话立即出现：

- 工具 guidance（来自插件的 `swarm.guidance`）
- 可用技能目录中的 `swarm`（provider `@local/dsh-swarm`）
- 通过 `skill` 工具实际加载出完整协调者技能正文
- 实际调用 `swarm({action:"title",...})`、`swarm({action:"models"})` 成功；`models` 返回 `qwen-token-plan-individual-cn/deepseek-v4.1-flash-1214`，模式 `explicit`

插件列表定位：entryId `include:dsh-swarm`，moduleName `@local/dsh-swarm`，enabled true，fiberPhase active。

## 2. 自动化测试

```
node --check index.js src\protocol.js src\store.js src\prompts.js src\tools.js   # 全部通过
node --test                                                                      # 35 tests, 35 pass, 0 fail（v0.2 UI 看板加入后）
```

覆盖：注册与 `host:"independent"`、技能、创建/提示词、消息板、等待唤醒、防重复投递、空闲协调者被唤醒、分页、`@all` 与 `@name` 路由、模型路由策略、仅非运行时可切路由、Host 默认子路由、空可选字段、`maxDepth` 策略、kill 永久性、冷恢复后 kill 仍发 interrupt、卸载时 interrupt 冷恢复 worker、已杀 worker 发帖被拒、参数校验、失败回滚、非协调者禁写、stopped 成员可点名；**卸载时正在向目标投递 + 目标 worker 同时排队发帖的竞态回归（在途与排队调用都必须快速结束、不得冷恢复/死锁）**；以及两个 `BoardStore` 实例交错写、陈旧锁与死进程所有者锁恢复、**4 个真实 Node 进程并发各写 10 帖的跨进程锁测试（40 条无丢失、序号 1–40 连续唯一）**。

## 3. 真实多 worker 协作（含一次实测修复）

### 第一轮：并行创建与独立工作

| 项 | 结果 |
|---|---|
| `title` | `DSH Swarm live smoke test` |
| `add alpha` | child `5ced7f1c-4cf6-412f-a374-ce122d20b39e`；brief 序号 #1；head #1 |
| `add beta` | child `9021e400-5407-412b-a901-243c559af6f5`；brief 序号 #2；head #2 |
| alpha 产物 | `alpha.txt`，9 字节，内容 `ALPHA-OK\n`，SHA-256 `F3CC47C4…A69C` |
| beta 产物 | `beta.txt`，8 字节，内容 `BETA-OK\n`，SHA-256 `6FB7A599…4A96` |
| 消息板 | #3 alpha `@coordinator [done] …`；#4 beta `@coordinator [done] …` |

worker 是在两个独立会话中实际调用 DSH 文件工具/终端完成并自行汇报，不是脚本模拟的消息。

**首轮发现的真 bug**：工具输出把作者显示成 `undefined`，`status` 把 root 显示成 `undefined`。原因不是数据丢失——落盘 JSON 中 `author` 正确、发帖发送的文本里也是正确名字——而是渲染函数读错字段：`renderBoardView` 读 `post.author` 而分页投影是 `from`；`renderStatus` 读 `value.rootId` 而值是 `root_id`。修复渲染并补测试后，通过 `plugin_manager set_plugin`（`include:dsh-swarm`, enabled true）触发重新装配；再次 `read_board` 显示 `#1 coordinator [brief]`、`#3 alpha`、`#4 beta`，`status` 显示真实 root id，历史未被清空。

### 第二轮：重载后冷恢复

重载后 `status`：alpha、beta 均 `stopped`，`last=completed`，容量 `0/8`。板仍是 head #4。

协调者发帖 #5（正文含 `@alpha` 及说明里的 `@beta`），返回 `Posted #5 as coordinator; board head #5. Woke: @alpha, @beta.`。

alpha 在自己原有会话被恢复，只读核验 beta 文件并报告 #6：

> `@coordinator [done] round 2: Read …beta.txt (read-only; no files edited). Exact content is one line BETA-OK plus trailing newline … SHA256=6FB7… @beta Please reply …`

beta 随后报告 #7，独立只读复查 beta.txt 并确认与 alpha #6 一致，未改文件。说明：

- 插件重载后旧 worker 句柄虽不可用，仍能由新的插件实例经 DSH `sendMessage` 唤醒原会话；
- 持久消息板、名册和序号正确衔接（#5、#6、#7）；
- 第二轮原文“正文里所有 mention 都会唤醒”得到验证：说明文字中的 `@beta` 也唤醒了 beta。插件文档已明确提示。

### 第三轮：worker → worker 点名

协调者发帖 #8：`@alpha Round 3 peer handoff test: post ONE swarm board message that mentions ONLY beta …`

返回：`Woke: @alpha.`（没有唤醒 beta）。当时 `status` 显示 alpha `working`、beta `stopped`，容量 1/8。

alpha 发 #9：

> `@beta Round 3 peer handoff test: please reply here on the swarm board with a short acknowledgement addressed to alpha. No file edits are needed.`

beta 被由 alpha 的帖 #9 唤醒，发 #10：

> `@alpha [ack] Beta here — round 3 peer handoff received loud and clear. No file edits made.`

说明 worker→worker 投递、唤醒以及保留上下文均工作。协调者没有 `@` 时仍通过 `swarm_wait` 收到这些帖子。

## 4. 结束与持久化核对

`kill alpha` → `Killed swarm worker "alpha". Killed names cannot be reused.`
`kill beta` → 同上。

最终 `status`：

```
Swarm "DSH Swarm live smoke test" — root session-1e3a61ac-...; board head #12.
Workers running: 0/8.
- @alpha (...) — killed last=completed
- @beta (...) — killed last=completed
```

`read_board since=9` 返回 #10 beta ack、#11 system alpha killed、#12 system beta killed。

磁盘核对 `3c7fbc6d65df214c4f5ff9d8d036c565.json`：

- title = `DSH Swarm live smoke test`，nextSeq-1 = 12，posts = 12，members = 2
- alpha/beta `killedAt` 均存在，`lastResult.stopReason = completed`
- 帖子作者序列：#1–#2 coordinator [brief]；#3 alpha；#4 beta；#5 coordinator；#6 alpha；#7 beta；#8 coordinator；#9 alpha；#10 beta；#11–#12 system

## 5. 未验证 / 已知限制

- ~~`swarm({action:"model",...})` 的真机调用未执行~~ → 已在加固后真机验证，见第 6 节；运行中拒绝切换由 fake-host 单测覆盖。
- 未做真实超时到期等待的 live 测试；逻辑由单测与真实立即返回路径覆盖。
- 没有浏览器控制验证插件页明暗主题图标；确认了 locale/icon 导出、包结构、安装无 warning；视觉呈现待人工查看。
- 本版本无客户端 UI，未注册 Client bundle；技能斜杠菜单的可见性未点击验证，`skill` 加载与工具调用已真机验证。
- 插件重载会中止活跃等待并请求取消旧实例持有的激活；测试时 worker 已完成，无进行中任务被中断。

## 6. 独立审查后的加固与第二轮真机回归

独立只读审查核对了本机 DSH `dsh-subagent`/`dsh-tools`/`dsh-agent-loop` 源码，发现并修复以下问题（详见设计文档第 9 节）：

1. **冷恢复后的 kill 漏掉新激活**：自然结算后旧 `activation` 句柄仍留在映射中，`kill` 只 await 已关闭旧事务、不调用 interrupt。修复：settle 时删除旧句柄；kill 与卸载总是按持久 childId 调 `ctx.subagents.interrupt`，仅在锁外 dispose 自己仍持有的当前句柄；已杀发送者被拒帖、目标不再被投递。
2. **缓存整板覆盖导致丢帖/序号回退**：改为每次读改写都在跨进程文件锁内重读最新盘、同步 mutate、唯一临时文件 + rename；进程内按根会话串行 `post_message`/`add`/`kill`/`title`/`model`；卸载标记 `closed`、启动链接 lifetime、dispose 放在根锁外避免 worker 等锁死锁。
3. **状态机误用 `activity`**：改用 `ctx.agents.get(id).status` 的 `running`/`idle`；`activity` 仅代表会话是否驻留。技能/README 同步说明正常结算的 idle worker 是 `stopped`，并可按名冷恢复。
4. 其他：`add` 透传 `resolveMaxDepth()`；遵循 `subagentModelSelection.defaultRoute()`；空可选路由字符串按省略；声明 `host:"independent"`；`add` 实际是启动成功后写 brief 帖，README 已更正。
5. 第二轮复核发现的**重载瞬间条件竞态**：A 持根锁向 W 的 `sendMessage` 在途、W 同时排队等根锁发帖、卸载 dispose W 时可能死锁或由 DSH 重试把 W 冷恢复。已修复：`withRootLock` 等待可被 lifetime abort 立即拒绝且 finally 正确释放队列 gate；`sendMessage`/`selectModel`/`startActivation` 使用与 lifetime 合并的 signal；投递每个目标前重查卸载；启动后自检已卸载时回滚 `id:null` 预留成员并 dispose；文件锁改用随机 token 归属校验，有效锁的 PID 死亡立即回收，存活慢持有者的锁不被按年龄抢占。新增 fake-host 可阻塞并响应 abort 的投递回归测试；测试总数 25，全部通过。

### 第二轮真机步骤（加载加固后的新实例）

`plugin_manager set_plugin`（`include:dsh-swarm`, enabled true）→ `application: applied`；随后 `status` 正确显示旧板 head #12、旧成员 alpha/beta 为 killed。

1. `add gamma` → `c9d1fd04-7e2b-48de-b6cf-e28248db1ec7`，brief #13；`add delta` → `57a8274e-2187-4c63-8dee-bdf31a3c0dad`，brief #14。两个独立会话并行完成：
   - gamma.txt：9 字节 `GAMMA-OK\n`，SHA-256 `0FDCB4D0…B54E`，报告 #15。
   - delta.txt：9 字节 `DELTA-OK\n`，SHA-256 `7E9F8044…FB12`，报告 #16。
2. `status`（不经过重载）显示 gamma、delta 均 **`stopped`**、`last=completed`，模型 `qwen-token-plan-individual-cn/deepseek-v4.1-flash-1214`，容量 0/8。这验证了修复后的实时状态判定，也验证未显式指定路由时 Host 默认子路由被实际应用。
3. 对 `stopped` 的 delta 真机调用 `swarm({action:"model", name:"delta", provider:"qwen-token-plan-individual-cn", model:"deepseek-v4.1-flash-1214"})` → `Worker "delta" will use ... for future steps.`；随后已杀，磁盘 `model` 正确。`models` 只有这一条显式路由。
4. 向 `@gamma` 发帖 #17：先冷恢复已结算的 gamma，让它在 PowerShell 中睡 15 秒后再发“late”帖。协调者在其运行期间查询 `status`：gamma 为 **`working`**，容量 **1/8**（证明冷恢复后的新激活已运行）。
5. 立即 `kill gamma` → 成功；board #18 system kill 通知；`status` 为 killed、容量 0/8。观测窗口超过 15 秒（实际到发帖后约 40 秒）再读板：head 停在 #18，**没有 late 帖**；临时目录始终只有 gamma.txt 与 delta.txt，没有新增/改写。此时发给 `@gamma` 的检查帖 #19 返回 `Delivery warnings: @gamma is killed and cannot receive messages`。证明冷恢复后的新激活被 interrupt 真正取消，且名册永久屏蔽。
6. `kill delta` → #20 system；最终 `status` 四个成员全 killed、容量 0/8。重读落盘 JSON：head #20、posts=20、members=4；gamma/delta 都有模型、`killedAt`、`lastResult=completed`；作者序列与预期一致；数据目录只有状态 JSON，无残留 `.lock`/`.tmp`。最终 DSH 实际临时文件哈希与 gamma/delta 自己报告一致。

更新后的未验证项只剩：真实超时到期的 wait、浏览器内图标/明暗主题呈现、斜杠菜单可见性；核心多 worker 创建、持久化、重载后冷恢复、peer 点名、实时状态、模型路由、冷恢复中断与持久化均已真机覆盖。

## 7. v0.2 原生 UI 看板

### 7.1 装配与注册

- 版本升到 `0.2.0`；`package.json` 增加 `exports./client`、`dsh.client`（`platform:web`, `immediately:true`, inject conversation/sidebar-right 包）、`client.js` 入 `files`。
- `plugin_manager set_plugin`（entry `include:dsh-swarm`, enabled true）→ `stage:enable`, `application: applied`, `warnings: []`。
- `cordis_inspect Slots.listSubTree("sidebar.right.pane.tab")`：`selected.occupants` 含 `{registrant:"Uv", key:"@local/dsh-swarm/board", active:true}`。
- `cordis_inspect Slots.listSubTree("conversation.session.header.actions")`：occupants 含 `{registrant:"Uv", id:"dsh-swarm-board", order:20, active:true}`，实测渲染出名称“打开 Swarm 看板”的按钮（窄容器中为 hub 图标，宽时显示 Swarm 文案）。
- `GET http://127.0.0.1:55948/dsh-swarm/api/snapshot?sessionId=…` 未认证探测返回 **401**；真实页面同源 fetch 能更新截图中的数据，证明 owner 会话认证通过。当前 GUI URL / token 随实例重启变化，不在文档记录 token。

### 7.2 真实窗口截图验收

通过 `cua`/`mcp__kimi-cu__get_app_state` 观察正在运行的 DSH Desktop 窗口（1568×833 逻辑像素截图；窗口物理 rect 1920×1020）。看板作为右侧栏活动标签 `Swarm 看板` 渲染，内容区宽 752px，真实截图裁剪保存：

- `docs/preview.png`（752×423，16:9 局部）
- `docs/ui-board.png`（752×754，完整右侧栏板）

肉眼检查（浅色主题）：

- 头部 hub 徽标、标题、绿色脉冲实时同步点、更新时间、跟随/刷新按钮对齐正常，无溢出。
- 像素蜂群场景：协调者居中，5 个像素蜜蜂沿椭圆分布；被杀成员为淡红色，停止成员为灰色；没有遮挡文字。静止截图只能确认造型/布局，运动与流动虚线由 CSS 动画规则及 reduced-motion 覆盖；工作时截图切换为琥珀色活动蜂。
- 容量卡、进度条、四个状态计数、五张名册卡（3+2 自适应网格）、模型省略、展开箭头与消息板工具栏/卡片/高亮 mention 均可见且无横向滚动。
- 消息板长文本、`@mention` 高亮、#seq、作者角色色、BRIEF 标签、时间、数字计数正常。截图中可见消息板顶部 #1–#3；旧测试板 22 条时看板停在顶部而非强制滚到底。我们未注入滚动或点击输入，因此跟随按钮的实际点击/滚动交互未做真机验证，仅实现并代码审查了逻辑。

### 7.3 真机动态刷新

1. 通过协调者工具 `swarm title` 将标题改为“DSH Swarm 看板验收”。约 1.2s 内截图头部标题已更新。
2. `swarm add ui-check` 启动真实子 Agent，任务为 `Start-Sleep -Seconds 12` 后回报、不写文件。添加后截图：标题保持，容量 **0/8 → 1/8**，绿色进度条出现，计数 **0 执行中 → 1 执行中**，名册新增 `ui-check` 卡显示 **执行中** 且左侧色条变深；未手动刷新页面。
3. worker 发帖 `#22 @coordinator [done] ui-check: …`；`swarm_wait since=21` 收到。截图中 `ui-check` 自动变 **已停止**，计数变 **1 已停止**，消息计数 **21/21 → 22/22**，同步时间更新，蜂群场景 `@ui-check` 从琥珀色变为灰色。证明执行/结算状态与消息头都在同源轮询下实时刷新。
4. 加入原创像素蜂群场景（`SwarmScene` + `PixelBee`）后，`client.js` 改动经 DSH Client 热更新出现在同一窗口；短暂重载后看板仍为活动标签，截图可见蜂群场景。再向已 stopped 的 `ui-check` 发第二轮 `Start-Sleep -Seconds 15` 任务：
   - 截图确认：`ui-check` 卡回到 **执行中**，容量1/8，计数1执行中，场景中其蜜蜂变为 **琥珀色**，与协调者之间虚线变为琥珀色流动线，其他已移除成员保持淡红，停止状态为灰。
   - 15 秒后 `swarm_wait since=23` 收到 `#24`；最终截图确认回到 **已停止**/灰色、容量0/8、消息计数 **24/24**。
5. 最终自动化：`node --test` 35/35 通过，其中新增 `test/ui-bridge.test.js` 5 项与 `test/client.test.js` 5 项。

### 7.4 v0.2 未做/限制

- 未在真实页面用鼠标逐项点击筛选/搜索/跟随/刷新：筛选搜索是纯函数并有单测，按钮注册/渲染可见；实时轮询、状态刷新与顶栏入口显示已真机确认。用户当时正在同一窗口输入排队消息，未主动注入鼠标键盘干扰。
- 未截图深色主题、极窄宽度、浮动/全屏状态；样式仅用已观察到的主题 token 与响应式布局（网格 auto-fit、百分比蜂群坐标、容器查询隐藏 header 文案），需要后续视觉检查。
- 看板只读，无 UI 内发送/中断/增删操作；没有 Antigravity 式任务分组/截图时间线/可编辑 Overview。
- 旧浏览器不支持 CSS `color-mix()` 时配色会退化；DSH Desktop 内置 Chromium 159 实测正常。
