# OpenCode CLI (`opencode.opencode.cli`)

> **Standing:** Implemented (`OpenCodeCliAdapter` in [index.ts](../../build/adapters/opencode.opencode.cli/index.ts), `opencode-native`). Emits `.opencode/skills/`, `opencode.json`, `index.js`, and `package.json` for npm and GitHub release distribution.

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
| Target ID | `opencode.opencode.cli` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Vendor / Product / Surface | `OpenCode` / `OpenCode CLI` / `cli` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Package Formats | `opencode-native` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Reverse-Domain Namespace | `null` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Documentation URL | https://opencode.ai/docs/skills | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Adapter Status | Implemented (`OpenCodeCliAdapter`, `0.1.0`) | [index.ts](../../build/adapters/opencode.opencode.cli/index.ts) |
| Tested Runtime Version | `2.4.2` (CI installs `@opencode/cli@2.4.3`) | [evidence](../../capabilities/evidence/opencode.opencode.cli.json), [setup-repo](../../.github/actions/setup-repo/action.yml) |
| Last Verified Date | `2026-11-26` | [evidence](../../capabilities/evidence/opencode.opencode.cli.json) |

### Capability Matrix ([features.yaml](../../capabilities/features.yaml))

| Dimension | Status | Notes |
|---|---|---|
| `agentPlugins10` | `unsupported` | Uses `opencode-native`, not Agent Plugins 1.0 |
| `agentSkills` | `native` | `.opencode/skills/<name>/SKILL.md`; `budgets.skillDescriptionMaxChars`: `1024` |
| `mcpStreamableHttp` | `native` | `opencode.json` `mcp.servers.<name>` with `{env:VAR}` expansion |
| `pluginRootExpansion` | `unknown` | Runtime expansion untested; `index.js` resolves `.opencode/skills` via `import.meta.url` |
| `mcpStdio` / `mcpSse` | `unknown` | `emitTargetMcpArtifacts()` translates them, but runtime is unverified |
| `agents` / `commands` / `rules` / `hooks` | `unknown` | Adapter copies `canonical/{agents,commands}/`; `rules`/`hooks` unhandled |

---

## 2. Emitted `dist/` Layout & Manifest

`OpenCodeCliAdapter.emitTargetFiles()` copies skills to `.opencode/skills/`, copies `canonical/agents/` and `canonical/commands/`, applies `overrides/opencode.opencode.cli/`, translates `agent-plugin/mcp.json` (if no override `mcp.servers` exists), and writes `opencode.json`, `index.js`, `package.json`, `README.md`, `LICENSE`, and `CHANGELOG.md`.

```text
dist/<plugin>/opencode.opencode.cli/
├── .opencode/
│   ├── skills/<skill-name>/SKILL.md  # From agent-plugin/skills/ (+ materialized sharedReferences)
│   ├── references/<sharedDir>/       # Optional: when meta.json sharedReferences sets sharedDir
│   ├── agents/                       # Optional: copied from canonical/agents/
│   └── commands/                     # Optional: copied from canonical/commands/
├── opencode.json                     # OpenCode v2 config ($schema, skills, optional mcp.servers)
├── index.js                          # Generated ESM OpenCode v2 plugin entrypoint
├── package.json                      # Generated npm manifest (@scope/<name>-opencode)
├── README.md / LICENSE / CHANGELOG.md
├── compatibility.json                # Generated compatibility & loss report
├── COMPATIBILITY.md                  # Human-readable compatibility report
├── manifest.json                     # Input/output SHA-256 content-hash manifest
├── bom.cdx.json                      # CycloneDX 1.6 JSON SBOM
├── SHA256SUMS                        # Sorted SHA-256 checksums
└── provenance.json                   # Build + lockfile + Sigstore verify command
```

### Manifest Rules (`opencode.json`, `index.js`, `package.json`)

