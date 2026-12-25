# Contributing to DSH Swarm

感谢你愿意改进 DSH Swarm。这是一个社区维护的 DeepSeek Harness 插件，遵循
[Contributor Covenant 行为准则](https://www.contributor-covenant.org/version/2/1/code_of_conduct/)，
请保持讨论具体、友善，并聚焦于用户可验证的行为。

## 开发环境

- Node.js `>=22.19.0`（与 `package.json` 的 `engines.node` 一致）
- Git
- 运行真实 UI 时需要 DSH Desktop `0.4.0-alpha.1` 或满足 `engines.dsh` 的版本

项目没有第三方运行时依赖，也没有构建步骤。测试使用 Node 内置测试运行器：

```sh
git clone https://github.com/wuyifan-code/DSH-swarm.git
cd DSH-swarm
npm test
```

也可以用 `node --test test/plugin.test.js` 只运行一组测试。提交前请至少执行：

```sh
npm test
npm pack --dry-run
```

## 代码地图

| 路径 | 作用 |
|---|---|
| `index.js` | DSH Host 入口：注册工具、运行时技能与可选 UI 桥 |
| `client.js` | 原生 Web Client bundle：右侧栏蜂群画板、工蜂档案、像素美术与原生子会话入口 |
| `src/tools.js` | `swarm` / `post_message` / `read_board` / `swarm_wait` 行为与生命周期 |
| `src/store.js` | 每根会话的 JSON 消息板、原子写入与跨进程锁 |
| `src/ui-bridge.js` | 只读、owner-only 的实时快照桥 |
| `src/protocol.js` | 名字、标题、brief、mention 等协议校验 |
| `src/prompts.js` | 协调者技能与 worker 协议提示词 |
| `test/`、`test-support/` | 零模型调用的自动化测试与假 DSH Host |
| `docs/` | 设计、验收记录与截图 |

## 本地装入 DSH 验证

1. 在 DSH 的 **Plugins / 插件** 页面添加你克隆的目录；或让 Agent 调用
   `plugin_manager install_bundle`，`target` 传入该目录的绝对路径。
2. 确认返回 `application: "applied"` 且 `warnings: []`，插件行
   `include:dsh-swarm` 为启用状态。
3. 新开一个会话，让 DSH 使用 `swarm` 技能；再打开右侧栏蜂群画板检查 UI。

改动 Host、Client 或 manifest 后，运行测试并在插件页重新启用插件以触发重载；若宿主仍缓存旧模块，请重启 DSH。验收 UI 时，请在 PR 中附上脱敏后的真实截图和你验证过的操作步骤。

## 提交 Pull Request

- 一个 PR 聚焦一个问题；避免混入无关格式重排。
- 行为变化需要相应测试。修复并发、锁、生命周期或 UI 交互回归时，优先增加能稳定复现问题的测试。
- UI 改动请检查中英文 locale 键与占位符一致、键盘焦点可见，并尊重 `prefers-reduced-motion`。不要硬编码与主题无关的界面颜色；像素蜂、蜂巢底纹和航迹属于 artwork，可使用自有颜色。
- 面向用户的变化更新 `CHANGELOG.md` 的未发布/新版本小节；如有设计取舍，更新 `docs/`。
- 不要提交 `$DSH_HOME` 下的会话日志、真实消息板、凭据、token 或未脱敏的用户内容。`npm pack --dry-run` 可检查将要发布的文件。
- 提交即表示你同意以项目的 MIT License 授权你的贡献。

## 发布流程（维护者）

1. 更新 `package.json` 的版本与 `CHANGELOG.md`，确保测试通过和工作区干净。
2. 执行 `npm pack --dry-run`，再创建带注释的标签，例如 `git tag -a v0.4.0 -m "DSH Swarm v0.4.0"`。
3. 推送 `main` 与标签，使用标签说明创建 GitHub Release。
4. npm 包名为 `dsh-plugin-swarm`。只有维护者登录 npm 并确认版本号后，才执行 `npm publish --access public`。本仓库当前**未**发布到 npm；不要提前在文档中宣称 npm 安装可用。

## 许可

贡献以 [MIT License](LICENSE) 授权。DSH Swarm 是独立社区项目，与 DeepSeek
官方及 Antigravity 无隶属关系；请勿引入未经许可的第三方代码或美术资源。
