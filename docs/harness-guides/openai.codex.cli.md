# OpenAI Codex CLI (`openai.codex.cli`)

> **Standing:** Implemented (`CodexCliAdapter` in [index.ts](../../build/adapters/openai.codex.cli/index.ts), `agent-plugins-1.0` and `codex-native`). Both `dockhand-gitops` and `prompt-engineering` target `openai.codex.cli` via `agent-plugins-1.0` (`dist/<plugin>/portable/`); runtime behavior remains `0.0.0-unverified` in CI.

## Table of Contents

- [1. Identity & Standing](#1-identity--standing)
- [2. Emitted `dist/` Layout & `.agents/plugins/` Catalog](#2-emitted-dist-layout--agentsplugins-catalog)
- [3. Component & Override Guide](#3-component--override-guide)
- [4. Variables, Secrets & Permissions](#4-variables-secrets--permissions)
- [5. Local Validation & Deployment](#5-local-validation--deployment)
- [6. Quirks & `unverified` Gaps](#6-quirks--unverified-gaps)

---

## 1. Identity & Standing

| Field | Value | Source |
|---|---|---|
| Target ID | `openai.codex.cli` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Vendor / Product / Surface | `OpenAI` / `Codex CLI` / `cli` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Package Formats | `agent-plugins-1.0`, `codex-native` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Reverse-Domain Namespace | `com.openai` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Documentation URL | https://developers.openai.com/plugins/build/plugins | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Adapter Status | Implemented (`CodexCliAdapter`, `0.1.0`) | [index.ts](../../build/adapters/openai.codex.cli/index.ts) |
| Tested Runtime Version | `0.0.0-unverified` (Codex CLI not installed in CI) | [evidence](../../capabilities/evidence/openai.codex.cli.json) |
| Last Verified Date | `2026-11-25` | [evidence](../../capabilities/evidence/openai.codex.cli.json) |

### Capability Matrix ([features.yaml](../../capabilities/features.yaml))

| Dimension | Status | Notes |
|---|---|---|
| `agentPlugins10` | `unknown` | `evidence/openai.codex.cli.json` (`agent-plugins-1.0-com.openai`) is `unknown` |
| `pluginRootExpansion` | `unknown` | Runtime expansion unverified |
| `agentSkills` | `unknown` | `budgets.skillDescriptionMaxChars`: `1024`; runtime unverified |
| `mcpStdio` / `mcpStreamableHttp` / `mcpSse` | `unknown` | `emitTargetMcpArtifacts()` supports portable MCP / `codex-native`; runtime unverified |
| `agents` / `commands` / `rules` / `hooks` | `unknown` | Runtime unverified |

---

## 2. Emitted `dist/` Layout & `.agents/plugins/` Catalog

`CodexCliAdapter.emitTargetFiles()` supports two formats declared in `meta.json` `targets[].packageFormat`:

- **`agent-plugins-1.0` (`dist/<plugin>/portable/`):** Copies `agent-plugin/`, runs `materializeSharedReferences()`, and compiles portable `mcp.json` via `emitTargetMcpArtifacts("openai.codex.cli", ...)` (omitting entries whose URLs fail portable validation, such as `${VAR}` placeholders). Shared with `github.copilot.cli` and portable `anysphere.cursor.ide`.
- **`codex-native` (`dist/<plugin>/codex/`):** Generates `.codex-plugin/plugin.json`, copies `README.md`/`LICENSE` and `skills/`, applies `overrides/openai.codex.cli/`, and compiles `mcp.json` via `emitTargetMcpArtifacts("openai.codex.cli:codex-native", ...)`.

### `.agents/plugins/marketplace.json` Generation

`buildCodexPlugins()` in [catalog.ts](../../build/release/catalog.ts) emits `.agents/plugins/marketplace.json` from eligible builds, pointing `source` to `{ source: "local", path: "./dist/<plugin>/portable" }` and setting `policy.authentication` to `"ON_INSTALL"` when secrets or security warnings exist (such as `dockhand-gitops`) or `"ON_FIRST_USE"` otherwise (`prompt-engineering`).

---

## 3. Component & Override Guide

1. **Declare target in `meta.json`:** Set `"id": "openai.codex.cli"` with `"packageFormat": "agent-plugins-1.0"` (used by both `dockhand-gitops` and `prompt-engineering`) or `"codex-native"`.
2. **Skills (`agent-plugin/skills/`):** Copied to `skills/` via `materializeSharedReferences()` / `copySkillsAndReferences()` with `verifyEmittedSkillLinks()` checks.
3. **MCP (`mcp.spec.json` or `agent-plugin/mcp.json`):**
   - Under `agent-plugins-1.0`, `toPortableServerEntry()` omits non-portable `${VAR}` URLs/headers (so `dockhand-gitops` marks `dockhand` `unsupported` for `openai.codex.cli` and omits `mcp.json` from `dist/dockhand-gitops/portable/`).
   - Under `codex-native`, `emitTargetMcpArtifacts("openai.codex.cli:codex-native", ...)` preserves `${VAR}` URLs/headers and supports `overrides/openai.codex.cli/`.
4. **Canonical components & extensions:** `CodexCliAdapter` does not copy `canonical/`; use `agent-plugin/com.openai/` + `extensions["com.openai"]` in `agent-plugins-1.0` mode or `overrides/openai.codex.cli/` in `codex-native` mode.

---

## 4. Variables, Secrets & Permissions

- **`${PLUGIN_ROOT}` / `${PLUGIN_DATA}`:** `pluginRootExpansion` is `unknown`. Portable `agent-plugin/mcp.json` validation ([validate-mcp.ts](../../build/validate-mcp.ts)) forbids `PLUGIN_ROOT` and `PLUGIN_DATA` as keys inside `env`.
- **Secrets (`meta.json` `secrets`):** Declared secrets trigger `securityWarnings` and set `policy.authentication: "ON_INSTALL"` in `.agents/plugins/marketplace.json`.
- **Permission mapping ([permissions.md](../../build/adapters/openai.codex.cli/permissions.md)):** Verified by `verifyPermissionMatrix()` on every `emit()`.

| Canonical Permission | Level | Native Mapping (`openai.codex.cli`) | Enforcement Notes |
|---|---:|---|---|
| `read-only` | 1 | Skill instructions + Codex CLI sandbox/approval mode | `allowed-tools` is advisory only; Codex runtime sandbox enforces read-only boundaries |
| `restricted-shell` | 2 | **No equivalent — fail closed** | Portable plugin manifest defines no per-skill shell command allowlist |
| `approval-required` | 2 | Interactive Codex approval policy (`ask`) | Preserved by Codex approval workflow |
| `tool-exclusion` | 1 | **No equivalent — fail closed** | Enforce MCP tool filtering server-side (e.g. `MCP_TOOLS_ALLOW`) |
| `auth-required` | 2 | Marketplace `policy.authentication` (`ON_INSTALL` / `ON_FIRST_USE`) + external env | Secrets never embedded in emitted plugin packages |

---

## 5. Local Validation & Deployment

- **Unit, catalog, and release-gate checks:**
  ```bash
  corepack pnpm test build/adapters/openai.codex.cli/index.test.ts
  corepack pnpm test build/release/catalog.test.ts
  corepack pnpm release-gate
  ```
- **Behavioral CLI testing:** None exists (`codex` CLI is not installed in CI).
- **Distribution:** Git/marketplace distribution via `dist/<plugin>/portable/` and `.agents/plugins/marketplace.json` (`codex plugin marketplace add AngryThundrWafl/agentic-marketplace`), plus `marketplaces/catalog.json` (not published to npm).

---

## 6. Quirks & `unverified` Gaps

1. **All capabilities `unknown` (`0.0.0-unverified`):** Codex CLI is not installed in CI, so `agentPlugins10`, `agentSkills`, `mcp*`, and `extensions["com.openai"]` remain unverified at runtime.
2. **Channel sharing (`portable/`):** Because `agent-plugins-1.0` targets share `dist/<plugin>/portable/`, `github.copilot.cli`, `openai.codex.cli`, and portable `anysphere.cursor.ide` must produce identical `portable/` outputs during `runFullBuild()`.
3. **Overrides limited to `codex-native`:** `copyOverrides()` runs only in `codex-native` mode (`dist/<plugin>/codex/`), not in `agent-plugins-1.0` mode.
4. **90-day evidence window:** `lastVerifiedDate` (`2026-11-25`) triggers a stale-evidence warning/error once > 90 days old against wall-clock `new Date()`.
