# Anthropic Claude Code CLI (`anthropic.claude-code.cli`)

> **Standing:** Implemented (`ClaudeCodeCliAdapter` in [index.ts](../../build/adapters/anthropic.claude-code.cli/index.ts), `claude-native`). Emits `.claude-plugin/plugin.json` plus root component directories; all runtime features remain `0.0.0-unverified` in CI.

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
| Target ID | `anthropic.claude-code.cli` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Vendor / Product / Surface | `Anthropic` / `Claude Code` / `cli` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Package Formats | `claude-native` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Reverse-Domain Namespace | `null` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Documentation URL | https://code.claude.com/docs/en/plugins | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Adapter Status | Implemented (`ClaudeCodeCliAdapter`, `0.1.0`) | [index.ts](../../build/adapters/anthropic.claude-code.cli/index.ts) |
| Tested Runtime Version | `0.0.0-unverified` (CLI not installed in CI) | [evidence](../../capabilities/evidence/anthropic.claude-code.cli.json) |
| Last Verified Date | `2026-11-25` | [evidence](../../capabilities/evidence/anthropic.claude-code.cli.json) |

### Capability Matrix ([features.yaml](../../capabilities/features.yaml))

| Dimension | Status | Notes |
|---|---|---|
| `agentPlugins10` | `unsupported` | Not an Agent Plugins 1.0 package client; uses `claude-native` |
| `agentSkills` | `unknown` | `budgets.skillDescriptionMaxChars`: `1024`; runtime unverified |
| `pluginRootExpansion` | `unknown` | Runtime unverified |
| `mcpStdio` / `mcpStreamableHttp` / `mcpSse` | `unknown` | Runtime unverified |
| `agents` / `commands` / `rules` / `hooks` | `unknown` | Runtime unverified |

---

## 2. Emitted `dist/` Layout & Manifest

`ClaudeCodeCliAdapter.emitTargetFiles()` generates `.claude-plugin/plugin.json`, copies skills, runs `emitCanonicalForClaude()`, applies `overrides/anthropic.claude-code.cli/`, translates `agent-plugin/mcp.json` (if no `.mcp.json` override exists), and copies `README.md` and `LICENSE`.

```text
dist/<plugin>/anthropic.claude-code.cli/
├── .claude-plugin/
│   └── plugin.json              # Manifest ONLY (skills/agents/commands/hooks MUST NOT live here)
├── .mcp.json                    # Optional: from overrides/ or translated from agent-plugin/mcp.json
├── skills/<skill-name>/SKILL.md # Copied from agent-plugin/skills/ (+ materialized sharedReferences)
├── references/<sharedDir>/      # Optional: when meta.json sharedReferences sets sharedDir
├── agents/                      # Optional: copied from canonical/agents/ and/or overrides/
├── commands/                    # Optional: copied from canonical/commands/ and/or overrides/
├── rules/                       # Optional: copied from canonical/rules/ and/or overrides/
├── hooks/                       # Optional: copied from canonical/hooks/ (e.g. hooks.json) and/or overrides/
├── README.md                    # Copied from plugin root if present
├── LICENSE                      # Copied from plugin root if present
├── compatibility.json           # Generated compatibility & loss report
├── COMPATIBILITY.md             # Human-readable compatibility report
├── manifest.json                # Input/output SHA-256 content-hash manifest
├── bom.cdx.json                 # CycloneDX 1.6 JSON SBOM
├── SHA256SUMS                   # Sorted SHA-256 checksums
└── provenance.json              # Build + lockfile + Sigstore verify command
```

### Manifest Rules (`.claude-plugin/plugin.json`)

