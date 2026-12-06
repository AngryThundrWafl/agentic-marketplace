# Pi Coding Agent Package (`earendil.pi.package`)

> **Standing:** Implemented (`PiPackageAdapter` in [index.ts](../../build/adapters/earendil.pi.package/index.ts), `pi-package`). Emits npm/git Pi packages (`package.json` with `"pi-package"`, `skills/`, and optional `extensions/` MCP shim).

## Table of Contents

- [1. Identity & Standing](#1-identity--standing)
- [2. Emitted `out-npm/` Layout & Manifest](#2-emitted-out-npm-layout--manifest)
- [3. Component & Override Guide](#3-component--override-guide)
- [4. Variables, Secrets & Permissions](#4-variables-secrets--permissions)
- [5. Local Validation & Deployment](#5-local-validation--deployment)
- [6. Quirks & `unverified` Gaps](#6-quirks--unverified-gaps)

---

## 1. Identity & Standing

| Field | Value | Source |
|---|---|---|
| Target ID | `earendil.pi.package` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Vendor / Product / Surface | `Earendil` / `Pi Coding Agent` / `package` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Package Formats | `pi-package` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Reverse-Domain Namespace | `null` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Documentation URL | https://github.com/earendil-works/pi-coding-agent | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Adapter Status | Implemented (`PiPackageAdapter`, `0.1.0`) | [index.ts](../../build/adapters/earendil.pi.package/index.ts) |
| Tested Runtime Version | `1.6.1` (CI installs `@earendil-works/pi-coding-agent@1.6.1`) | [evidence](../../capabilities/evidence/earendil.pi.package.json), [setup-repo](../../.github/actions/setup-repo/action.yml) |
| Last Verified Date | `2026-11-26` | [evidence](../../capabilities/evidence/earendil.pi.package.json) |

### Capability Matrix ([features.yaml](../../capabilities/features.yaml))

| Dimension | Status | Notes |
|---|---|---|
| `agentPlugins10` | `unsupported` | Uses `pi-package` format, not Agent Plugins 1.0 |
| `agentSkills` | `native` | `package.json` `pi.skills: ["./skills"]`; `budgets.skillDescriptionMaxChars`: `1024` |
| `mcpStdio` / `mcpStreamableHttp` / `mcpSse` | `unsupported` | No native portable MCP component in Pi packages; bridged via `extensions/` shim |
| `pluginRootExpansion` | `unknown` | Native runtime unknown; auto-generated MCP extension supplies fallback `PLUGIN_ROOT`/`PLUGIN_DATA` |
| `agents` / `commands` / `rules` / `hooks` | `unknown` | No canonical translation implemented |

---

## 2. Emitted `out-npm/` Layout & Manifest

`PiPackageAdapter.emitTargetFiles()` copies `agent-plugin/skills/`, copies `overrides/earendil.pi.package/`, generates or bundles `extensions/` MCP runtime artifacts from `mcp.spec.json` / `agent-plugin/mcp.json`, writes `package.json`, and copies `README.md`, `LICENSE`, and `CHANGELOG.md` into gitignored `out-npm/<plugin>/earendil.pi.package/`.

```text
out-npm/<plugin>/earendil.pi.package/
├── package.json                  # Generated npm + Pi package manifest
├── skills/<skill-name>/SKILL.md  # From agent-plugin/skills/ (+ materialized sharedReferences)
├── references/<sharedDir>/       # Optional: when meta.json sharedReferences sets sharedDir
├── extensions/                   # Present if overrides/.../extensions/, mcp.spec.json, or mcp.json exists
│   ├── index.js                  # Override entrypoint OR auto-generated from mcp.spec.json / mcp.json
│   ├── mcp-runtime.js            # Copied from build/mcp/pi-runtime.js whenever extensions/ exists
│   └── mcp-servers.json          # Generated when index.js is auto-generated
└── README.md / LICENSE / CHANGELOG.md
```

Release metadata (`compatibility.json`, `COMPATIBILITY.md`, `manifest.json`, `bom.cdx.json`, `SHA256SUMS`, `provenance.json`) is emitted when running `corepack pnpm build:release-bundle`.

### Manifest Rules (`package.json`)

- **Path:** `package.json` constructed by `buildNpmPackageJson()` ([npm-package.ts](../../build/emit/npm-package.ts)) and checked by `PiPackageAdapter.verifyTargetFiles()`.
- **Required / always emitted fields:**
  - `name`: `${resolveNpmScope()}/${sourceManifest.name}` (default `@angrythundrwafl/<name>`)
  - `keywords`: deduplicated `["pi-package", ...]` (`"pi-package"` required by `verifyTargetFiles()`)
  - `repository`: `{ type: "git", url: resolveRepositoryUrl() }`
  - `files`: subset of `["skills", "references", "extensions", "README.md", "LICENSE", "CHANGELOG.md"]` present in `outputDir`
  - `publishConfig`: `{ access: "public" }`
  - `pi`: `{ skills: ["./skills"] }` (when `skills/` exists) and `{ extensions: ["./extensions"] }` (when `extensions/` exists)
- **Optional fields:** `version`, `description`, `author` (`sourceManifest.author?.name`), `license` from `agent-plugin/plugin.json`.
- **`agent-plugins-1.0` separation:** `agent-plugin/plugin.json` and `agent-plugin/mcp.json` are never emitted verbatim; `meta.json` MUST set `"packageFormat": "pi-package"`.

---

## 3. Component & Override Guide

When creating a plugin targeting `earendil.pi.package`:

1. **Declare target in `meta.json`:** Set `"id": "earendil.pi.package"` and `"packageFormat": "pi-package"`.
2. **Skills (`agent-plugin/skills/`):** Copied to `skills/` via `copySkillsAndReferences()`, including `sharedReferences` materialization (`references/pack/` when `sharedDir` is set) and `verifyEmittedSkillLinks()` checks.
3. **MCP (`agent-plugin/mcp.json` or `overrides/earendil.pi.package/extensions/index.js`):**
   - Native Pi package MCP is `unsupported`; [emit.ts](../../build/mcp/emit.ts) + [pi-runtime.js](../../build/mcp/pi-runtime.js) bridge `stdio`, `streamable-http`, and `sse` via `registerDeclaredMcpServers()`.
   - When `agent-plugin/mcp.json` exists and no override `extensions/index.js` exists, `emitTargetMcpArtifacts()` writes `extensions/mcp-servers.json`, copies `extensions/mcp-runtime.js`, and generates `extensions/index.js`.
   - `pi-runtime.js` validates `stdio` and remote URLs/headers, interpolates `${VAR}`, forwards `description`/`exposure`/`timeoutSeconds`/`enabledTools`/`disabledTools`, and skips individual servers that fail validation or lack required env vars (fail-closed per server).
4. **Canonical components & extensions:** `PiPackageAdapter` does not translate `canonical/{agents,commands,rules,hooks}/`. Custom `ExtensionAPI` code goes in `overrides/earendil.pi.package/extensions/` (and triggers automatic `pi.extensions: ["./extensions"]` registration).
5. **Existing specs & when overrides are required:**
   - `dockhand-gitops` compiles `extensions/index.js`, `extensions/mcp-runtime.js`, and `extensions/mcp-servers.json` (with `${DOCKHAND_MCP_URL}`, `${DOCKHAND_MCP_AUTH_TOKEN}`, `timeoutSeconds: 60`, and the 38-tool `enabledTools` allowlist) directly from [mcp.spec.json](../../plugins/dockhand-gitops/mcp.spec.json). `prompt-engineering` has no MCP servers or overrides.
   - Use `overrides/earendil.pi.package/extensions/` only when custom Pi `ExtensionAPI` tools/hooks beyond declarative MCP in `mcp.spec.json` are required, and list every override file in `meta.json`.

---

## 4. Variables, Secrets & Permissions

- **`${PLUGIN_ROOT}` / `${PLUGIN_DATA}`:** `pluginRootExpansion` is `unknown` for native Pi. Auto-generated `extensions/index.js` supplies fallback `runtimeEnv` values (`PLUGIN_ROOT` = package root; `PLUGIN_DATA` = `$XDG_DATA_HOME/pi-mcp/<pluginSlug>`), and `pi-runtime.js` expands `${PLUGIN_ROOT}`, `${PLUGIN_DATA}`, and `${VAR}` while rejecting `PLUGIN_ROOT`/`PLUGIN_DATA` as keys inside `stdio` `env`. Hand-written overrides calling `registerDeclaredMcpServers(pi, config)` without a 3rd argument read only `process.env`.
- **Secrets (`meta.json` `secrets`):** `PiPackageAdapter.customizePlan()` appends `"Requires environment variables (<names>) for the bundled Pi MCP extension."` to `securityWarnings` when secrets are declared. `pi-runtime.js` fails closed (skips registering a server) if any referenced `${VAR}` is unset or empty.
- **Permission mapping ([permissions.md](../../build/adapters/earendil.pi.package/permissions.md)):** Verified by `verifyPermissionMatrix()` on every `emit()`.

| Canonical Permission | Level | Native Mapping (`earendil.pi.package`) | Enforcement Notes |
|---|---:|---|---|
| `read-only` | 1 | `pi --tools read,grep,find,ls` | Restricts session to read-only built-in tools |
| `restricted-shell` | 2 | Scoped `--tools` / `--exclude-tools` or extension gate | Never mapped to unrestricted shell auto-approval |
| `approval-required` | 2 | Interactive confirmation or extension `tool_call` hook | User approval required before mutating actions |
| `tool-exclusion` | 1 | `--exclude-tools <list>` | Explicitly disables specified built-in or extension tools |
| `auth-required` | 2 | `${VAR}` interpolation in `.pi/mcp.json` / `~/.pi/agent/mcp.json` | Pi packages do not embed secrets |

---

## 5. Local Validation & Deployment

- **Unit, MCP runtime, and behavioral CLI tests:**
  ```bash
  corepack pnpm test build/adapters/earendil.pi.package/index.test.ts
  corepack pnpm test build/mcp/mcp.test.ts
  corepack pnpm test tests/integration/cli-behavioral.test.ts
  corepack pnpm release-gate
  ```
- **Isolated Pi verification from `out-npm/` (`AGENTS.md`):** Use `PI_CODING_AGENT_DIR=/tmp/pi-test` (with copied model/auth files and `"packages": []` in `settings.json`):
  ```bash
  PI_CODING_AGENT_DIR=/tmp/pi-test pi install ./out-npm/dockhand-gitops/earendil.pi.package
  DOCKHAND_MCP_URL="https://example.invalid/mcp" DOCKHAND_MCP_AUTH_TOKEN="test-token" \
    PI_CODING_AGENT_DIR=/tmp/pi-test pi -p --no-session --no-mcp --mode json "Reply OK"
  ```
- **Marketplace & distribution:**
  - Included in `marketplaces/catalog.json` (`channelPath: "out-npm/<plugin>/earendil.pi.package"`, [catalog.ts](../../build/release/catalog.ts)); excluded from root harness catalogs (`.github/plugin/`, `.claude-plugin/`, `.cursor-plugin/`, `.agents/plugins/`).
  - Published to npm (`NPM_TARGETS` in [publish.ts](../../build/publish.ts)) as `@angrythundrwafl/<plugin>`: preview via `corepack pnpm publish:npm -- --dry-run` or automated OIDC Trusted Publishing via [publish-npm.yml](../../.github/workflows/publish-npm.yml) and [release-plugin.yml](../../.github/workflows/release-plugin.yml). Also installable directly via `pi install <path>` or git URL (`repository` field).

---

## 6. Quirks & `unverified` Gaps

1. **Offline CLI vs. live LLM checks:** `tests/integration/cli-behavioral.test.ts` verifies `pi install`, `pi list`, and dynamic loading/invocation of `extensions/index.js` (missing vs. present `DOCKHAND_MCP_*` env vars), while live `pi -p` skill activation and `--tools`/`--exclude-tools` permission enforcement remain unexercised in CI.
2. **Hardcoded `package.json` `files` and `pi.*` keys:** `PiPackageAdapter` only publishes `skills`, `references`, `extensions`, and root docs (`README.md`, `LICENSE`, `CHANGELOG.md`), and only populates `pi.skills` and `pi.extensions`—files under `prompts/` or `themes/` would not be published or registered.
3. **Unconditional `mcp-runtime.js` copy:** When `overrides/earendil.pi.package/extensions/` exists without `agent-plugin/mcp.json` or `mcp.spec.json`, `PiPackageAdapter` always copies `extensions/mcp-runtime.js` even for non-MCP extensions.
4. **No automated peer/bundled dependency emission:** Unlike [harnesses.md](../harnesses.md) §4.4 guidance on `@earendil-works/*` peer dependencies vs bundled `node_modules`, `PiPackageAdapter` emits neither (`pi-runtime.js` uses Node built-ins only).
5. **Remaining `unknown` dimensions:** `pluginRootExpansion`, `agents`, `commands`, `rules`, and `hooks` remain `unknown`.