- **`opencode.json`:** Verified by `verifyTargetFiles()` to be valid JSON with `$schema` (`"https://opencode.ai/config.json"`), non-empty `skills` array (`["./.opencode/skills"]`) when `.opencode/skills` exists, and `mcp.servers` object whenever `mcp` is present.
- **`index.js`:** Required by `verifyTargetFiles()`. Generated ESM module exporting `{ id, setup(context) }` that registers `.opencode/skills` via `context.skill.transform` -> `draft.source({ type: "directory", path: SKILLS_DIR })`.
- **`package.json`:** Built by `buildNpmPackageJson()` ([npm-package.ts](../../build/emit/npm-package.ts)) with `name` (`${resolveNpmScope()}/${name}-opencode`, default `@angrythundrwafl`), `type: "module"`, `main: "./index.js"`, `exports: { ".": "./index.js" }`, `keywords: ["opencode", "opencode-plugin", ...]`, `repository`, `publishConfig: { access: "public" }`, and fixed `files` list (`index.js`, `opencode.json`, `.opencode/{skills,references,agents,commands}`, root docs).
- **`agent-plugins-1.0` separation:** `agent-plugin/plugin.json` and `agent-plugin/mcp.json` are never emitted verbatim; `meta.json` MUST set `"packageFormat": "opencode-native"`.

---

## 3. Component & Override Guide

When creating a plugin targeting `opencode.opencode.cli`:

1. **Declare target in `meta.json`:** Set `"id": "opencode.opencode.cli"` and `"packageFormat": "opencode-native"`.
2. **Skills (`agent-plugin/skills/`):** Copied to `.opencode/skills/` via `copySkillsAndReferences()`, with `sharedReferences` materialized into `.opencode/<sharedDir>` (e.g., `.opencode/references/pack/` in `prompt-engineering`) and relative Markdown links validated by `verifyEmittedSkillLinks()`.
3. **MCP (`agent-plugin/mcp.json` or `overrides/opencode.opencode.cli/opencode.json`):**
   - If an override `opencode.json` already defines `mcp.servers`, `emitTargetMcpArtifacts()` ([emit.ts](../../build/mcp/emit.ts)) preserves it.
   - Otherwise `emitTargetMcpArtifacts()` populates `opencode.json` `mcp.servers` for `mcp-server` components marked `action: "emit"`:
     - `stdio` -> `{ type: "local", command: [command, ...args], environment? }` (throws if explicit `cwd` is set)
     - `streamable-http` / `sse` -> `{ type: "remote", url, headers? }`
     - Rewrites `${VAR}` (except `PLUGIN_ROOT` and `PLUGIN_DATA`) to `{env:VAR}`.
4. **Canonical & runtime components:** `OpenCodeCliAdapter` copies `canonical/agents/` -> `.opencode/agents/` and `canonical/commands/` -> `.opencode/commands/` (with `realpathSync` containment checks), but does **not** copy `canonical/rules/` or `canonical/hooks/`. Note that `index.js` only registers `.opencode/skills` (not agents/commands), and per [harnesses.md](../harnesses.md), `.opencode/plugins/` TS plugins are reserved for custom tools/runtime code.
5. **Existing overrides & when overrides are required:**
   - [dockhand-gitops/opencode.json](../../plugins/dockhand-gitops/overrides/opencode.opencode.cli/opencode.json) provides `mcp.servers.dockhand` with `url: "{env:DOCKHAND_MCP_URL}"` and `Authorization: "Bearer {env:DOCKHAND_MCP_AUTH_TOKEN}"` because `agent-plugin/mcp.json` forbids `${VAR}` URLs. `prompt-engineering` has no override.
   - Use `overrides/opencode.opencode.cli/opencode.json` whenever remote MCP URLs use env placeholders or native `permission` / OpenCode settings are needed, and declare every override file in `meta.json`.

---

## 4. Variables, Secrets & Permissions

- **`${PLUGIN_ROOT}` / `${PLUGIN_DATA}`:** `pluginRootExpansion` is `unknown`. `translateEnvPlaceholders(..., "opencode-env")` ([config.ts](../../build/mcp/config.ts)) preserves `${PLUGIN_ROOT}` and `${PLUGIN_DATA}` verbatim rather than converting them to `{env:...}`, while generated `index.js` locates `.opencode/skills` via `import.meta.url`.
- **Secrets (`meta.json` `secrets`):** `dockhand-gitops` declares `DOCKHAND_MCP_URL` and `DOCKHAND_MCP_AUTH_TOKEN` (`provisioning: "env"`), generating `securityWarnings` in `compatibility.json` and `COMPATIBILITY.md`. `opencode.json` resolves secrets from env via `{env:VAR}` interpolation; hardcoded credentials fail `scanDirectoryForSecrets()`.
- **Permission mapping ([permissions.md](../../build/adapters/opencode.opencode.cli/permissions.md)):** Verified by `verifyPermissionMatrix()` on every `emit()`.