- **Path:** `.claude-plugin/plugin.json` (required by `ClaudeCodeCliAdapter.verifyTargetFiles()`).
- **Required fields:** `name` (non-empty string).
- **Optional fields synthesized from `agent-plugin/plugin.json`:** `version`, `description`, `author`, `license`.
- **Fields dropped from `agent-plugin/plugin.json`:** `$schema`, `homepage`, `repository`, `keywords`, `extensions`.
- **Strict isolation rule:** `.claude-plugin/` MUST contain only `plugin.json`. `verifyTargetFiles()` fails if `skills`, `commands`, `agents`, or `hooks` appear inside `.claude-plugin/`, because Claude Code ignores component directories nested inside `.claude-plugin/` ([harnesses.md](../harnesses.md)).
- **`agent-plugins-1.0` separation:** Declaring `agent-plugins-1.0` for `anthropic.claude-code.cli` fails `buildTranslationPlan()`.

---

## 3. Component & Override Guide

When creating a plugin targeting `anthropic.claude-code.cli`:

1. **Declare target in `meta.json`:** Set `"id": "anthropic.claude-code.cli"` and `"packageFormat": "claude-native"`.
2. **Skills (`agent-plugin/skills/`):** Copied to root `skills/` via `copySkillsAndReferences()`, including `sharedReferences` materialization (`references/pack/` when `sharedDir` is declared) and link validation.
3. **MCP (`agent-plugin/mcp.json` or `overrides/anthropic.claude-code.cli/.mcp.json`):**
   - If `overrides/anthropic.claude-code.cli/.mcp.json` exists, `copyOverrides()` writes `.mcp.json` first and `emitTargetMcpArtifacts()` ([emit.ts](../../build/mcp/emit.ts)) skips generation.
   - Otherwise `emitTargetMcpArtifacts()` emits `.mcp.json` for `mcp-server` components marked `action: "emit"`:
     - `stdio` -> `{ type: "stdio", command, args?, env?, cwd? }`
     - `streamable-http` -> `{ type: "http", url, headers? }`
     - `sse` -> `{ type: "sse", url, headers? }`
4. **Canonical components (`canonical/`):** `emitCanonicalForClaude()` ([canonical.ts](../../build/translate/canonical.ts)) copies `canonical/agents/` -> `agents/`, `canonical/commands/` -> `commands/`, `canonical/rules/` -> `rules/`, and `canonical/hooks/` -> `hooks/` with root-containment checks. Every file under `canonical/` MUST be declared in `meta.json`, and `"equivalent"` statuses require a named equivalence test in `plan()`.
5. **Existing overrides & when overrides are required:**
   - Today, [dockhand-gitops/.mcp.json](../../plugins/dockhand-gitops/overrides/anthropic.claude-code.cli/.mcp.json) overrides `.mcp.json` because `agent-plugin/mcp.json` validation rejects `${DOCKHAND_MCP_URL}` placeholders in remote URLs. `prompt-engineering` has no override for this target.
   - Use `overrides/anthropic.claude-code.cli/` for `${VAR}` MCP URLs or Claude-native features not synthesized by the adapter (such as `userConfig` in `.claude-plugin/plugin.json`, `output-styles/`, or monitors). Every override file MUST be listed in `meta.json`.

---

## 4. Variables, Secrets & Permissions

- **`${PLUGIN_ROOT}` / `${PLUGIN_DATA}`:** `pluginRootExpansion` is `unknown`. `ClaudeCodeCliAdapter` does not rewrite `${PLUGIN_ROOT}` or `${PLUGIN_DATA}`. Portable `agent-plugin/mcp.json` validation still forbids `PLUGIN_ROOT`/`PLUGIN_DATA` keys inside `env`.
- **Secrets (`meta.json` `secrets`):** `dockhand-gitops` declares `DOCKHAND_MCP_URL` and `DOCKHAND_MCP_AUTH_TOKEN` (`provisioning: "env"`), referenced via `${DOCKHAND_MCP_URL}` and `${DOCKHAND_MCP_AUTH_TOKEN}` in `.mcp.json`. `buildTranslationPlan()` adds security warnings for declared secrets and emits `"Claude Code MCP servers and hooks execute outside the sandbox."` when an `mcp-server` or `.mcp.json` component is present.
- **Permission mapping ([permissions.md](../../build/adapters/anthropic.claude-code.cli/permissions.md)):** Verified by `verifyPermissionMatrix()` on every `emit()`.

