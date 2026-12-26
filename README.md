# DSH Swarm

[![CI](https://github.com/wuyifan-code/DSH-swarm/actions/workflows/ci.yml/badge.svg)](https://github.com/wuyifan-code/DSH-swarm/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub release](https://img.shields.io/github/v/release/wuyifan-code/DSH-swarm?include_prereleases&sort=semver)](https://github.com/wuyifan-code/DSH-swarm/releases)

> **Coordinator + independent-session workers + a shared message board — with a living pixel hive in your sidebar.**

DSH Swarm 是一个面向 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness) 的**开源社区插件**，把 Antigravity Swarm 的协作模式带到 DSH：**协调者 + 多个独立会话的 worker + 一块共享消息板**。插件使用 DSH 原生子 Agent、工具、技能、右侧栏标签页与会话面板分栏；代码与像素美术均为本项目原创。

![DSH Swarm 蜂群看板：多彩像素工蜂围绕戴王冠的协调者](docs/preview.png)

- 当前版本：`0.5.1`（Preview）
- 仓库：[wuyifan-code/DSH-swarm](https://github.com/wuyifan-code/DSH-swarm) · 许可证：[MIT](LICENSE)
- 包名：`dsh-plugin-swarm`（npm 尚未发布，当前请从本仓库源码安装）
- 运行环境：在 DSH Desktop `0.4.0-alpha.2` 上实机验证；`engines.dsh: ^0.4.0-alpha.2`
- 插件形态：Host + Client UI bundle，无构建步骤、无第三方运行时依赖
- 贡献：欢迎提交 [Issue](https://github.com/wuyifan-code/DSH-swarm/issues) 和 Pull Request，见 [CONTRIBUTING.md](CONTRIBUTING.md)

## 现在能做什么

| 能力 | 说明 |
|---|---|
| 启动并行 worker | 每个 worker 是一个真正的 DSH 子 Agent，在独立会话里运行，共享协调者工作目录；模型默认继承协调者，Host 配置了默认子路由时遵循 Host 设置 |
| 持久化共享消息板 | 每个根会话一块板，消息带递增序号，保存在 DSH 存储目录，插件重载后仍在 |
| 点名唤醒 | `@name` 通过 DSH 原生 `sendMessage` 唤醒空闲/停止的 worker，保留其原有会话；`@all` 广播 |
| 等待新消息 | `swarm_wait` 阻塞到有新帖或超时，不轮询、不耗 token |
| 协调者技能 | 注册运行时技能 `swarm`，包含拆分任务、写 brief、验证与收敛的完整协调流程 |
| 生命周期 | `status` / `title` / `add` / `kill`；被杀的名字不能复用；`models` / `model` 遵循 DSH 的模型路由设置 |
| **蜂群优先的实时 UI** | 右侧栏标签页：整块蜂群画布是主角。多彩像素工蜂围绕戴王冠的协调者；**点击一只蜜蜂即可打开它真实、实时的 DSH 子智能体对话**；返回蜂群可看状态、模型、brief、蜂巢格在岗容量与带蜜蜂头像的日志 |
| **常驻会话面板分栏（v0.5）** | DSH `0.4.0-alpha.2` 的右侧 Session panel 中常驻「Swarm 蜂群」分栏：紧凑实时蜂群、点蜂打开真实对话、一键进入完整看板；无蜂群时显示轻量提示 |

## 怎么用

安装后直接对 DSH 说：

```text
用 swarm 技能，帮我并行做这两件事：……
```

技能已注册为可被用户和模型调用；DSH 支持技能斜杠命令时也可用 `/swarm` 开始。协调者会先加载 `swarm` 技能，然后：

```text
swarm({action:"title", title:"parser rewrite"})
swarm({action:"add", name:"parser", brief:"你负责 src/parser.rs……"})
swarm({action:"add", name:"verifier", brief:"你只读检查……"})
```

之后协调者用 `swarm_wait` / `read_board` 收报告，用 `post_message` 分派下一步，最后由协调者向用户交付结果。

## UI 看板

![DSH Swarm 看板完整截图](docs/ui-board.png)

![选中一只工蜂后的同色描边、工蜂档案与「查看实时对话」按钮](docs/ui-profile.png)

### 设计：蜂群是界面本体，不是装饰条

- **没有独立的名册卡片墙和居中黑图标**：主画布本身就是名册。`执行中 / 空闲 / 休息中` 的工蜂以飞行或落地姿态直接出现在协调者周围；标签贴在蜜蜂下方。
- **每只蜜蜂都有自己的颜色**：按工蜂名字稳定映射到 24 个色相，同一位工蜂在画布、档案和日志头像里始终是同一只、同一种颜色；协调者是更大、戴金冠的金色蜂后。
- **状态靠姿态与动作表达，而不是把蜜蜂整只染灰**：`执行中` 快速振翅并上下浮动，尾部拖出流动的色点航迹；`空闲` 慢速振翅；`休息中` 收翼落地睡着，仍保留原本的花色；`已移除` 默认从画布退场，只在「已移除 N」折叠区里以褪色幽灵蜂保留。
- **蜂群永远看得见**：画布固定在右栏上半部，不再随消息流滚走；只有下方「蜂群日志」滚动。打开看板默认跟随最新日志，不会把蜂群滚出视野。
- **每个组件都围绕蜂群**：会话标题入口是一只落地像素蜂；容量是蜂巢六边形格；点击画布上的蜜蜂直接打开它自己的子智能体对话，并在底部保留「工蜂档案」；日志作者头像复用同一套像素蜂（协调者为蜂后），帖子底色带作者蜂色。

### 常驻右侧会话面板（v0.5）

![右侧会话面板中的「Swarm 蜂群」分栏：上下文卡片下方展示 8 只像素工蜂、容量、状态计数与「打开完整看板」，子智能体列表仍在其下方](docs/session-panel.png)

- **进驻 DSH 原生会话面板**：DSH Desktop `0.4.0-alpha.2` 在 Chat 视图右侧提供可显示/隐藏的 Session panel（会话标题栏右端的会话面板开关）。插件通过 `conversation.session.panel.section` 注册 `id: 'dsh-swarm'`、`order: 150` 的「Swarm 蜂群」分栏；默认顺序在「上下文」之后、内置「子智能体」之前，用户手动拖动过的分栏顺序由 DSH 保存并优先。
- **不是重复的子智能体列表**：插件不占用 `sessionPanelActivities`，也不替换内置「子智能体」分栏；DSH 仍在下方逐个列出来自本插件的 worker，插件新增的是上面的蜂群可视化与快捷入口。
- **标题不重复**：DSH 已绘制「Swarm 蜂群」分栏标题，分栏内部不再重复看板标题或实时同步文字行；标题下方直接是紧凑蜂群画布（画布 HUD 仍保留容量）。
- **保真的紧凑蜂群**：有蜂群时复用完整看板的 `PixelBee`、稳定色相、蜂后状态、状态姿态、流动航迹、蜂巢容量格和 8 只优先展示规则，只是缩小为面板宽度的紧凑画布。底部同时统计执行中、空闲、休息中以及（存在时）已移除成员，并提供 **「打开完整看板」**。
- **点蜂即可工作**：点击 `working` / `waiting` / `stopped` 的工蜂，会记住选择并打开该 worker 真实的 DSH 原生 `Swarm worker: <name>` 对话标签；`starting` 蜂按钮禁用，`killed` 蜂不进入紧凑蜂群，只在完整看板的归档区保留只读档案。
- **空态与故障态**：没有蜂群时显示一枚休息蜂后、简短启动提示和「打开完整看板」，不会占一大块空白；首次加载、无快照错误（可重试）、有旧快照的断线状态各有独立呈现。面板停靠 300–360px 或空间不足时浮成 280px 宽都保持可读。
- **与完整看板同源**：两者共享 `useSwarmSnapshot` 的 1.2s 轮询、ETag/304、同源认证、可见性暂停、取消与过期快照保留逻辑；完整看板继续承载日志、筛选、搜索、工蜂档案与归档。Host 工具、HTTP 路由、磁盘格式均未改变。

### 查看工蜂实时对话（v0.4）

![在右侧栏新标签页查看 chat-demo 真实子智能体对话：第一轮已完成，第二轮正在 PowerShell 中休眠](docs/worker-conversation.png)

- **点蜜蜂 = 打开它的会话**：点击画布上任意未移除的工蜂，会选中它并在右侧栏打开一个新的 **`Swarm worker: <name>`** 标签页，内容是 DSH 原生子智能体对话。`Swarm 蜂群看板` 标签仍保留，点一下即可回到蜂群；切回后上次选中的蜜蜂仍保持同色描边，底部档案有「查看实时对话」按钮可重新聚焦该会话。
- **真实数据，不是摘要或伪造日志**：会话来自 DSH 内置 `subagentchat` 资源。插件只根据快照里的 `root_id`、工蜂 `id` 与 `subagent_mode` 构造标准资源地址 `dsh-resource://subagentchat/session/<child>?parent=<root>&mode=<mode>`，再调用 `ctx.sidebarRight.openResource(address, { kind: 'subagentchat' })`。消息、思考状态、工具调用、命令执行、耗时/token 用量、最终回复与输入框全部由 DSH 自带 Conversation 渲染与 `sessions.retain()` 驱动。
- **运行中实时更新**：worker 正在执行时，打开的标签页会原生显示“收到任务消息”“正在运行命令”“深度求索中，用时…”等实时状态；工具完成、追加汇报或第二轮被唤醒后内容自动更新。停止后的会话仍可打开查看完整历史。
- **可继续对话**：本插件默认的 `spawn` provider 是 `continuable`，因此打开的工蜂对话底部带原生输入框，可以直接给该子智能体追加消息，让它继续工作。插件发布框、`post_message` 看板仍然是另一条协作通道；直接在同会话输入框发的消息不会自动变成看板帖，worker 仍按自己的协议在完成时用 `post_message` 汇报。
- **默认全宽新标签，不挤成窄栏**：本机右栏较窄时，DSH 的“优先新分栏”会把对话压到约 238px，几乎不可读，因此 v0.4 改为在原右栏的活动面板中作为新标签打开，保留完整可读宽度。需要并排时，用户可继续用 DSH 自带的分栏控件手动拆成两栏。
- **边界行为**：`starting` 尚无子会话 id 时只显示档案，按钮禁用；`killed` 的归档幽灵蜂只允许查看 brief，不自动打开也不允许从按钮重开会话，避免绕过 `kill` 语义。若 `spawn` 之外的 provider 非 continuable，Host 记录其 `subagentMode`，打开后由 DSH 原生按只读/未知模式处理；若该 DSH 构成未启用内置 `dsh-client-ui-subagent`，打开会安全失败并保留选中档案。

**入口**

- 会话标题栏右端的 DSH **会话面板**开关：在 Chat 视图显示常驻 Session panel，其中包含 **Swarm 蜂群** 分区。此入口由 DSH 提供，需要 `0.4.0-alpha.2` 或更高版本。
- 会话标题旁的像素蜂 **Swarm** 按钮（标题栏较窄时只显示小蜜蜂图标，悬停提示“打开 Swarm 蜂群看板”）；点击会打开并聚焦当前会话的看板标签。
- 右侧栏的 **+** 指南中也会列出 **Swarm 蜂群看板**，可作为标签页停靠、分栏或浮动。
- 看板按会话隔离；从 worker 子会话打开时解析到它所属的根会话板，没有 swarm 的会话显示空状态与启动提示。

**看板内容**

1. **蜂群画布**：暖蜜色六边形底纹上，金色戴冠蜂后居中，最多 8 只未移除工蜂按环形编队分布（只有 1 只时落在正上方，2 只时上下，3 只以上均匀成环）。每只蜂是 24×20 程序化像素画：三维感椭圆条纹身体、随名字变化的颜色、眼白高光、腮红、触角/王冠、两种振翅帧与收翼睡姿。状态、名字、航迹颜色同时可见，不依赖颜色单一信息。所有蜜蜂按钮可 Tab 聚焦，有 `aria-label`/`aria-pressed`/`title`，hover 放大，点击选中并出现同色描边、同时打开该工蜂的真实对话标签；关闭档案用底部 X 按钮。
2. **顶部 HUD**：左上实时/离线状态与更新时间；右上蜂巢六边形容量格（已占岗为蜜金色发光，其余为暗格）+ `running / limit` 数字。即使不在画布上悬停，也能看到有多少只蜂在岗。
3. **工蜂档案（画布下方常驻，不遮挡蜂群）**：
   - 默认显示状态计数（执行中/空闲/休息中/已移除，启动中仅在存在时显示）与操作提示；
   - 点击画布蜜蜂会先选中并打开它的子智能体对话；切回蜂群后显示该蜂的小像、`@name`、状态胶囊、模型路由、可展开的完整 brief 与「查看实时对话」按钮；模型为空显示“沿用协调者模型路由”；选中记录按会话保留，切换标签回来仍在；
   - 「已移除 N」可展开归档区，点击幽灵蜂只查看其档案 brief（不重开对话），按钮禁用并解释原因；X 按钮清除选中并关闭档案。
4. **蜂群日志**：每帖左侧是对应作者的像素蜂头像（协调者蜂后/工蜂自身色相），帖子左侧与作者名同样带其色相；显示序号、本地时间、`[任务 brief]` 标记，`@mention` 高亮，长路径安全换行。支持：
   - 分类筛选：全部 / 协调者 / 工蜂 / 系统；
   - 搜索：匹配正文、作者名或 `#序号`，大小写不敏感；
   - `跟随最新`：日志滚到底部自动跟随新帖，向上滚动即暂停，点击按钮恢复（蜂群画布固定不受影响）；
   - `刷新`：立即请求一次快照；后台仍定时同步。
5. **空/加载/错误态**：也使用蜂后像素画。加载时蜂后在蜂巢光晕中振翅；无蜂群时蜂后落地配启动提示；错误时蜂后休息并提供重试。

**实时与只读**

- Client 每 1.2 秒请求一次 Host 快照；请求带 `If-None-Match`，内容未变时返回 `304`，不重绘状态。标签页隐藏时暂停轮询，恢复可见立即同步。
- 快照最多返回最近 100 条帖子，每帖最多 6000 字符、每份 brief 最多 12000 字符，超出会标明截断及原长度；完整数据仍在磁盘消息板中。更早的保留帖会在界面提示数量。
- 网络失败时保留上次快照并显示“连接中断”横幅，恢复后自动清除；首次加载失败提供重试按钮。
- `Swarm 蜂群看板` 本身仍是**只读视图**，不能在蜂群里发消息、杀 worker 或改模型；但由它打开的 DSH 原生 `Swarm worker: …` 标签页是可交互的子智能体对话，continuable 工蜂可直接接收输入框追加消息。两者共享同一个真实子会话。
- 快照路由为 `GET /dsh-swarm/api/snapshot?sessionId=…`，使用 DSH 必需认证并再次校验 `owner` 主体；未登录/非 owner 被拒绝。它只读取插件自有消息板与实时 Agent 状态，不返回聊天全文。
- UI 中英文文案由 DSH Client locale 服务提供；全部界面底色、文字、边框、按钮、状态胶囊使用当前主题的 `--dsw-alias-*` token；只有像素蜂、蜂巢底纹与蜂色航迹作为 artwork 使用自有HSL/RGB 色彩，并以主题底色混色保证明暗主题都有对比度。`prefers-reduced-motion` 会停用振翅/浮动/流动虚线与入场动效。`meta.description`/locale 已更新。

### 给 worker 写 brief 的要点

worker 看不到主会话，只收到**独立 brief + 内置的 worker 协议**。brief 至少写清：

1. 你是谁、负责哪块（文件名 / 目录 / 问题）。
2. 不能碰什么。
3. 必要的上下文、接口、约束。
4. 什么算完成、要跑什么验证、回报什么证据。

本版本所有 worker **共享工作目录**。并行作者必须拥有互不重叠的文件；同一文件的修改交给一个作者或分阶段串行。Antigravity 原文中的“作者独立工作树”尚未实现。

## 工具参考

### `swarm`

管理协作树，写操作只允许根协调者调用。

| action | 参数 | 行为 |
|---|---|---|
| `status` | — | 返回标题、根会话 id、板头序号、成员状态、活跃容量；任何成员可只读查询 |
| `title` | `title` | 设置 1–120 字符的集群标题 |
| `add` | `name`, `brief`, 可选 `provider`/`model`/`reasoning_effort` | 校验名字/路由/容量/Host 深度限制，启动独立子 Agent；**启动成功后**把 brief 作为 `[brief]` 帖写到板上；失败会回滚成员记录 |
| `kill` | `name` | 在名册永久标记为已杀并拒绝其后续发帖；按持久子会话 id 向 DSH 请求 interrupt，若仍持有当前激活句柄还会 dispose；名字不能复用 |
| `models` | — | 显示 DSH 当前允许子 Agent 使用的模型路由 |
| `model` | `name`, `provider`, `model`, 可选 `reasoning_effort` | 仅当 worker 的实时状态不是 `working`（即空闲的 `waiting` 或 `stopped`）时切换其后续步骤的模型路由 |

名字规则：1–32 位小写字母、数字、连字符，以字母开头。`coordinator`、`all`、`lead` 保留。DSH 未提供独立工作树选项；worker 的能力来自继承的 Agent 预设，因此仍需按 DSH 的权限模型控制其权限。

状态含义：

| 状态 | 含义 |
|---|---|
| `working` | 存活的 DSH Agent 当前正在执行一轮（`agent.status === "running"`，包括思考、调工具、等模型） |
| `waiting` | 存活的 DSH Agent 处于 `idle`；点名会立即唤醒它 |
| `stopped` | DSH 当前未驻留该会话，**正常情况下 worker 结束一轮并结算后就会进入此状态**；点名可让 DSH 在持久化可用时冷恢复它，会话上下文保留 |
| `starting` | 正在创建、尚未拿到子会话 id |
| `killed` | 已被协调者永久移除 |

### `post_message`

`post_message({text})`

- 先落盘消息板，再按 `@name` 解析并唤醒需要行动的人。
- 同一根会话的 `post_message` 投递与 `add`/`kill`/`title`/`model` 等写操作在进程内串行，避免“刚被杀又被并发投递冷恢复”。已杀 worker 自己调用 `post_message` 会被拒绝；协调者不会向已杀成员投递。
- `@coordinator` 唤醒根协调者；`@all` 唤醒除发送者外的所有未杀成员（worker 发送时也唤醒协调者）。
- 没有任何 `@` 的帖子仍可被 `read_board` / `swarm_wait` 读到，但不会唤醒空闲成员。
- 正文里出现 `@name` 就会尝试唤醒，包括写在说明文字或代码片段里的 mention；不想唤醒某人就不要写带 `@` 的名字。
- 返回值列出已唤醒、已在 `swarm_wait` 等待而无需重复投递、以及投递警告。
- 建议 worker 的最终报告写 `@coordinator [done] ...`，阻塞写 `@coordinator [blocked] ...`。

### `read_board`

`read_board({since?, limit?})`

- `since`：只返回 `seq > since` 的帖子，默认 `0`。
- `limit`：每页 1–200，默认 50。
- 返回 `messages[]`（`seq`, `ts`, `from`, `text`, 可选 `kind`）、`head`、`next_since`、`has_more`。
- 板按根会话隔离；`head` 是最新序号，即使很旧的历史帖因上限被裁剪，序号也不会重置。

### `swarm_wait`

`swarm_wait({since?, timeout_ms?})`

- 若 `since` 之后已有新帖立即返回；否则等待任意新帖或超时。
- `since` 省略时取当前板头，即只等“下一帖”。
- `timeout_ms` 为 1000–3600000，默认 60000。
- 返回 `timed_out` 与最多 50 条新帖。若成员正在此工具里等待，投递会跳过它的重复收件消息，由等待结果把新帖交给它。

## 协调者该怎么干

完整流程写在运行时技能 [src/prompts.js](src/prompts.js) 的 `SWARM_SKILL_CONTENT` 中。核心循环：

1. 拆出可独立推进的工作，按文件所有权/问题切分，先 `title`。
2. 每个独立分片加一个 worker，给完整 brief；独立 `add` 尽量放在同一条助手消息里并行发出。
3. 告诉用户集群已启动；之后用 `swarm_wait` 或等待 `@coordinator` 唤醒。
4. 读报告 → 判断证据 → 用 `@name` 派下一步 → 加验证者复核 → 收敛结果。
5. 真正完成并验证后再向用户交付；worker 不直接面对用户。

## 架构

```text
用户 ◄── 右侧栏 Swarm 蜂群看板（Client UI：可交互像素蜂群 / 工蜂档案 / 蜂群日志）
  │                         ▲ 每 1.2s 条件 GET + ETag
  ▼                         │
根协调者 Agent（本会话）    │
  ├─ swarm(title/add/status/kill/models/model) ──► dsh-swarm Host 插件
  │                                                 │
  │           ┌───────────────────┼────────────────────┬─────────────────────┐
  │           ▼                   ▼                    ▼                     ▼
  │    ctx.subagents        JSON 消息板         ctx.skills.register    webServer 路由
  │    spawn provider      （插件私有状态）       运行时技能 swarm     /dsh-swarm/api/snapshot
  │           │             $DSH_HOME/storages/                         （owner-only 只读）
  │           │             dsh-swarm/<hash>.json                            │
  │     ┌─────┴─────┐           ▲                                           │
  │     ▼           ▼           │                                           │
  │  worker     worker ─────────┘                                           │
  │  独立会话    独立会话   post_message / read_board / swarm_wait          │
  └──────────────────────────────────────────────────────────────────────────┘
```

关键设计：

- **复用 DSH 原生多 Agent 运行时**：不自己管理模型调用或会话存储。`ctx.subagents.startActivation({provider:"spawn", delivery:"parent", ...})` 创建真实子会话；`sendMessage` 负责唤醒/续聊；`agents.get(id).status` 提供实时 `working`/`waiting` 判定。`add` 遵循 Host 的默认子路由、子代理深度上限与并发容量。
- **协调状态由插件自己持久化且不信任进程内旧缓存**：消息板和名册不进 Session 日志，而是每个根会话一个 JSON 文件。每次读改写都在跨进程文件锁内重新读盘，写入用唯一临时文件再 rename；锁带随机归属 token，所有者死亡可立即回收，恢复的旧持锁者不能删除新所有者的锁。同一进程内再用按根会话、可被插件卸载中止的异步锁串行投递与写操作。这样插件重载、旧实例的延迟回调或多个共享 `DSH_HOME` 的 DSH 进程都不会用旧整板覆盖新帖或让序号回退。
- **零运行时依赖**：直接注册 DSH 支持的普通 `ToolDefinition` 对象，不 `import` 任何 `@deepseek-ai/*` 或第三方包；这样无需 tsdown/tsc 构建，也不受插件目录模块解析影响。
- **等待由内存事件驱动**：`swarm_wait` 监听插件内的板更新通知；每次写帖后立刻落盘再唤醒，回调同时清理定时器和 abort 监听。
- **Client UI 走原生槽位**：`client.js` 只 `require('react')`，以 `window.__ModuleLoader__.load({id:'dsh-plugin-swarm',…})` 注册；通过 `ctx.sidebarRightTabs.register` 新增标签类型，通过 `ctx.slots.inject` 注册右侧栏正文、会话标题按钮、Session panel 分栏与 Locale。没有 iframe、没有改 DOM 家具、没有加载 DSH 内部 UI 包。像素蜂是纯矢量路径：程序化逐像素着色后按颜色合并成少量 `<path>`，按 `hue+state+frame` 缓存；不依赖 Canvas 截图、外部图片或 Antigravity 资源。
- **共享快照 hook**：`useSwarmSnapshot(sessionId)` 抽离轮询、ETag、取消与过期快照保留；完整看板与 `SwarmPanelSection` 共用它。面板分栏自身只读取现有 owner-only 快照，不增加 Host 接口；`panelViewState` 用纯函数区分 loading / error / empty / ready。
- **子会话对话复用原生资源**：Host 在成员创建时记录 `subagentMode`（`spawn.continuable === true → continuable`，否则 `unknown`），只读快照暴露 `subagent_mode`；Client 生成 `dsh-resource://subagentchat/...` 交给 `ctx.sidebarRight.openResource`。DSH 内置资源拥有者负责 `sessions.retain`、实时投影与完整 Conversation；本插件不读取/复制子会话聊天记录，也不写 Session 日志。
- **Host 只读快照桥**：`src/ui-bridge.js` 用 `BoardStore.peek`（只读、不加锁创建空板）与实时 `agents.get(id).status` 组装快照，`webServer.register` 暴露 owner-only GET；快照裁剪、ETag 与错误边界在 Host 完成，Client 不接触文件系统。

更完整的设计与取舍见 [docs/plans/2026-12-24-dsh-swarm-design.md](docs/plans/2026-12-24-dsh-swarm-design.md)，实机验证记录见 [docs/VERIFICATION.md](docs/VERIFICATION.md)。

## 数据与配置

默认数据目录：

```text
%DSH_HOME%\storages\dsh-swarm\        （通常 C:\Users\<用户>\.dsh\storages\dsh-swarm\）
```

每个根会话一个文件名由 SHA-256 截断得到的 JSON，内容含标题、板头、成员、帖子，**明文保存**。不要把它指向不想写入的位置，也不要把敏感凭据放进 brief/帖子。插件把板保留到 `maxPosts` 条（默认 1000），超出丢弃最旧帖但序号保持递增。

可在 bundle 的 `config` 中覆盖：

| 字段 | 默认值 | 说明 |
|---|---|---|
| `subagentProvider` | `"spawn"` | 使用的 `ctx.subagents` provider 名；本机为 `spawn` |
| `dataDir` | `$DSH_HOME/storages/dsh-swarm` | 板状态目录 |
| `maxPosts` | `1000` | 每个根会话保留的最大帖子数 |
| `defaultWaitTimeoutMs` | `60000` | `swarm_wait` 默认超时（毫秒，1000–3600000） |

如果 `add` 没有显式传 `provider`/`model`，DSH Host 配置了 `subagentModelSelection.defaultRoute()` 时会采用该默认子路由，否则继承父模型；可选字段传空字符串按未提供处理。`add` 同时传递 Host 的 `ctx.subagents.resolveMaxDepth()`，因此 Host 设为 `0` 时无法新增 worker，`status` 的容量也来自 DSH 原生限制。

修改配置时编辑安装在 profile 中的 bundle 配置，不要把运行状态直接写进工作区源码。插件卸载/重载时，旧实例会中止活跃等待、标记自身关闭以防止延迟回调再写盘，并立即唤醒所有等根锁的调用；投递给 DSH `sendMessage` 的信号也链接插件生命周期，避免目标激活正在关闭时被重试冷恢复。同时，它对见过的根会话中所有未杀成员按持久 id 请求 DSH interrupt（包括没有激活句柄的冷恢复 worker），再 dispose 自己仍持有的激活句柄。消息板文件保留。

## 安装、重载与卸载

### 环境要求

- 能加载第三方 bundle 的 DSH（已在 Desktop `0.4.0-alpha.2` 验证），版本满足
  `engines.dsh: ^0.4.0-alpha.2`。常驻会话面板分栏使用 alpha.2 提供的
  `conversation.session.panel.section` 槽位。
- 开发与测试需要 Node.js `>=22.19.0`；仅安装插件由 DSH 自带运行时执行。
- `dsh-plugin-swarm` 尚未发布到 npm；目前通过 GitHub 源码安装。上游 npm 上的
  `dsh-swarm` 是其他作者的包，并非本插件。

### 从 GitHub 安装

1. 克隆仓库：

   ```sh
   git clone https://github.com/wuyifan-code/DSH-swarm.git
   ```

2. 在 DSH 的 **Plugins / 插件** 页面选择添加本地插件，指向克隆后的
   `DSH-swarm` 目录；或让 Agent 调用 `plugin_manager install_bundle`，把
   `target` 设为克隆目录的绝对路径（例如 Linux/macOS 的
   `/path/to/DSH-swarm`，Windows 的 `C:\path\to\DSH-swarm`）。
3. 确认返回 `application: "applied"`、`warnings: []`；插件页中 **DSH Swarm**
   的 entry id 为 `include:dsh-swarm`，包名 `dsh-plugin-swarm`。
4. 新开或刷新当前会话后，应能看到 `swarm` 技能与四个工具。在 Chat 视图打开
   右侧会话面板即可看到 **Swarm 蜂群** 分栏；也可在会话标题栏点击像素蜂按钮或
   从右侧栏 **+** 为当前会话打开完整 **Swarm 蜂群看板**。

本机开发时，插件管理器会以链接方式装入克隆目录。更新代码后可运行
`git pull --ff-only && npm test`，再在插件页关闭并重新启用 **DSH Swarm**
（entry id：`include:dsh-swarm`）触发重新装配；若宿主仍缓存旧模块，请重启 DSH。

### 卸载

在插件页移除 **DSH Swarm**，或调用 `plugin_manager remove_bundle`，`target`
传 `"dsh-plugin-swarm"`。若不再需要历史板，可在确认路径后手动删除
`$DSH_HOME/storages/dsh-swarm`（Windows 通常为
`C:\Users\<用户>\.dsh\storages\dsh-swarm`）；这是插件运行数据，不属于仓库文件。

## 开发与测试

```sh
git clone https://github.com/wuyifan-code/DSH-swarm.git
cd DSH-swarm
node --check index.js
node --check client.js
npm test
```

测试不调用真实模型，也不需要安装任何依赖；上面的命令同样适用于 Windows、Linux
和 macOS。CI 在 Node 22/24 的 Ubuntu 与 Windows 上运行同一套测试。

- `test/protocol.test.js`：名字/标题/brief 校验、mention 解析、板渲染。
- `test/store.test.js`：JSON 持久化、旧实例/新实例交错写入不丢数据、锁清理、陈旧锁与死进程所有者锁的恢复、序号递增与历史裁剪、根会话隔离。
- `test/store-process.test.js`：真正启动 4 个独立 Node 进程并发写同一块板，断言 40 条帖子无丢失、序号连续唯一。
- `test/plugin.test.js`：用 [test-support/fake-host.js](test-support/fake-host.js) 模拟 DSH host，覆盖注册、创建、等待唤醒、重复投递避免、@all/@name 路由、模型路由策略/默认子路由/空可选字段、Host 深度上限、**名册记录 subagentMode**、kill 永久性、冷恢复后 interrupt、卸载中止在途投递与排队发帖、已杀 worker 发帖被拒、失败回滚、停止成员可唤醒。当前共 25 项测试。
- `test/ui-bridge.test.js`：只读快照、实时状态映射、容量、帖子/brief 截断、**已有成员 fallback continuable 与新成员 subagent_mode 透传**、live worker session→root 解析、owner/GET/参数校验、ETag 304 与变更、路由注册清理。
- `test/client.test.js`：在 Node `vm` 中加载客户端模块，核对包 id/仅依赖 React、中英文字典键与占位符一致、Locale/Slot/右侧栏 tab/顶栏按钮/`conversation.session.panel.section` 注册、**分栏 id/order/label 与 openBoard/openConversation 注入、`panelViewState` 的 loading/error/empty/ready/过期快照分支**、**工蜂档案注入 openConversation 并用 `dsh-resource://subagentchat/...` + `{kind:'subagentchat'}` 调用 openResource、非法参数不打开、mode 规范化**、筛选/搜索/角色/状态/mention/时间、名字色相稳定性与去碰撞、三种典型色相的 6 种姿态 sprite 生成、蜂后金冠、振翅两帧与落地帧差异、最多 8 只的筛选/环形占位/蜂后状态联动、主题 token 白名单。当前总计 **36 项自动化测试**。

真实 DSH 验证另见验收记录；自动化测试通过不代表真实界面呈现已逐项检查。

## 开源、许可与致谢

- **许可证**：[MIT](LICENSE)，Copyright (c) 2026 wuyifan-code。
- **源代码**：[github.com/wuyifan-code/DSH-swarm](https://github.com/wuyifan-code/DSH-swarm)。
- **版本与发布**：见 [CHANGELOG.md](CHANGELOG.md) 与
  [Releases](https://github.com/wuyifan-code/DSH-swarm/releases)。
- **npm 发布状态**：公开包名已确定为 `dsh-plugin-swarm`，但尚未发布到 npm；
  维护者登录 npm 后按 [CONTRIBUTING.md](CONTRIBUTING.md) 的发布流程操作。在真正发布前，请使用上面的源码安装方式。
- **贡献**：提交前阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。Issue 与 PR 在
  [GitHub Issues](https://github.com/wuyifan-code/DSH-swarm/issues) 跟踪。
- **致谢**：[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)
  提供原生子 Agent 运行时、工具/技能/UI 扩展点与子会话渲染；协作模型受
  Antigravity Swarm 的协调者/worker/共享板模式启发。本项目是独立社区项目，与 DeepSeek 官方及 Antigravity 无隶属关系，也不包含其代码或美术资源。

## 与 Antigravity Swarm 的差异（v0.5）

保留：协调者不亲自做技术活、独立 worker 会话、共享板、持久化、按名字唤醒、广播、等待、验证者分工、被杀名字不可复用。

未实现/有意收窄：

- 没有 narrator、monitor、`[stall]`、channels、worker 自建 helper、独立作者工作树/分支。
- 已有以像素蜂群为核心的右侧栏实时看板，并**补上了点蜜蜂查看真实子对话与常驻会话面板分栏**：蜂后+多彩工蜂、点击直接打开 DSH 原生 `Swarm worker: <name>` 标签、工蜂档案与重开按钮、归档幽灵蜂、蜂巢容量格、日志蜜蜂头像，并复刻 Antigravity 那种“落地休息/振翅工作”的状态姿态；对话是 DSH 原生实时会话且 continuable 工蜂可追加输入，不是 Antigravity 的独立面板。仍没有可点击的 `open_board` 聊天链接、截图时间线、任务分组泳道、Graph/GIF 回放或可交互编辑的完整 Overview；蜂群画布本身仍只读。
- 没有配额耗尽自动切模型；`model` 只是切换非运行中 worker（`waiting` 或 `stopped`）的后续路由，运行中拒绝。模型路由由本机 DSH 设置决定（本机目前只允许一条显式路由）。
- worker 结束一轮并结算后通常显示 `stopped`（`waiting` 只表示 DSH 仍驻留且 Agent 处于 idle；DSH 会在点名时冷恢复 `stopped` worker）；不维持一个像 Antigravity 那样常驻睡眠的进程状态。
- `kill` 对已被 DSH 结算并冷恢复的 worker 没有新激活的 `dispose` 句柄，只能靠 DSH 的 `interrupt(childId)` 取消当前执行；插件同时永久拒绝其后续发帖/投递，但取消信号需要 worker 在下一个可取消点响应，这与 DSH 原生中断语义一致。
- `swarm_wait` 只等待消息板新帖；DSH 自己的完成通知走宿主原生通道，不算板上的 `[done]` 帖。
- mention 扫描是简单的 `@name` 匹配，没有频道和引用解析。

这些后续项可在同一架构上扩展：独立工作树可接 DSH `ctx.worktrees`；监控/叙述可作为额外 worker 角色与投影实现；看板已经具备可继续添加交互（如从 UI 下发消息/中断）的 Client+Host 桥接基础。
