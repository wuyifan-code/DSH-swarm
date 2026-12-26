# Changelog

All notable changes to DSH Swarm are documented here. The project follows
[Semantic Versioning](https://semver.org/).

## [0.5.1] - 2026-12-26

### Changed

- Polished the compact Session panel section by removing the duplicate internal board-title and live-sync row. The native DSH **Swarm 蜂群** section title now leads directly into the pixel hive; the full board keeps its own title and live status.
- Updated `docs/session-panel.png`, the README description, and the design/verification notes to match.

## [0.5.0] - 2026-12-26

### Added

- A persistent **Swarm hive** section in the DSH Session panel, registered through `conversation.session.panel.section` at order 150 (after Context, before the built-in Subagents list).
- A compact live pixel hive inside that section: up to eight worker bees with stable hues, queen state, animated trails, honeycomb capacity, status counts, and an **Open full board** action. Clicking a working, waiting, or resting bee opens its native DSH subagent conversation.
- Compact loading, empty-hive, request-error, and stale-snapshot states for the panel section. The empty state is a lightweight invitation rather than a large blank hive.
- `docs/session-panel.png` and expanded design/verification notes.

### Changed

- Extracted the snapshot polling, ETag, visibility, refresh, and stale-snapshot behavior into a shared `useSwarmSnapshot` hook used by both the full board and the Session panel section.
- Worker selection made from the panel is remembered when the full board opens.
- The built-in Subagents section remains untouched, so workers are still listed there individually.
- Bumped the tested runtime floor to DSH Desktop `0.4.0-alpha.2`; no Host tool, HTTP route, storage schema, or dependency changes.

### Fixed

- Windows lock creation now retries the transient `EPERM` returned while another process's lock file is still delete-pending, preventing an occasional parallel-writer failure.

## [0.4.0] - 2026-12-25

### Added

- Click a worker bee on the hive canvas (or use **查看实时对话 / Open live conversation** in its profile) to open that worker's real, live DSH subagent conversation in the sidebar.
- The native conversation shows incoming tasks, thinking, tool and command execution, elapsed time, usage, final replies, and a composer for continuable workers. It stays live while the worker runs.
- Worker rosters persist their DSH `subagentMode`; snapshots expose `subagent_mode` for the native `subagentchat` resource address.
- Per-session remembered bee selection; switching back to **Swarm 蜂群看板** keeps the selected worker highlighted.
- `docs/worker-conversation.png` and expanded design and verification notes.

### Changed

- Removed workers keep their archived profile but cannot reopen their conversation.
- The conversation opens as a full-width tab in the active right-sidebar pane rather than as a cramped new split.
- Opening the repository as an MIT-licensed public DSH plugin under the package name `dsh-plugin-swarm`; added package metadata, contribution guide, changelog, and cross-platform CI.

## [0.3.0] - 2026-12-24

### Changed

- Rebuilt the board around a swarm-first pixel hive: colorful procedurally drawn worker bees orbit a crowned golden queen.
- Worker hue is stable per name across the canvas, profile, and log avatars; working, waiting, starting, stopped, and removed states use distinct poses and motion.
- Added honeycomb capacity cells, an inline worker profile, archived worker ghosts, and log filtering, search, follow-latest, and refresh controls.
- Respects `prefers-reduced-motion` and uses DSH theme tokens for interface chrome.

## [0.2.0] - 2026-12-24

### Added

- Native DSH right-sidebar Swarm board with a session-header entry, locale dictionaries, live polling over an owner-authenticated snapshot route, ETag revalidation, and bounded snapshots.
- Read-only board view with workers, capacity, briefs, posts, and live status.

## [0.1.0] - 2026-12-24

### Added

- Initial DSH host plugin: coordinator-led worker swarms on DSH's native subagent runtime.
- Tools `swarm` (`status`, `title`, `add`, `kill`, `models`, `model`), `post_message`, `read_board`, and `swarm_wait`.
- Runtime `swarm` skill with task splitting, brief writing, verification, and convergence guidance.
- Persistent per-root-session JSON message boards with cross-process locking, ordering, bounded retention, and root-session isolation.
- Worker naming, mention routing, wake-up, model selection, capacity and depth limits, cold resume, permanent removal, and teardown handling.

[0.5.1]: https://github.com/wuyifan-code/DSH-swarm/releases/tag/v0.5.1
[0.5.0]: https://github.com/wuyifan-code/DSH-swarm/releases/tag/v0.5.0
[0.4.0]: https://github.com/wuyifan-code/DSH-swarm/releases/tag/v0.4.0
