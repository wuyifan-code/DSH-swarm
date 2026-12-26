# 验收记录 — DSH Swarm 0.1.0 → 0.5.1

日期：2026-12-24 至 2026-12-26（Asia/Singapore）
运行实例：DSH Desktop `0.4.0-alpha.1`（v0.1–v0.4）；`0.4.0-alpha.2`（v0.5），profile `desktop`
根会话：`session-<redacted>`
状态文件：`%USERPROFILE%\.dsh\storages\dsh-swarm\<session-hash>.json`

> **开源整理说明（2026-12-25）**：以下第 1–9 节保留开发与实机验收当时的历史日志；
> 0.1.0–0.3.0 时的包名/模块名 `@local/dsh-swarm` 与 0.3.0 时的 `dsh-swarm/board`
> 槽位 key 是历史标识，不是当前安装名。0.4.0 开源发布后包名与模块名统一为
> `dsh-plugin-swarm`，槽位 key 为 `dsh-plugin-swarm/board`；仓库根即插件包根，
> 不是原工作区的外层目录。公开版本已将本机用户目录、工作区绝对路径与会话/状态
> 文件名脱敏为占位符，不改变功能行为与日志中的 worker 验收结果。

## 1. 安装与装配

`plugin_manager install_bundle`，target `<workspace>\dsh-swarm`：

