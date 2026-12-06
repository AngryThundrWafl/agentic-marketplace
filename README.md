# Agentic Marketplace

Multi-harness Agent Plugins `1.0.0` monorepo that separates authoring source (`plugins/<name>/`), portable packages (`plugins/<name>/agent-plugin/`), reusable target adapters (`build/adapters/<target>/`), lean Git-marketplace outputs (`dist/<plugin>/<channel>/` and root catalogs), and gitignored npm packages (`out-npm/<plugin>/<target>/`).

## What's New

- **Channel-Split Distribution & Native Marketplace Catalogs (`dist/` + `out-npm/`):** Eliminated committed `dist/` release-metadata bloat (`bom.cdx.json`, `SHA256SUMS`, `provenance.json`, `manifest.json`, `compatibility.json` now emit via `pnpm build:release-bundle` in CI tag releases), moved npm-only packages (`opencode.opencode.cli`, `earendil.pi.package`) to `.gitignore`d `out-npm/`, shared `dist/<plugin>/portable/` across `github.copilot.cli`, `openai.codex.cli`, and compatible `anysphere.cursor.ide` builds, and fixed `.cursor-plugin/marketplace.json`, `.agents/plugins/marketplace.json`, `.claude-plugin/marketplace.json`, and `.github/plugin/marketplace.json` to emit exact harness-native schemas.
- **Single-Source `mcp.spec.json` & Synthesized Antigravity Manifests:** `dockhand-gitops` (`v1.1.0`) compiles all supported target MCP configs from [mcp.spec.json](plugins/dockhand-gitops/mcp.spec.json) (forwarding the 38-tool `enabledTools` allowlist and `timeoutSeconds: 60` to both Antigravity and Pi `pi-runtime.js`, while `portable/` omits `mcp.json` due to `${VAR}` rules), and synthesizes `.antigravity-plugin/plugin.json` from `agent-plugin/plugin.json` + `meta.json` `antigravity` metadata.
- **Self-Contained `prompt-engineering` (`v1.10.0`):** Moved the single canonical Prompting Reference Pack into [agent-plugin/skills/prompt-creator/references/pack/](plugins/prompt-engineering/agent-plugin/skills/prompt-creator/references/pack) with relative `../prompt-creator/references/pack/...` links from `skill-creator`, eliminating build-time `SKILL.md` link rewriting.
- **Local Provider-Agnostic Skill Evals (`evals/`):** Promptfoo evaluation suite ([evals/promptfooconfig.yaml](evals/promptfooconfig.yaml)) with mocked tool execution ([evals/skill-agent-provider.mjs](evals/skill-agent-provider.mjs)) and `llm-rubric` grading ([evals/openai-grader-provider.mjs](evals/openai-grader-provider.mjs)). See [evals/README.md](evals/README.md).

## Plugins

| Plugin | Version | Description | Docs |
| --- | --- | --- | --- |
| `copilot-code-review` | `1.0.0` | Request GitHub Copilot online PR code reviews (`gh` CLI, REST API, UI, rulesets) and curate repository-level custom instructions for Copilot code review. | [plugins/copilot-code-review/README.md](plugins/copilot-code-review/README.md) |
| `dockhand-gitops` | `1.1.1` | Multi-host GitOps Docker stack validation and confirmation-gated container lifecycle management via `mcp-dockhand`. | [plugins/dockhand-gitops/README.md](plugins/dockhand-gitops/README.md) |
| `prompt-engineering` | `1.10.1` | Self-contained Prompting Reference Pack and progressive-disclosure `prompt-creator` & `skill-creator` skills for Claude, OpenAI GPT-6, Google Gemini, and open-weight models. | [plugins/prompt-engineering/README.md](plugins/prompt-engineering/README.md) |

## Installing Plugins

Built, self-contained Git-marketplace packages live under `dist/<plugin>/<channel>/` (`portable`, `claude`, `cursor`, `antigravity`) and root marketplace catalogs (`.github/plugin/marketplace.json`, `.claude-plugin/marketplace.json`, `.cursor-plugin/marketplace.json`, `.agents/plugins/marketplace.json`), while OpenCode and Pi packages publish from `out-npm/` to npm:

