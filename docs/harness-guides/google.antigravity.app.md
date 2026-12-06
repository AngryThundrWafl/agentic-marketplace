# Google Antigravity App (`google.antigravity.app`)

> **Standing:** Implemented (`AntigravityAppAdapter` in [index.ts](../../build/adapters/google.antigravity.app/index.ts), `antigravity-native`). Synthesizes `.antigravity-plugin/plugin.json` from `agent-plugin/plugin.json` + `meta.json` `antigravity` metadata, copies `skills/` and `assets/`, and compiles `mcp_config.json` from `mcp.spec.json` / `mcp.json`; `agy plugin validate` passes on `dist/<plugin>/antigravity` while runtime execution remains `0.0.0-unverified` in CI.

## Table of Contents

- [1. Identity & Standing](#1-identity--standing)
- [2. Emitted `dist/` Layout & Manifest](#2-emitted-dist-layout--manifest)
- [3. Component & Override Guide](#3-component--override-guide)
- [4. Variables, Secrets & Permissions](#4-variables-secrets--permissions)
- [5. Local Validation & Deployment](#5-local-validation--deployment)
- [6. Quirks & `unverified` Gaps](#6-quirks--unverified-gaps)

---

## 1. Identity & Standing

| Field | Value | Source |
|---|---|---|
| Target ID | `google.antigravity.app` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Vendor / Product / Surface | `Google` / `Antigravity` / `app` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Package Formats | `antigravity-native` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Reverse-Domain Namespace | `null` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Documentation URL | https://antigravity.google/docs/marketplace/ | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Adapter Status | Implemented (`AntigravityAppAdapter`, `0.2.0`) | [index.ts](../../build/adapters/google.antigravity.app/index.ts) |
| Tested Runtime Version | `0.0.0-unverified` (`agy` install pending) | [evidence](../../capabilities/evidence/google.antigravity.app.json) |
| Last Verified Date | `2026-11-25` | [evidence](../../capabilities/evidence/google.antigravity.app.json) |

### Capability Matrix ([features.yaml](../../capabilities/features.yaml))

| Dimension | Status | Notes |
|---|---|---|
| `agentPlugins10` | `unknown` | Uses `antigravity-native` format (`reverseDomainNamespace: null`) |
| `agentSkills` | `unknown` | `budgets.skillDescriptionMaxChars`: `1024`; runtime unverified |
| `pluginRootExpansion` | `unknown` | Runtime unverified |
| `mcpStdio` / `mcpStreamableHttp` / `mcpSse` | `unknown` | Runtime unverified |
| `agents` / `commands` / `rules` / `hooks` | `unknown` | Runtime unverified |

---

## 2. Emitted `dist/` Layout & Manifest

`AntigravityAppAdapter.emitTargetFiles()` copies `README.md` and `LICENSE`, copies `agent-plugin/skills/`, copies `assets/`, overlays `overrides/google.antigravity.app/` (synthesizing `.antigravity-plugin/plugin.json` from `agent-plugin/plugin.json` + `meta.json` `antigravity` if no override manifest exists), and translates `mcp.spec.json` / `agent-plugin/mcp.json` into `mcp_config.json`.

```text
dist/<plugin>/antigravity/
├── .antigravity-plugin/
│   └── plugin.json              # Synthesized from plugin.json + meta.json antigravity (or override)
├── assets/
│   └── logo.svg                 # Copied from plugins/<plugin>/assets/
├── skills/<skill-name>/SKILL.md # Copied from agent-plugin/skills/ (+ materialized sharedReferences)
├── references/<sharedDir>/      # Optional: when meta.json sharedReferences sets sharedDir
├── mcp_config.json              # Optional: compiled from mcp.spec.json / mcp.json (or override)
├── README.md                    # Copied from plugin root if present
└── LICENSE                      # Copied from plugin root if present
```

Release metadata (`compatibility.json`, `COMPATIBILITY.md`, `manifest.json`, `bom.cdx.json`, `SHA256SUMS`, `provenance.json`) is added when running `corepack pnpm build:release-bundle`.

### Manifest Rules (`.antigravity-plugin/plugin.json`)

- **Path:** `.antigravity-plugin/plugin.json` — synthesized automatically from `agent-plugin/plugin.json` + `meta.json` `antigravity` (`displayName`, `logo`, `suggestedPrompts`), unless overridden under `overrides/google.antigravity.app/.antigravity-plugin/plugin.json`.
- **Adapter verification (`verifyTargetFiles()`):** Checks that `.antigravity-plugin/plugin.json` exists, parses as JSON, and defines a non-empty `name` string.
- **Version sync (`verify-version-sync.ts`):** When an override `.antigravity-plugin/plugin.json` is present, its `version` MUST match `agent-plugin/plugin.json` `version`.
- **Shipped manifest fields** (synthesized for both `dockhand-gitops` and `prompt-engineering` into `dist/<plugin>/antigravity/.antigravity-plugin/plugin.json`): `$schema` (`https://antigravity.google/schemas/v1/plugin.json`), `name`, `displayName`, `version`, `description`, `logo` (`"assets/logo.svg"`), `author` (`{ "name": "..." }`), `license`, `keywords`, `suggestedPrompts`.
- **`agent-plugins-1.0` separation:** `agent-plugin/plugin.json` and `agent-plugin/mcp.json` are never emitted verbatim into `dist/<plugin>/antigravity/`.

---

## 3. Component & Override Guide

When creating a plugin targeting `google.antigravity.app`:

1. **Declare target in `meta.json`:** Set `"id": "google.antigravity.app"` and `"packageFormat": "antigravity-native"`.
2. **Manifest & logo:** Add `antigravity` (`displayName`, `logo`, `suggestedPrompts`) in `meta.json` and place `assets/logo.svg` in the plugin root so `AntigravityAppAdapter` synthesizes `.antigravity-plugin/plugin.json` (and `agy plugin validate` passes cleanly).
3. **Skills (`agent-plugin/skills/`):** Copied to `skills/` via `copySkillsAndReferences()`, including `sharedReferences` materialization (`references/pack/` when `sharedDir` is set) and `verifyEmittedSkillLinks()` checks.
4. **MCP (`mcp.spec.json`, `agent-plugin/mcp.json`, or `overrides/google.antigravity.app/mcp_config.json`):**
   - If `overrides/google.antigravity.app/mcp_config.json` exists, `copyOverrides()` writes it first and `emitTargetMcpArtifacts()` ([emit.ts](../../build/mcp/emit.ts)) skips generation.
   - Otherwise, `emitTargetMcpArtifacts()` compiles `mcp.spec.json` / `agent-plugin/mcp.json` servers marked `action: "emit"`:
     - `stdio` -> `{ command, args?, env?, cwd?, variables?, timeoutSeconds?, enabledTools? }`
     - `streamable-http` / `sse` -> `{ serverUrl, headers?, variables?, timeoutSeconds?, enabledTools? }`
     - `${VAR}` placeholders (excluding `PLUGIN_ROOT`/`PLUGIN_DATA`) are extracted into `variables` (preserving `title`/`description` from `mcp.spec.json` when declared).
   - `dockhand-gitops` compiles [mcp.spec.json](../../plugins/dockhand-gitops/mcp.spec.json) directly into `dist/dockhand-gitops/antigravity/mcp_config.json` with `variables`, `timeoutSeconds: 60`, and the 38-tool `enabledTools` allowlist.
5. **Agents, Commands, Rules, Hooks & Extensions:** `AntigravityAppAdapter` does not translate `canonical/` directories or generate TS/JS extensions. Any native files beyond skills, MCP, and root docs must be supplied in `overrides/google.antigravity.app/` and listed in `meta.json`.

---

## 4. Variables, Secrets & Permissions

- **`${PLUGIN_ROOT}` / `${PLUGIN_DATA}`:** `pluginRootExpansion` is `unknown`. `AntigravityAppAdapter` does not rewrite `${PLUGIN_ROOT}` or `${PLUGIN_DATA}`, and `extractEnvPlaceholders()` ([config.ts](../../build/mcp/config.ts)) excludes `PLUGIN_ROOT` and `PLUGIN_DATA` when generating `mcp_config.json` `variables`.
- **Secrets (`meta.json` `secrets`):** Declared `secrets` (e.g., `DOCKHAND_MCP_URL`, `DOCKHAND_MCP_AUTH_TOKEN`) surface as `securityWarnings` in `compatibility.json` and `COMPATIBILITY.md`. In Antigravity, `${VAR}` placeholders map to `mcp_config.json` `variables`; Antigravity installs plugins disabled until required `variables` are configured via `/plugin` or **Customizations > Installed**.
- **Permission mapping ([permissions.md](../../build/adapters/google.antigravity.app/permissions.md)):** Verified by `verifyPermissionMatrix()` on every `emit()`.

| Canonical Permission | Level | Native Mapping (`google.antigravity.app`) | Enforcement Notes |
|---|---:|---|---|
| `read-only` | 1 | `enabledTools` read-only allowlist in `mcp_config.json` | Tool-level allowlist enforced by Antigravity MCP client |
| `restricted-shell` | 2 | **No equivalent — fail closed** | Antigravity plugin manifest defines no portable shell allowlist |
| `approval-required` | 2 | Interactive confirmation gated in skill + UI | Preserved via Antigravity tool confirmation |
| `tool-exclusion` | 1 | Omission from `enabledTools` in `mcp_config.json` | Excluded tools are not exposed to the agent |
| `auth-required` | 2 | Antigravity `variables` in `mcp_config.json` | Plugin installs disabled until required variables are configured |

---

## 5. Local Validation & Deployment

- **Unit, version-sync, and release-gate commands:**
  ```bash
  corepack pnpm test build/adapters/google.antigravity.app/index.test.ts
  corepack pnpm validate:plugins
  corepack pnpm verify:version-sync -- --all
  corepack pnpm release-gate
  ```
- **Antigravity CLI validation (`AGENTS.md`):**
  ```bash
  agy plugin validate ./plugins/<plugin>/agent-plugin
  agy plugin validate ./dist/<plugin>/antigravity
  ```
- **Isolated CLI testing & installation:** `tests/sandbox/verify-clis.sh` validates `dist/<plugin>/antigravity` with `agy plugin validate` when `agy` is on `PATH`; `tests/integration/cli-behavioral.test.ts` does not exercise `agy` directly. Manual installation from `dist/` uses:
  `agy plugin install https://github.com/AngryThundrWafl/agentic-marketplace/tree/main/dist/<plugin>/antigravity`.
- **Marketplace catalogs ([catalog.ts](../../build/release/catalog.ts)):** Included in `marketplaces/catalog.json` (`channelPath: "dist/<plugin>/antigravity"`); no root harness catalog (`.github/plugin/`, `.claude-plugin/`, `.cursor-plugin/`, `.agents/plugins/`) targets `google.antigravity.app`.
- **Distribution:** Git/URL distribution from committed `dist/<plugin>/antigravity/` (not published to npm; excluded from `NPM_TARGETS` in [publish.ts](../../build/publish.ts)).

---

## 6. Quirks & `unverified` Gaps

1. **Unverified runtime (`0.0.0-unverified`):** All capabilities in `features.yaml` remain `unknown`, `evidence/google.antigravity.app.json` is `unknown`, and only manifest validation (`agy plugin validate`), not runtime execution, is tested locally.
2. **Minimal `verifyTargetFiles()` checks:** `AntigravityAppAdapter.verifyTargetFiles()` only checks that `.antigravity-plugin/plugin.json` exists, parses as JSON, and has a non-empty `name`; it does not validate against `https://antigravity.google/schemas/v1/plugin.json`, verify `logo` file existence, or validate `mcp_config.json`.
3. **`mcp_config.json` field mapping:** `toAntigravityServerEntry()` omits `disabledTools` and `exposure` while mapping `streamable-http` and `sse` identically to `serverUrl`.
4. **Extra release-bundle files:** Tolerance of `compatibility.json`, `COMPATIBILITY.md`, `manifest.json`, `bom.cdx.json`, `SHA256SUMS`, and `provenance.json` under `agy plugin validate --strict` and `agy plugin install` is not verified in CI.
5. **Doc drift in [harnesses.md](../harnesses.md):** `docs/harnesses.md` (§3, §4.4) mentions `google.antigravity.cli` (not registered in `harnesses.yaml`) and root `plugin.json`, whereas `AntigravityAppAdapter` targets `google.antigravity.app` and `.antigravity-plugin/plugin.json`.
6. **90-day evidence window:** `lastVerifiedDate` (`2026-11-25`) triggers a stale-evidence warning/error in `build/cli.ts` / `check:evidence --strict` once > 90 days old against wall-clock `new Date()`.
