# 验收记录 — DSH Swarm 0.1.0

日期：2026-12-24（Asia/Singapore）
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
node --test                                                                      # 25 tests, 25 pass, 0 fail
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