| Canonical Permission | Level | Native Mapping (`anthropic.claude-code.cli`) | Enforcement Notes |
|---|---:|---|---|
| `read-only` | 1 | `allowed-tools` read-only toolset (`Read`, `Grep`, `Glob`) | Enforced by Claude Code tool permission prompt |
| `restricted-shell` | 2 | Scoped `Bash(...)` allowlist pattern | Never mapped to unrestricted `Bash(*)` |
| `approval-required` | 2 | Default interactive permission prompt | User approval required before execution |
| `tool-exclusion` | 1 | `disallowedTools` explicit denylist | Preserved in native agent/plugin config |
| `auth-required` | 2 | Environment variables in `.mcp.json` (`${VAR}`) | Secrets never embedded; MCP runs outside sandbox |

---

## 5. Local Validation & Deployment

- **Unit, permission, and build checks:**
  ```bash
  corepack pnpm test build/adapters/anthropic.claude-code.cli/index.test.ts
  corepack pnpm test build/translate/permissions.test.ts
  corepack pnpm validate:plugins
  corepack pnpm release-gate
  ```
- **Isolated CLI testing:** No automated behavioral test runs for `anthropic.claude-code.cli` in `tests/integration/cli-behavioral.test.ts` (Claude Code CLI is not installed by `.github/actions/setup-repo/action.yml`). Manual install documented in [README.md](../../README.md): `/plugin marketplace add AngryThundrWafl/agentic-marketplace` then `/plugin install <plugin>@agentic-marketplace`.
- **Marketplace catalogs ([catalog.ts](../../build/release/catalog.ts)):** Eligible (`!developmentOnly`, >=1 `exact` or `equivalent` component) `anthropic.claude-code.cli` builds populate `.claude-plugin/marketplace.json` and `marketplaces/catalog.json` (with immutable GitHub tag pinning when `MARKETPLACE_REPOSITORY` and `MARKETPLACE_RELEASE_REFS` are supplied).
- **Distribution:** Git/marketplace distribution from committed `dist/<plugin>/anthropic.claude-code.cli/` (not published to npm; excluded from `NPM_TARGETS` in [publish.ts](../../build/publish.ts)).

---

## 6. Quirks & `unverified` Gaps

1. **Unverified runtime (`0.0.0-unverified`):** All capabilities except `agentPlugins10: unsupported` are `unknown`, `evidence/anthropic.claude-code.cli.json` records `status: "unknown"`, and no live Claude Code CLI behavioral test runs in CI.
2. **Manifest stripping & missing `userConfig` synthesis:** `.claude-plugin/plugin.json` drops `$schema`, `homepage`, `repository`, `keywords`, and `extensions` and does not emit `userConfig` unless provided via override.
3. **MCP translation & override validation gaps:** `toClaudeServerEntry()` omits `description`, `timeoutSeconds`, `enabledTools`, `disabledTools`, and `exposure`; `overrides/anthropic.claude-code.cli/.mcp.json` skips `validateMcpFile()` (only containment and secrets scan run).
4. **Canonical pass-through & hook warning edge case:** `emitCanonicalForClaude()` copies `canonical/{agents,commands,rules,hooks}` verbatim without frontmatter/schema validation or injecting `allowed-tools`/`disallowedTools` from `permissions.md`. Additionally, `build/translate/plan.ts` only emits the non-sandboxed execution security warning when an `mcp-server` or `.mcp.json` component exists—not for hook-only plugins.
5. **90-day evidence window:** `lastVerifiedDate` (`2026-11-25`) triggers a build failure in `build/cli.ts` once > 90 days old unless re-verified.
