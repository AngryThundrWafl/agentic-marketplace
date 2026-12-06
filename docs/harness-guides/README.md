# Harness Guides

Unified on-demand documentation hub for creating, porting, validating, and releasing plugins across target harnesses in `agentic-marketplace`. Read only the leaf guide required for your active target or task.

## Load on Demand

| Task or Target Surface | Standing | Leaf Guide |
|---|---|---|
| Compare all harnesses, plan overrides, or ship releases | Cross-harness | [matrix-and-deployment.md](matrix-and-deployment.md) |
| GitHub Copilot CLI (`agent-plugins-1.0`) | Implemented | [github.copilot.cli.md](github.copilot.cli.md) |
| OpenAI Codex CLI (`agent-plugins-1.0` / `codex-native`) | Implemented | [openai.codex.cli.md](openai.codex.cli.md) |
| Cursor IDE (`agent-plugins-1.0` / `cursor-native`) | Implemented | [anysphere.cursor.ide.md](anysphere.cursor.ide.md) |
| Anthropic Claude Code CLI (`claude-native`) | Implemented | [anthropic.claude-code.cli.md](anthropic.claude-code.cli.md) |
| Google Antigravity App (`antigravity-native`) | Implemented | [google.antigravity.app.md](google.antigravity.app.md) |
| OpenCode CLI (`opencode-native`, npm) | Implemented | [opencode.opencode.cli.md](opencode.opencode.cli.md) |
| Pi Coding Agent (`pi-package`, npm) | Implemented | [earendil.pi.package.md](earendil.pi.package.md) |

## Core Repository Contracts

- Portable Agent Plugins 1.0.0 rules (`plugin.json`, `skills/`, `mcp.json`): [portable-contract.md](../portable-contract.md)
- Canonical components, build pipeline, and `meta.json` declarations: [canonical-and-build.md](../canonical-and-build.md)
- Harness registry, 7-status capability vocabulary, and adapter interface: [harnesses.md](../harnesses.md)

## Creating a New Multi-Harness Plugin

1. **Author the portable root** in `plugins/<name>/agent-plugin/` with `plugin.json` (SemVer required), `skills/<skill>/SKILL.md`, and `mcp.json` when static, secret-free MCP configuration applies.
2. **Add client or canonical extensions** using `agent-plugin/<reverse-domain>/` for portable extensions, `plugins/<name>/canonical/` for shared agents/commands/rules/hooks, or `plugins/<name>/overrides/<target>/` for target-native manifests and `${VAR}` MCP configs.
3. **Declare targets and components** in `plugins/<name>/meta.json` (`exact`, `equivalent`, `partial`, `unsupported`, or `unsafe`, setting `optional: true` on target-specific overrides so unsupported targets omit them cleanly).
4. **Build and validate locally** with `corepack pnpm release-gate` (and `agy plugin validate` when targeting `google.antigravity.app`) to verify schemas, permission matrices, root catalogs, and emitted channels (`dist/<name>/<channel>/` and `out-npm/<name>/<target>/`; use `corepack pnpm build:release-bundle` for SBOMs and `compatibility.json`).
5. **Sync versions and preview distribution** using `corepack pnpm verify:version-sync -- --all`, `corepack pnpm publish:npm -- --dry-run` (for npm targets), and tag-driven GitHub releases.