| Harness | Install Command |
| --- | --- |
| **GitHub Copilot CLI / VS Code** | `copilot plugin marketplace add AngryThundrWafl/agentic-marketplace` then `copilot plugin install prompt-engineering@agentic-marketplace` (or `dockhand-gitops@agentic-marketplace`) |
| **Claude Code CLI** | `/plugin marketplace add AngryThundrWafl/agentic-marketplace` then `/plugin install prompt-engineering@agentic-marketplace` (or `dockhand-gitops@agentic-marketplace`) |
| **Cursor** | Import `AngryThundrWafl/agentic-marketplace` (discovers `.cursor-plugin/marketplace.json` -> `./dist/dockhand-gitops/cursor` & `./dist/prompt-engineering/portable`) |
| **OpenAI Codex / ChatGPT** | `codex plugin marketplace add AngryThundrWafl/agentic-marketplace` (discovers `.agents/plugins/marketplace.json` -> `./dist/<plugin>/portable`) |
| **Google Antigravity** | `agy plugin install https://github.com/AngryThundrWafl/agentic-marketplace/tree/main/dist/prompt-engineering/antigravity` (or `.../dist/dockhand-gitops/antigravity`) |
| **Pi Coding Agent** | `pi install npm:@angrythundrwafl/prompt-engineering` (or `npm:@angrythundrwafl/dockhand-gitops`) |
| **OpenCode CLI** | `opencode plugin add @angrythundrwafl/prompt-engineering-opencode` (or `@angrythundrwafl/dockhand-gitops-opencode`) |

`dockhand-gitops` requires `DOCKHAND_MCP_URL` and `DOCKHAND_MCP_AUTH_TOKEN` (in Antigravity, it installs disabled until configured in `/plugin` or **Customizations > Installed**).

## Supported Targets

Registered in [capabilities/harnesses.yaml](capabilities/harnesses.yaml) and emitted by `build/adapters/`:

- `github.copilot.cli` (`agent-plugins-1.0` -> `dist/<plugin>/portable`)
- `openai.codex.cli` (`agent-plugins-1.0` -> `dist/<plugin>/portable`)
- `anysphere.cursor.ide` (`agent-plugins-1.0` -> `portable`, or `cursor-native` -> `dist/<plugin>/cursor`)
- `anthropic.claude-code.cli` (`claude-native` -> `dist/<plugin>/claude`)
- `google.antigravity.app` (`antigravity-native` -> `dist/<plugin>/antigravity`)
- `opencode.opencode.cli` (`opencode-native` -> `out-npm/<plugin>/opencode.opencode.cli` & npm)
- `earendil.pi.package` (`pi-package` -> `out-npm/<plugin>/earendil.pi.package` & npm)

## Quick Start

Requires Node.js `>= 22` and `corepack pnpm`.

```bash
# Run the full verification & build gate (typecheck, vitest, plugin validation, dist + out-npm + marketplaces build)
corepack pnpm release-gate

# Run individual checks
corepack pnpm typecheck
corepack pnpm test
corepack pnpm validate:plugins
corepack pnpm build
corepack pnpm check:evidence --strict
corepack pnpm build:release-bundle   # emit SBOM, SHA256SUMS, provenance, compatibility reports

# Run local skill evals against any OpenAI-compatible endpoint
OPENAI_BASE_URL="http://127.0.0.1:11434/v1" \
OPENAI_MODEL="qwen3:32b" \
npx promptfoo@latest eval -c evals/promptfooconfig.yaml --no-cache
```

## Documentation

- [AGENTS.md](AGENTS.md) — Agent workflow, commands, conventions, and safety boundaries.
- [docs/architecture.md](docs/architecture.md) — Three-roots separation, semantic preservation, and capability model.
- [docs/portable-contract.md](docs/portable-contract.md) — Agent Plugins `1.0.0` package rules.
- [docs/canonical-and-build.md](docs/canonical-and-build.md) — Canonical source, overrides, and build pipeline.
- [docs/harnesses.md](docs/harnesses.md) — Target adapters, capabilities registry, and permission matrices.
- [docs/testing.md](docs/testing.md) & [evals/README.md](evals/README.md) — Automated test suites and Promptfoo skill evals.
