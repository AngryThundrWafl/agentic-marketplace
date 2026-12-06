# Cursor IDE (`anysphere.cursor.ide`)

> **Standing:** Implemented (`CursorIdeAdapter` in [index.ts](../../build/adapters/anysphere.cursor.ide/index.ts), `agent-plugins-1.0` and `cursor-native`). Emits portable `agent-plugin/` packages into `dist/<plugin>/portable/` or native `.cursor-plugin/plugin.json` packages into `dist/<plugin>/cursor/`.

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
| Target ID | `anysphere.cursor.ide` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Vendor / Product / Surface | `Anysphere` / `Cursor` / `ide` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Package Formats | `agent-plugins-1.0`, `cursor-native` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Reverse-Domain Namespace | `null` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Documentation URL | https://cursor.com/docs/reference/plugins | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Adapter Status | Implemented (`CursorIdeAdapter`, `0.1.0`) | [index.ts](../../build/adapters/anysphere.cursor.ide/index.ts) |
| Tested Runtime Version | `0.0.0-unverified` (Cursor IDE not installed in CI) | [evidence](../../capabilities/evidence/anysphere.cursor.ide.json) |
| Last Verified Date | `2026-12-05` | [evidence](../../capabilities/evidence/anysphere.cursor.ide.json) |

### Capability Matrix ([features.yaml](../../capabilities/features.yaml))

| Dimension | Status | Notes |
|---|---|---|
| `agentPlugins10` | `unknown` | Dual-mode; `agent-plugins-1.0` skips `${PLUGIN_ROOT}` / `${PLUGIN_DATA}` expansion in `mcp.json` |
| `pluginRootExpansion` | `unsupported` | Portable `mcp.json` does not expand `${PLUGIN_ROOT}`; `cursor-native` rewrites to `${CURSOR_PLUGIN_ROOT}` |
| `agentSkills` | `unknown` | `budgets.skillDescriptionMaxChars`: `1024`; runtime unverified |
| `mcpStdio` / `mcpStreamableHttp` / `mcpSse` | `unknown` | Translated in `cursor-native`; runtime unverified |
| `agents` / `commands` / `rules` / `hooks` | `unknown` | `cursor-native` copies `canonical/{agents,commands,rules,hooks}` |

---

## 2. Emitted `dist/` Layout & Manifest

`CursorIdeAdapter.emitTargetFiles()` supports two mutually exclusive formats declared via `meta.json` `targets[].packageFormat`:

- **`agent-plugins-1.0` (`dist/<plugin>/portable/`):** Copies `agent-plugin/` verbatim and runs `materializeSharedReferences()`, failing if `agent-plugin/mcp.json` contains `${PLUGIN_ROOT}` or `${PLUGIN_DATA}`. Used by `prompt-engineering`.
- **`cursor-native` (`dist/<plugin>/cursor/`):** Generates `.cursor-plugin/plugin.json`, copies `README.md`/`LICENSE` and `skills/`, runs `emitCanonicalForClaude()` (`agents/`, `commands/`, `rules/`, `hooks/`), applies `overrides/anysphere.cursor.ide/`, and compiles `mcp.json` via `emitTargetMcpArtifacts()`. Used by `dockhand-gitops`.

```text
dist/<plugin>/cursor/                 # When packageFormat is "cursor-native"
├── .cursor-plugin/
│   └── plugin.json                   # Synthesized from agent-plugin/plugin.json
├── mcp.json                          # Optional: from overrides/ or compiled from mcp.spec.json / mcp.json
├── skills/<skill-name>/SKILL.md      # From agent-plugin/skills/ (+ materialized sharedReferences)
├── references/<sharedDir>/           # Optional: when meta.json sharedReferences sets sharedDir
├── agents/ commands/ rules/ hooks/   # Optional: copied from canonical/ and/or overrides/
└── README.md / LICENSE               # Copied from plugin root if present
```

Release metadata (`compatibility.json`, `COMPATIBILITY.md`, `manifest.json`, `bom.cdx.json`, `SHA256SUMS`, `provenance.json`) is emitted alongside package files when running `corepack pnpm build:release-bundle`.

### Manifest Rules

- **`cursor-native` (`.cursor-plugin/plugin.json`):** Verified by `verifyTargetFiles()` for valid JSON and a non-empty `name` string; synthesizes `name`, `version`, `description`, `author`, `license`, and `keywords`. Also verifies emitted `mcp.json` does not contain un-rewritten `${PLUGIN_ROOT}`.
- **`agent-plugins-1.0` (`plugin.json`):** Verified against [plugin.schema.json](../../schemas/plugin.schema.json) (`additionalProperties: false`).

---

## 3. Component & Override Guide

