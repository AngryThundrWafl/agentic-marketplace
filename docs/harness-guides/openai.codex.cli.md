# OpenAI Codex CLI (`openai.codex.cli`)

> **Standing:** **Registered-only** (present in [harnesses.yaml](../../capabilities/harnesses.yaml), [features.yaml](../../capabilities/features.yaml), and [evidence](../../capabilities/evidence/openai.codex.cli.json), with **no** `build/adapters/openai.codex.cli/` implementation). Adding `openai.codex.cli` to a plugin's `meta.json` `targets` currently fails `corepack pnpm build`.

## Table of Contents

- [1. Identity & Standing](#1-identity--standing)
- [2. Layout, Formats & `.agents/plugins/` Catalog](#2-layout-formats--agentsplugins-catalog)
- [3. Component Support & Current Plugins](#3-component-support--current-plugins)
- [4. Variables, Secrets & Permissions](#4-variables-secrets--permissions)
- [5. Validation, Testing & Distribution](#5-validation-testing--distribution)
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
| Adapter Status | **Registered-only** (no `build/adapters/openai.codex.cli/` directory) | [cli.ts](../../build/cli.ts) |
| Tested Runtime Version | `0.0.0-unverified` (Codex CLI not installed in CI) | [evidence](../../capabilities/evidence/openai.codex.cli.json) |
| Last Verified Date | `2026-11-25` | [evidence](../../capabilities/evidence/openai.codex.cli.json) |

### Capability Matrix ([features.yaml](../../capabilities/features.yaml))

| Dimension | Status | Notes |
|---|---|---|
| `agentPlugins10` | `unknown` | `evidence/openai.codex.cli.json` (`agent-plugins-1.0-com.openai`) is `unknown` |
| `pluginRootExpansion` | `unknown` | Runtime expansion unverified |
| `agentSkills` | `unknown` | `budgets.skillDescriptionMaxChars`: `1024`; runtime unverified |
| `mcpStdio` / `mcpStreamableHttp` / `mcpSse` | `unknown` | Runtime unverified |
| `agents` / `commands` / `rules` / `hooks` | `unknown` | Runtime unverified |

---

## 2. Layout, Formats & `.agents/plugins/` Catalog

- **No adapter or `dist/` output:** Because `build/adapters/openai.codex.cli/` does not exist and `build/cli.ts` only registers `github.copilot.cli`, `anthropic.claude-code.cli`, `google.antigravity.app`, `opencode.opencode.cli`, and `earendil.pi.package`, `corepack pnpm build` emits **no** `dist/<plugin>/openai.codex.cli/` directory. Listing `openai.codex.cli` in `meta.json` `targets` fails `runFullBuild()` with `No adapter registered for target "openai.codex.cli"`.
- **`.agents/plugins/marketplace.json` aliasing:** `generateMarketplaces()` in [catalog.ts](../../build/release/catalog.ts) generates `.agents/plugins/marketplace.json` from `github.copilot.cli`'s `agent-plugins-1.0` build entries (`./dist/<plugin>/github.copilot.cli`), not from an `openai.codex.cli` target.
- **`agent-plugins-1.0` vs. `codex-native` rules:**
  - Under `agent-plugins-1.0`, `agent-plugin/` allows only `plugin.json`, `skills/`, `mcp.json`, and registered reverse-domain directories (`com.openai/` is registered for `openai.codex.cli`), with `plugin.json` following the closed [plugin.schema.json](../../schemas/plugin.schema.json) (`additionalProperties: false`, repo-enforced SemVer on `version`) and client metadata placed under `extensions["com.openai"]` ([portable-contract.md](../portable-contract.md)).
  - `"codex-native"` is present in [meta.schema.json](../../schemas/internal/meta.schema.json) and `PackageFormat` ([component.ts](../../build/model/component.ts)), and [harnesses.md](../harnesses.md) notes `.codex-plugin/` and ZIP submission bundles, but no `codex-native` adapter or emitter is implemented.

---

## 3. Component Support & Current Plugins

- **Recorded dimensions:** All 10 dimensions in `capabilities/features.yaml` (`agentPlugins10`, `pluginRootExpansion`, `agentSkills`, `mcpStdio`, `mcpStreamableHttp`, `mcpSse`, `agents`, `commands`, `rules`, `hooks`) are `unknown`. Only one evidence entry exists (`agent-plugins-1.0-com.openai`, `status: "unknown"`). Runtime code modules (TS/JS extensions) are not a portable Agent Plugins 1.0 component and have no adapter model for `openai.codex.cli`.
- **Current plugins:** Neither [dockhand-gitops/meta.json](../../plugins/dockhand-gitops/meta.json) nor [prompt-engineering/meta.json](../../plugins/prompt-engineering/meta.json) includes `openai.codex.cli` in `targets` or `translations`, neither has `overrides/openai.codex.cli/`, and neither has `agent-plugin/com.openai/` or `extensions["com.openai"]`.

---

## 4. Variables, Secrets & Permissions

- **`${PLUGIN_ROOT}` / `${PLUGIN_DATA}`:** `pluginRootExpansion` is `unknown`. Portable `agent-plugin/mcp.json` validation ([validate-mcp.ts](../../build/validate-mcp.ts)) still enforces Spec §7.2 (forbidding `PLUGIN_ROOT` and `PLUGIN_DATA` as keys inside `env`), while Codex CLI runtime expansion is unverified.
- **Secrets (`meta.json` `secrets`):** [meta.schema.json](../../schemas/internal/meta.schema.json) supports `secrets[]` (`target-secret-store`, `env`, `oauth`, `interactive`), `build/translate/plan.ts` surfaces them in `securityWarnings`, and `scanDirectoryForSecrets()` rejects embedded credentials—but no Codex-specific secret provisioning is verified or implemented.
- **Permission mapping (`permissions.md` absent):** There is **no** `build/adapters/openai.codex.cli/permissions.md`. Because `BaseHarnessAdapter.emit()` enforces `verifyPermissionMatrix()` across all 5 canonical permissions (`read-only`, `restricted-shell`, `approval-required`, `tool-exclusion`, `auth-required`), a verified `permissions.md` is a prerequisite before any `openai.codex.cli` adapter can emit artifacts ([security.md](../security.md)).

---

## 5. Validation, Testing & Distribution

- **Applicable repo checks today:**
  - `corepack pnpm test build/capabilities/registry.test.ts` (validates `capabilities/evidence/openai.codex.cli.json` against `schemas/internal/capability.schema.json` using pinned `2026-11-25T12:00:00Z`)
  - `corepack pnpm test build/release/catalog.test.ts` (asserts `.agents/plugins/marketplace.json` generation)
  - `corepack pnpm release-gate` (typecheck, unit/integration tests, plugin validation, build)
- **Behavioral CLI testing:** None exists (`tests/integration/cli-behavioral.test.ts` tests only `copilot`, `opencode`, and `pi`; `.github/actions/setup-repo/action.yml` does not install Codex CLI).
- **Distribution:** `openai.codex.cli` is not emitted by `build/cli.ts` and is excluded from `NPM_TARGETS` in [publish.ts](../../build/publish.ts). `.agents/plugins/marketplace.json` currently points at `./dist/<plugin>/github.copilot.cli`.

---

## 6. Quirks & `unverified` Gaps

1. **No adapter, permission matrix, or behavioral tests:** `build/adapters/openai.codex.cli/` does not exist; adding `openai.codex.cli` to `meta.json` `targets` throws an error in `runFullBuild()`.
2. **All capabilities `unknown` (`0.0.0-unverified`):** Per [harnesses.md](../harnesses.md) and `capabilities/features.yaml`, `unknown` capabilities MUST never be rendered, shipped, or marketed as supported.
3. **Unverified schemas:** Exact runtime behavior and schemas for `extensions["com.openai"]`, `com.openai/`, `.codex-plugin/`, and ZIP bundles are unverified against a live Codex CLI version (legacy 2023 `.well-known/ai-plugin.json` was retired in 2024).
4. **`.agents/plugins/marketplace.json` points to Copilot outputs:** Entries in `.agents/plugins/marketplace.json` reuse `github.copilot.cli` outputs (where `dockhand-gitops` omits `mcp.json`), and have not been tested in Codex CLI.
5. **90-day evidence window:** `lastVerifiedDate` (`2026-11-25`) triggers a build failure in `build/cli.ts` once > 90 days old against wall-clock `new Date()`.
