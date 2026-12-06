# Changelog

## 1.1.1 (2026-12-06)
- Clarified `SKILL.md` anomaly reporting to state observed tool errors/causes directly while distinguishing unconfirmed deeper causes, and updated `dockhand-gitops.yaml` eval assertions to accept contraction phrasing (`couldn't find` / `can't find`).

## 1.1.0 (2026-12-05)
- Consolidated the 4 hand-written MCP override files into a single declarative `mcp.spec.json` compiled across Claude Code, Cursor (`cursor-native` with `${env:VAR}`), Google Antigravity (`mcp_config.json`), OpenCode (`opencode.json`), and Pi (`extensions/mcp-servers.json`, now forwarding the 38-tool `enabledTools` allowlist and `timeoutSeconds: 60` to `pi-runtime.js`).
- Synthesized `.antigravity-plugin/plugin.json` from `agent-plugin/plugin.json` + `meta.json` `antigravity` metadata and moved `assets/logo.svg` to the plugin authoring root, eliminating `overrides/`.
- Added explicit `anysphere.cursor.ide` (`cursor-native`) and `openai.codex.cli` (`agent-plugins-1.0`) targets and documented `partial` client-side `enabledTools` support for Claude, Cursor, and OpenCode (recommend server-side `MCP_TOOLS_ALLOW`).

## 1.0.5 (2026-12-05)
- Added bundled Antigravity plugin icon (`overrides/google.antigravity.app/assets/logo.svg` + `"logo"` in `.antigravity-plugin/plugin.json`) and included `README.md` and `LICENSE` in the emitted `google.antigravity.app` package so `agy plugin validate --strict` passes with zero warnings.

## 1.0.4 (2026-12-01)
- Hardened the Pi MCP extension (`overrides/earendil.pi.package/extensions/index.js`) to validate `DOCKHAND_MCP_URL` via `new URL()` requiring `https:` (or `http:` only for loopback hosts `localhost`, `127.0.0.1`, `::1`, `[::1]`) and to require a non-empty `DOCKHAND_MCP_AUTH_TOKEN`, skipping registration cleanly when missing or invalid.
- Updated `README.md` with OpenCode and Pi setup and filtering notes, listed `overrides/earendil.pi.package/extensions/index.js` under Contents, and replaced the duplicated inline changelog with a link to `CHANGELOG.md`.

## 1.0.3 (2026-11-30)
- Clarified in `SKILL.md` that urgent initial requests (such as "restart it immediately") require read-only inspection and explicit follow-up user confirmation before invoking container lifecycle tools.
- Routed write, delete, exec, and stack-deploy requests in `SKILL.md` directly to `references/tools-and-guardrails.md` to verify excluded-tool boundaries.

## 1.0.2 (2026-11-26)
- Read `DOCKHAND_MCP_URL` and `DOCKHAND_MCP_AUTH_TOKEN` from `process.env` in the Pi MCP extension and skip registration when `DOCKHAND_MCP_URL` is unset.
- Updated emitted OpenCode v2 plugin `index.js` entrypoint to export `{ id, setup }`.

## 1.0.1 (2026-11-25)
- Migrated into `agentic-marketplace` Rule 0 layout (`agent-plugin/` portable root + `overrides/` for Antigravity and Claude Code).
- Improved prompting hygiene in `SKILL.md` and `references/gitops-validation.md`.
- Generalized GitOps repository and host topology discovery.

## 1.0.0 (2026-11-25)
- Initial release of `dockhand-gitops`.