| Canonical Permission | Level | Native Mapping (`opencode.opencode.cli`) | Enforcement Notes |
|---|---:|---|---|
| `read-only` | 1 | `permission` rule restricting `edit`/`bash` to `ask` or `deny` | Enforced by OpenCode permission configuration in `opencode.json` |
| `restricted-shell` | 2 | Scoped `permission.bash` command pattern map | Never mapped to unrestricted shell auto-approval |
| `approval-required` | 2 | `"ask"` permission policy | Interactive user approval required before execution |
| `tool-exclusion` | 1 | `"deny"` entry in `opencode.json` `permission` map | Explicitly blocks disallowed tools |
| `auth-required` | 2 | `{env:VAR}` interpolation in `opencode.json` `mcp.servers.<name>` | Secrets never embedded in config files |

---

## 5. Local Validation & Deployment

- **Unit, publish, and behavioral CLI tests:**
  ```bash
  corepack pnpm test build/adapters/opencode.opencode.cli/index.test.ts
  corepack pnpm test build/publish.test.ts
  corepack pnpm test tests/integration/cli-behavioral.test.ts
  corepack pnpm release-gate
  ```
- **Isolated OpenCode v2 verification (`AGENTS.md`):** Point `"plugins"` in an isolated `XDG_CONFIG_HOME` `opencode.jsonc` at `file://<repo>/dist/<plugin>/opencode.opencode.cli`, then run:
  ```bash
  opencode --standalone --print-logs --log-level warn plugin list
  opencode --standalone run --auto -m <provider/model> "..."
  ```
- **Marketplace & npm distribution:**
  - Included in `marketplaces/catalog.json` ([catalog.ts](../../build/release/catalog.ts)); excluded from root harness catalogs (`.github/plugin/`, `.claude-plugin/`, `.cursor-plugin/`, `.agents/plugins/`).
  - Published to npm (`NPM_TARGETS` in [publish.ts](../../build/publish.ts)) as `@angrythundrwafl/<plugin>-opencode`: preview via `corepack pnpm publish:npm -- --dry-run` or automated OIDC Trusted Publishing via [publish-npm.yml](../../.github/workflows/publish-npm.yml) and [release-plugin.yml](../../.github/workflows/release-plugin.yml).

---

## 6. Quirks & `unverified` Gaps

1. **Strict `opencode.json` schema:** Unknown top-level keys in `opencode.json` fail at runtime with `ConfigInvalidError` ([evidence](../../capabilities/evidence/opencode.opencode.cli.json)).
2. **Override overwrite & npm `files` exclusion:** `emitTargetFiles()` runs `copyOverrides()` *before* overwriting `index.js` and `package.json`, so overrides cannot customize `index.js` or `package.json`. Furthermore, `package.json` `files` only includes `index.js`, `opencode.json`, `.opencode/{skills,references,agents,commands}`, and root docs—custom override paths (such as `.opencode/plugins/*`) would be excluded from npm tarballs.
3. **MCP translation gaps (`emit.ts`):** `stdio` servers with explicit `cwd` throw an error; `streamable-http` and `sse` both collapse to `type: "remote"`; `description`, `timeoutSeconds`, `enabledTools`, `disabledTools`, and `exposure` are dropped.
4. **Lazy remote MCP loading (`AGENTS.md`):** `opencode --standalone mcp list` and `GET /api/mcp` do not eagerly connect to remote MCP servers; live tool calls require `opencode --standalone run`.
5. **Untested & drifting metadata:** `pluginRootExpansion`, `mcpStdio`, `mcpSse`, `agents`, `commands`, `rules`, `hooks`, and `opencode.json` `permission` enforcement are `unknown`/untested. `evidence/opencode.opencode.cli.json` also references a nonexistent `tests/opencode-and-pi-adapters.test.ts` (actual tests are [index.test.ts](../../build/adapters/opencode.opencode.cli/index.test.ts) and [cli-behavioral.test.ts](../../tests/integration/cli-behavioral.test.ts)) and records `2.4.2` while CI pins `@opencode/cli@2.4.3`.