- `stage: enable`、`enabled: true`、`changed: true`
- **`application: applied`**
- `bundle: @local/dsh-swarm`、`version: 0.1.0`、`warnings: []`
- pnpm 输出：`+ @local/dsh-swarm 0.1.0 <- <workspace>\dsh-swarm`，退出码 0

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
Swarm "DSH Swarm live smoke test" — root session-<redacted>; board head #12.
Workers running: 0/8.
- @alpha (...) — killed last=completed
- @beta (...) — killed last=completed
```

`read_board since=9` 返回 #10 beta ack、#11 system alpha killed、#12 system beta killed。

磁盘核对 `<session-hash>.json`：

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

## 8. v0.3 蜂群优先重构（用户反馈后）

### 8.1 反馈与改版范围

用户评价 v0.2 截图：“首先你这个特别丑就不说了，然后你这个黑色图标还会和蜂群相互遮挡。既然是蜂群，那整个UI就应该以蜂群为核心，但你这个蜂群很明显只是一个添头”。接受反馈：不再微调旧布局，改为蜂群本体 UI，版本升至 `0.3.0`。

- 重写 `client.js` 的渲染、布局与全部样式（Host 快照协议不变）。
- 用 24×20 程序化像素蜂替换 10×8 平涂图形：立体明暗、条纹、眼白/腮红、触角、王冠、两套振翅帧、收翼闭眼睡姿；每名工蜂稳定映射 24 个色相之一，协调者为 72px 金冠蜂后、工蜂 48px。
- 删除旧“顶部蜂群装饰带 + 独立名册卡片 + 通用进度条”结构；主画布即名册、容量为蜂蜜六边格、日志头像复用发送者像素蜂。killed 默认退出画布，只留在「已移除 N」归档幽灵蜂。
- 画布固定、日志独立滚动，不再把蜂群滚走；画布下方内嵌工蜂档案，点击蜜蜂或归档幽灵蜂可看模型与 brief。
- 入口按钮改为小金色像素蜂；空/加载/错误态也都用蜂后像素画而不是通用图标。

### 8.2 自动化

`node --test`：**35/35 通过**。client 测试更新：中文字典键与占位符一致；`hashName/hueFor` 稳定且 alpha/beta 不再撞色；24 个色相 × 6 种姿态生成非空着色 `<path>`；蜂后含金色像素、工蜂无金冠；working 两帧不同、飞/落地不同；未知状态回退；最多 8 只选择优先级（working/starting 优先，旧 stopped 淘汰）；killed 不入环；环位边界；`queenStatus` 与 counts 联动；所有 `var(--dsw-*)` 仅使用允许的主题 token（修正了 `--dsw-hive-resting` 笔误为 `--dsh-hive-resting`）。ui-bridge/plugin/store 测试继续通过。

### 8.3 真机视觉与交互验收

在运行中的 DSH Desktop 0.4.0-alpha.1 右侧栏 `Swarm 看板` 标签（HMR 已更新到新版 client.js）上真机验证：

1. **初始休整态**：4 只 killed 测试蜂不再出现于画布；橙红色 `@ui-check` 落地收翼睡眠，带小 z，仍保留暖色；金冠蜂后居中落地。背景为暖蜜色六边形底纹、右上 8 个暗蜂巢格 `0/8`；无黑色方块、无重叠。画布下方提示与计数（0 执行中 / 0 空闲 / 1 休息中 / 4 已移除）、已移除归档按钮可见；日志显示 #22–#24，头像分别是对应橙蜂/金蜂后。
2. **多蜂工作态**：启动 5 个真实定时 worker `honey/violet/pixel/berry/mint`（各只运行 PowerShell Sleep 26–30 秒后通过 `post_message` 汇报，不改文件）。截图：粉 `mint`、青 `berry`、绿 `pixel`、紫 `violet`、黄 `honey` 五只工蜂振翅环绕金冠蜂后，顶部橙红 `ui-check` 仍睡；每只蜂下方有同色描边名字标签与状态点，彩色点状航迹从蜂后发散，无相互遮挡；HUD 五格蜜金点亮并显示 `5 / 8`；档案计数 `5 执行中 · 0 空闲 · 1 休息中 · 4 已移除`；日志 #27–#29 中协调者头像为金冠蜂后、每帖底色暖蜜。截图保存为新版 `docs/ui-board.png` 与 `docs/preview.png`。
3. **真实鼠标点击工蜂**：通过 CUA 点击画布上的粉色 `@mint`，出现粉色圆角选中描边；底部档案切换为粉色像素蜂小像、`@mint`、`休息中`、模型 `deepseek-v4.1-flash-1214`、可展开“查看完整 brief”和关闭按钮。截图保存 `docs/ui-profile.png`。这验证了蜂群→工蜂档案的真实交互链路。
4. **真实响应式观察**：点击时窗口右侧栏宽度约 612px（之前约 752px），在较窄栏中 6 只蜂、标签、航迹、档案仍无重叠/横向溢出；日志卡片自动换行。编辑前 752px 的活跃态截图与之后 612px 选中态截图共同覆盖两种实际宽度。
5. **完成态**：五只 worker 在 26–30 秒后分别送达 `[done]`，消息 #30–#34；最终截图与状态：六只工蜂全部 `stopped`（各自颜色保留、收翼闭眼睡着），蜂后也收翼，HUD `0/8` 全暗，档案默认汇总 `0 执行中 · 0 空闲 · 6 休息中 · 4 已移除`，日志 `34/34`。本轮结束后无运行中测试 worker。

### 8.4 v0.3 未做/仍存限制

- 只在当前浅色主题实测截图；深色主题、极窄/移动/浮动全屏未逐项截图。CSS 全部界面 chrome 使用已观察的 `--dsw-alias-*` token，像素蜂/蜂巢底纹/航迹是 artwork 的自有 HSL/RGB，背景用 `color-mix` 融入主题底色；仍需后续在深色下肉眼复核。
- 只做了真实鼠标点击选蜂验证；筛选/搜索/归档展开/关闭档案/跟随按钮点击未逐个真机点击（纯逻辑有单测）。右侧栏宽度改变引发文本重排时跟随可能自动暂停，可点跟随恢复。
- 主画布最多展示 8 只未移除工蜂（优先活跃，再补充最近 stopped）；更多历史 stopped 仍保存在板/快照中但不全部上画布。已移除只在归档幽灵蜂里。看板仍只读，不能从 UI 派活/中断/改模型。

## 9. v0.4 点击蜜蜂查看真实子智能体对话

### 9.1 实现与自动化

- 版本升至 `0.4.0`。Host 名册 `subagentMode` 由 provider 的 `continuable` 能力决定；默认 `spawn` 为 `continuable`。`buildSwarmSnapshot` 输出 `subagent_mode`，兼容旧成员 fallback `continuable`。
- Client 新增 `subagentChatAddress({parentSessionId, childSessionId, mode})` 与 `apply(ctx)` 注入的 `openConversation`：调用 `ctx.sidebarRight.openResource('dsh-resource://subagentchat/session/<child>?parent=<root>&mode=<mode>', { kind: 'subagentchat' })`，复用 DSH 自带子会话实时 Conversation。
- 点击画布工蜂调用 `openMemberChat`：记录选中（模块级 map 按会话记忆）并打开/聚焦该工蜂的 `Swarm worker: <name>` 对话标签；工蜂档案增加「查看实时对话」按钮。`starting` 无 child id 禁用；`killed` 只允许查看 brief，不打开/重开对话。不传 `preferNewPane`，避免窄栏被切成不可读窄面板。
- `node --test`：**35/35 通过**。新增断言：plugin 持久化的 `subagentMode === 'continuable'`；ui-bridge 输出 `subagent_mode`、legacy fallback 与 `unknown` 透传；client `body.meta.inject().openConversation` 调用 `openResource` 的精确地址/选项、非法 parent/child 不打开、mode 规范化与 URL 编码。字典中英文键与 `{name}` 占位符继续一致。

### 9.2 真机验收

1. `plugin_manager set_plugin`（include:dsh-swarm, enabled true）→ `application: applied`、无警告；Client HMR 更新。
2. 启动真实 worker `chat-demo`（`Get-ChildItem` → PowerShell `Start-Sleep -Seconds 25` → `post_message @coordinator [done]`，不写文件）。真实窗口首次点击验证（初版 `preferNewPane:true`）：右栏分成两栏，左栏蜂群中 `@chat-demo` 绿色高亮、档案显示「执行中」与「查看实时对话」，右栏窄面板实时显示 `收到任务`、`正在运行命令 · Wait…`、`深度求索中，用时25秒…`。证明打开的是真实运行状态，但 612px 总宽下 Chat 仅约238px，阅读体验差，故改为新标签全宽打开。
3. 改版后点击 `@chat-demo`：右栏保留 `Swarm 蜂群看板` 标签并新增活动标签 **`Swarm worker: chat-demo`**，整栏约515px 宽显示 DSH 原生会话：第一轮 `收到任务消息 12:33`、`已完成，用时36秒`、最终 `@coordinator [done] chat-demo: 实时对话查看验收完成。`，底部为原生输入框（continuable 工蜂可继续对话）。
4. 实时更新：`chat-demo` 第一轮结束后，通过 `post_message` 发第二轮（PowerShell Sleep 25 再回报）。打开的 `Swarm worker: chat-demo` 标签自动新增 `收到任务消息 12:35`、运行中 `正在运行命令 · Wait twenty-five seconds in PowerShell`、`深度求索中，用时3秒…` 及停止按钮。截图裁剪保存 `docs/worker-conversation.png`（515×792，完整右侧栏含两标签）。
5. 25 秒后同一标签继续自动出现 `已完成，用时31秒` 与第二轮最终回复 `@coordinator [done] chat-demo: 第二轮实时对话更新验收完成。`、用量/反馈按钮，无需切换或刷新。确认实时对话会随子会话日志更新。
6. 切回 `Swarm 蜂群看板` 标签：`@chat-demo` 回到彩色休息蜂姿态，日志计数更新到 `38/38`，#35 brief、#36 第一轮回报、#37 第二轮消息、#38 第二轮回报均出现，无运行中测试 worker。`docs/ui-profile.png` 更新为含「查看实时对话」按钮的选中态截图。
7. 选中记忆：通过模块级 `rememberedSelection` 记录，使切回蜂群时仍保持上次选中的蜜蜂与档案；HMR 会重置模块状态，属开发期预期。

### 9.3 仍有限制 / 未验证

- 自动测试不渲染真实 DOM/React；点击打开标签、实时运行/完成更新、切回蜂群均为真实 CUA 截图验收。`rememberedSelection` 的重挂载恢复由代码路径核对，未单独录制第二轮截图。
- 本次只在当前已登录 owner、默认 `spawn` continuable provider、浅色主题、右栏约515–612px 条件下验证；未实际发送 native Chat 输入框追加消息（仅确认输入框存在/可用与 DSH 原生 continuable 机制），未验证 killed 归档按钮禁用交互的鼠标点击（单测/代码路径）。
- 依赖内置 `dsh-client-ui-subagent`；若宿主 composition 禁用它，打开失败被 catch，仍可选择工蜂查看档案。
- DSH 原生对话和 swarm 日志是不同通道：native 输入框追加消息可能驱动工蜂继续工作，但看板日志只显示工蜂/协调者主动 `post_message` 的帖子。

## 10. 开源封装与本机迁移（v0.4.0，2026-12-25）

- 包名从 `@local/dsh-swarm` 改为公开包名 `dsh-plugin-swarm`；去掉 `private`，补上 MIT
  `license`、`author`、`repository`、`homepage`、`bugs`、`keywords`、`engines.node`。
  Client 的 `__ModuleLoader__` id 与右侧栏槽位 key 同步改为 `dsh-plugin-swarm` /
  `dsh-plugin-swarm/board`，Host 技能 provider 改为 `dsh-plugin-swarm`，`cordis.patch.yml`
  的模块名同步，entry id 仍为 `include:dsh-swarm`。
- 新增 `LICENSE`、`.gitignore`、`CHANGELOG.md`、`CONTRIBUTING.md` 与
  `.github/workflows/ci.yml`；CI 在 Ubuntu/Windows × Node 22/24 上执行语法检查、`npm test`
  与 `npm pack --dry-run`。
- 自动化：`node --test` → **35/35 通过**；`npm pack --dry-run` → 21 个文件，包名
  `dsh-plugin-swarm@0.4.0`，大小约 1.01 MB（解包约 1.18 MB）。
- 本机迁移：先用 `plugin_manager remove_bundle` 移除旧 `@local/dsh-swarm`（`application: applied`），
  再用 `install_bundle` 以本地路径安装新包 → `bundle: dsh-plugin-swarm`、
  `version: 0.4.0`、`application: applied`、`warnings: []`。DSH 插件列表确认
  `include:dsh-swarm` 的 `moduleName: dsh-plugin-swarm`、`enabled: true`、
  `fiberPhase: active`；profile 依赖只保留 `dsh-plugin-swarm: link:...`，旧链接 junction
  已移除且源目录保持不变。新会话可用工具目录中重新出现 `swarm` 技能。
- GitHub 公开仓库、标签和 Release 在提交后创建；npm 账号尚未登录，因此本版本只完成
  npm-ready 元数据与 tarball 预检，**未执行 npm publish**。

## 11. 右侧会话面板常驻蜂群分栏（v0.5.0，2026-12-26）

### 11.1 运行时与自动化

- `cordis_inspect(Runtime.getVersion)`：运行中的 DSH 为 **`0.4.0-alpha.2`**；检查
  `@deepseek-ai/dsh-client-ui-session-panel@0.4.0-alpha.2` 的 README、`slots.ts` 与在线
  `Slots.listSubTree()`，确认 `conversation.session.panel.section` 为原生的自定义分栏扩展点，
  dsh-context 等插件也通过它注册静态卡片。`engines.dsh` 提升至 `^0.4.0-alpha.2`。
- 版本升至 `0.5.0`。Client 增加 `SwarmPanelSection`（`id:'dsh-swarm', order:150`）并抽出
  `useSwarmSnapshot` 与 `panelViewState`；无 Host 工具/HTTP/存储格式改动，无新依赖。
- 自动化：`node --check index.js client.js src/tools.js src/ui-bridge.js` 通过；
  `node --test` → **36/36 通过**（新增分栏注册、注入、`panelViewState` 测试）。
- 验证时发现原有的并行写盘测试偶发 Windows `EPERM`：`openSync(lockPath,'wx')` 在另一进程的
  锁文件仍处于 delete-pending 时返回 `EPERM`。`store.js` 将 Windows 的这一瞬态错误也视为
  锁竞争，走原 deadline/stale 检查，而不是立即让写入失败；`test/store-process.test.js` 连续
  重跑 6 次均通过，随后全套测试连续通过。`CHANGELOG` 记录为 Fixed。
- `npm pack --dry-run`：`dsh-plugin-swarm@0.5.0`，**22 个文件**，约 1.16 MB（解包约 1.35 MB），
  包含 `LICENSE`、`CHANGELOG.md`、`CONTRIBUTING.md` 与 `docs/session-panel.png`。

### 11.2 真实 DSH Desktop 窗口验收

1. **装配与顺序**：编辑链接安装的 `client.js` 后 HMR 加载新模块；真实窗口中工作区会话的
   Chat 视图右侧 Session panel 出现 **Swarm 蜂群** 分栏，位于 dsh-context 的「上下文」卡片
   之后、内置「子智能体」列表之前；未出现第二份子智能体列表。截图
   `docs/session-panel.png`（316×534，真实窗口裁剪）显示上下文末尾、完整蜂群分栏与
   「子智能体 13」标题。
2. **真实 worker 实时联动**：已有 7 只休息工蜂 + 4 只归档蜂；调用
   `swarm add name:"panel-demo"` 启动真实 DSH worker（仅 PowerShell `Start-Sleep -Seconds 30`
   后 `post_message @coordinator [done]`，不写文件）。立即在面板看到第 8 只蜂出现，
   HUD `1 / 8` 亮一格、状态变为 `1 执行中 / 0 空闲 / ...`；约 30 秒后同一分栏自动变为
   `0 / 8`、`8 休息中`，所有 8 只蜂落地，
   完成通知和 #40 回报可见。截取活动态与完成态窗口截图（仅用于核对，未写入仓库）。
3. **8 蜂排版**：停靠态下 6 个常见名字与最长的 `@panel-demo` 均完整可读，无名字/蜂后/容量
   徽章互相遮挡；初版标签 `max-width:62px` 会截断 `@panel-demo`，调整为 74px 并略缩字号与
   内边距后复查，完整显示且与 `@chat-demo`、`@ui-check`、`@honey` 等仍不相碰。
4. **点击工蜂**：在分栏直接点击 `@chat-demo`，右侧栏打开真实
   `Swarm worker: chat-demo` 原生子会话标签，显示已完成的两轮任务与用量；关闭该标签回到
   面板，显示与计数正常。点面板「打开完整看板」打开并聚焦完整 `Swarm 蜂群看板` 标签，
   8 只蜂与日志 #36–#40 完整显示；右上 X 关闭后回到 Session panel。
5. **280px 浮层态**：打开完整看板使右侧栏占位后，点击会话标题栏的会话面板开关，面板以
   280px 浮层显示在正文上方；滚动到 Swarm 分栏，8 只蜂、名字、计数与「打开完整看板」
   全部可读，无横向裁切或溢出。按 Escape 关闭浮层，重新打开完整看板正常。
6. **空蜂群态**：切换到无 swarm 的真实会话「你好」的 Chat 视图；右侧 Session panel 中
   Swarm 分栏显示休息蜂后、“这里还没有蜂群”、“还没有蜂群。用 swarm 技能开始协作。”与
   「打开完整看板」，为轻量提示卡而非大块空白；切回工作区会话后原 8 只蜂仍实时恢复。
   测试结束后无运行中测试 worker（`panel-demo` 已 stopped）。

### 11.3 边界与未验证

- 仅验证当前浅色主题；紧凑分栏沿用 `--dsw-alias-*` token，深色主题仍沿用原界面待人工验收项，
  本轮未单独截图。`prefers-reduced-motion` 对面板子树的禁用规则由代码/样式核对，未强制切换
  系统偏好录制动画对比。按钮均为原生 `<button>` 并有 `aria-label`/`title` 与 focus-visible，
  未逐键遍历全部 8 个蜂按钮的 Tab 顺序。
- 空态/错误态中，空态在真实无 swarm 会话验收；加载/首次错误/重试与旧快照离线提示由
  `panelViewState` 单测和代码路径覆盖，未制造真实网络中断截图。`starting` 禁用与 `killed`
  仅归档的行为沿用既有测试与逻辑，不重新启动 killed 子会话验证。
- Session panel 属于 DSH 内置组件；若其他 profile 不加载它，`ctx.slots.inject` 不会注册
  分栏，但标题按钮与完整看板仍可用。该限制写入 README。

### 11.4 验收后细节打磨

- 用户圈出分栏里的「DSH Swarm 看板验收 · 实时同步」并明确要求“这一排字不要了”。已删除
  `SwarmPanelSection` 的 `dsh-hive-panel__meta`（看板标题 + 实时同步），同时移除不再使用的
  面板专属 `.dsh-hive-panel__meta` / `__name` / live 样式；完整看板的标题与实时状态保留。
- 真实 DSH 窗口热更新后确认：DSH 原生分栏标题「Swarm 蜂群」下面直接就是紧凑蜂群画布，
  布局更紧凑，8 只蜂、容量、计数与「打开完整看板」保持正常；`docs/session-panel.png`
  已替换为无重复行版本。`node --test` 仍为 **36/36 通过**。此打磨作为 **v0.5.1** 补丁发布。