1. **Declare target in `meta.json`:** Set `"id": "anysphere.cursor.ide"` with `"packageFormat": "agent-plugins-1.0"` (skills/static-MCP-only plugins, sharing `dist/<plugin>/portable/`) or `"cursor-native"` (plugins needing `${env:VAR}` MCP, `${CURSOR_PLUGIN_ROOT}`, or `canonical/` components).
2. **Skills (`agent-plugin/skills/`):** Copied to `skills/` via `copySkillsAndReferences()` / `materializeSharedReferences()` with `verifyEmittedSkillLinks()` checks.
3. **MCP (`mcp.spec.json`, `agent-plugin/mcp.json`, or `overrides/anysphere.cursor.ide/mcp.json`):**
   - In `cursor-native` mode, `emitTargetMcpArtifacts()` translates `mcp.spec.json` / `mcp.json` into `mcp.json`:
     - Rewrites `${PLUGIN_ROOT}` -> `${CURSOR_PLUGIN_ROOT}`, `${PLUGIN_DATA}` -> `${CURSOR_PLUGIN_DATA}`, and `${VAR}` -> `${env:VAR}` (`translateEnvPlaceholders(..., "cursor-env")`).
     - `stdio` -> `{ command, args?, env?, cwd? }`; `streamable-http` / `sse` -> `{ url, headers? }`.
   - `dockhand-gitops` compiles `mcp.spec.json` into `dist/dockhand-gitops/cursor/mcp.json` with `${env:DOCKHAND_MCP_URL}` and `${env:DOCKHAND_MCP_AUTH_TOKEN}`, marked `partial` because Cursor does not enforce `enabledTools` or `timeoutSeconds` client-side.
4. **Canonical components & overrides:** In `cursor-native` mode, `emitCanonicalForClaude()` copies `canonical/{agents,commands,rules,hooks}/` and `copyOverrides()` overlays `overrides/anysphere.cursor.ide/`.

---

## 4. Variables, Secrets & Permissions

- **`${PLUGIN_ROOT}` / `${PLUGIN_DATA}`:** `pluginRootExpansion` is `unsupported` in portable `mcp.json`. `CursorIdeAdapter` throws if portable `agent-plugin/mcp.json` uses `${PLUGIN_ROOT}` or `${PLUGIN_DATA}`, and records a `rewrittenFeatures` entry (`${PLUGIN_ROOT}` -> `${CURSOR_PLUGIN_ROOT}`) in `compatibility.json` under `cursor-native`.
- **Secrets (`meta.json` `secrets`):** `${VAR}` placeholders translate to `${env:VAR}` in `cursor-native` `mcp.json` and trigger `securityWarnings` in `compatibility.json` and `.cursor-plugin/marketplace.json`.
- **Permission mapping ([permissions.md](../../build/adapters/anysphere.cursor.ide/permissions.md)):** Verified by `verifyPermissionMatrix()` on every `emit()`.

| Canonical Permission | Level | Native Mapping (`anysphere.cursor.ide`) | Enforcement Notes |
|---|---:|---|---|
| `read-only` | 1 | Skill instructions + Cursor IDE tool approval prompts | `allowed-tools` is a hint only; enforce read-only at tool/server layer |
| `restricted-shell` | 2 | **No equivalent — fail closed** | Cursor plugins do not define a portable shell command allowlist |
| `approval-required` | 2 | Interactive user confirmation in Cursor Agent chat | Preserved by Cursor's default MCP/tool confirmation prompt |
| `tool-exclusion` | 1 | **No equivalent — fail closed** | Enforce MCP allowlists server-side (e.g. `MCP_TOOLS_ALLOW`) |
| `auth-required` | 2 | `${env:VAR}` interpolation in `mcp.json` | Secrets never embedded in emitted plugin packages |

---

## 5. Local Validation & Deployment

- **Unit and release-gate checks:**
  ```bash
  corepack pnpm test build/adapters/anysphere.cursor.ide/index.test.ts
  corepack pnpm release-gate
  ```
- **Marketplace catalog ([.cursor-plugin/marketplace.json](../../.cursor-plugin/marketplace.json)):** Built from eligible `anysphere.cursor.ide` entries (`dockhand-gitops` -> `./dist/dockhand-gitops/cursor`, `prompt-engineering` -> `./dist/prompt-engineering/portable`), using strictly in-repo relative paths as required by Cursor.
- **Distribution:** Git/marketplace distribution from committed `dist/<plugin>/{portable,cursor}/` (not published to npm).

---

## 6. Quirks & `unverified` Gaps

1. **Unverified runtime (`0.0.0-unverified`):** Cursor IDE is not installed in CI; all dimensions except `pluginRootExpansion: unsupported` remain `unknown`.
2. **In-repo relative marketplace paths:** `.cursor-plugin/marketplace.json` always uses `./dist/...` relative paths even when `MARKETPLACE_REPOSITORY` / `MARKETPLACE_RELEASE_REFS` are set for other catalogs ([catalog.ts:62-84](../../build/release/catalog.ts)).
3. **Omitted MCP fields (`emit.ts`):** `toCursorServerEntry()` omits `description`, `timeoutSeconds`, `enabledTools`, `disabledTools`, and `exposure`, and maps `streamable-http` and `sse` identically to `{ url, headers? }`.
4. **90-day evidence window:** `lastVerifiedDate` (`2026-12-05`) triggers a stale-evidence warning/error once older than 90 days.
