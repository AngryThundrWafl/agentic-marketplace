# GitHub Copilot CLI (`github.copilot.cli`)

> **Standing:** Implemented (`CopilotCliAdapter` in [index.ts](../../build/adapters/github.copilot.cli/index.ts), `agent-plugins-1.0`). Portable Agent Plugins 1.0.0 root copied with `sharedReferences` materialization; MCP transports and canonical components are `unknown`/unhandled.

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
| Target ID | `github.copilot.cli` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Vendor / Product / Surface | `GitHub` / `Copilot CLI` / `cli` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Package Formats | `agent-plugins-1.0` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Reverse-Domain Namespace | `com.github.copilot` | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Documentation URL | https://docs.github.com/en/copilot/reference/plugin-and-marketplace-reference | [harnesses.yaml](../../capabilities/harnesses.yaml) |
| Adapter Status | Implemented (`CopilotCliAdapter`, `0.1.0`) | [index.ts](../../build/adapters/github.copilot.cli/index.ts) |
| Tested Runtime Version | `1.0.114` (CI installs `@github/copilot@1.0.116`) | [evidence](../../capabilities/evidence/github.copilot.cli.agent-plugins-1.0.json), [setup-repo](../../.github/actions/setup-repo/action.yml) |
| Last Verified Date | `2026-11-25` | [evidence](../../capabilities/evidence/github.copilot.cli.agent-plugins-1.0.json) |

### Capability Matrix ([features.yaml](../../capabilities/features.yaml))

| Dimension | Status | Notes |
|---|---|---|
| `agentPlugins10` | `standard` | Verified via `copilot plugin install <path-to-agent-plugin/>` + `copilot plugin list` |
| `agentSkills` | `standard` | `budgets.skillDescriptionMaxChars`: `1024` (no separate `agentSkills` evidence JSON) |
| `pluginRootExpansion` | `unknown` | Untested against Copilot CLI runtime |
| `mcpStdio` / `mcpStreamableHttp` / `mcpSse` | `unknown` | Untested against Copilot CLI runtime |
| `agents` / `commands` / `rules` / `hooks` | `unknown` | Untested against Copilot CLI runtime |

---

## 2. Emitted `dist/` Layout & Manifest

`CopilotCliAdapter.emitTargetFiles()` copies `plugins/<plugin>/agent-plugin/` recursively to `dist/<plugin>/github.copilot.cli/` and runs `materializeSharedReferences()`, while `BaseHarnessAdapter.emit()` and `writeReleaseBundle()` add the compatibility and release files. Unlike native adapters, `CopilotCliAdapter` does **not** copy root `README.md` or `LICENSE`.

```text
dist/<plugin>/github.copilot.cli/
├── plugin.json                  # Copied from agent-plugin/plugin.json
├── skills/
│   └── <skill-name>/
│       ├── SKILL.md             # Relative links rewritten if sharedDir is set
│       └── references/          # Skill-local references/scripts/assets
├── references/<sharedDir>/      # Present when meta.json sharedReferences sets sharedDir
├── mcp.json                     # Present only if agent-plugin/mcp.json exists
├── com.github.copilot/          # Present only if agent-plugin/com.github.copilot/ exists
├── compatibility.json           # Generated compatibility & loss report
├── COMPATIBILITY.md             # Human-readable compatibility report
├── manifest.json                # Input/output SHA-256 content-hash manifest
├── bom.cdx.json                 # CycloneDX 1.6 JSON SBOM
├── SHA256SUMS                   # Sorted SHA-256 checksums
└── provenance.json              # Build + lockfile + Sigstore verify command
```

### Manifest Rules (`plugin.json`)

- **Path:** `plugin.json` at the emitted root ([plugin.schema.json](../../schemas/plugin.schema.json), `additionalProperties: false`).
- **Required fields:** `$schema` (`https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`) and `name` (1–64 lowercase `[a-z0-9.-]`, start/end alphanumeric, no `--` or `..`).
- **Optional fields:** `version` (SemVer required by repo validation in [validate-plugins.ts](../../build/validate-plugins.ts)), `description`, `author` (`{ name, email, url }`), `homepage`, `repository`, `license`, `keywords`, `extensions` (reverse-domain map such as `extensions["com.github.copilot"]`).
- **Strict portable root:** Source validation rejects any top-level entry in `agent-plugin/` other than `plugin.json`, `skills/`, `mcp.json`, or a valid reverse-domain directory. See [portable-contract.md](../portable-contract.md).

---

## 3. Component & Override Guide

When creating a plugin targeting `github.copilot.cli`:

1. **Declare target in `meta.json`:** Set `"id": "github.copilot.cli"`, `"minVersion": "1.0.0"`, and `"packageFormat": "agent-plugins-1.0"`.
2. **Skills (`agent-plugin/skills/<name>/SKILL.md`):** Validated for frontmatter `name` matching directory name, `description` (1–1024 chars), `compatibility` (<= 500 chars), and `< 500` body lines. `verifyEmittedSkillLinks()` fails the build if relative Markdown links in `SKILL.md` break or escape `outputDir`. Shared plugin-root docs declared via `meta.json` `sharedReferences` are copied into `skills/` or `<sharedDir>` (e.g., `references/pack/` in `prompt-engineering`).
3. **MCP (`agent-plugin/mcp.json`):** `CopilotCliAdapter` copies `agent-plugin/mcp.json` verbatim when present (no `emitTargetMcpArtifacts()` translation). Source validation ([validate-mcp.ts](../../build/validate-mcp.ts)) supports `stdio`, `streamable-http`, and `sse`, enforcing HTTPS for non-loopback HTTP, single-token `stdio` `command`, and no case-insensitive duplicate headers. Note: `dockhand-gitops` omits `mcp.json` because `mcp.json` forbids `${VAR}` endpoint URLs and embedded credentials; Copilot CLI users configure `~/.copilot/mcp-config.json` manually ([dockhand-gitops README](../../plugins/dockhand-gitops/README.md)).
4. **Agents, Commands, Rules, Hooks & Extensions:** `CopilotCliAdapter` does **not** translate `plugins/<name>/canonical/`. Any `canonical/` files must be marked `optional: true` and `unsupported` for `github.copilot.cli` in `meta.json` (or the build fails closed). Copilot-specific extensions belong inside `agent-plugin/com.github.copilot/` paired with `extensions["com.github.copilot"]` in `plugin.json` ([harnesses.md](../harnesses.md)).
5. **Overrides (`overrides/github.copilot.cli/`):** No shipped plugin has `overrides/github.copilot.cli/`, and `CopilotCliAdapter.emitTargetFiles()` does **not** call `copyOverrides()`. Adding files under `overrides/github.copilot.cli/` has no effect on the emitted package.

---

## 4. Variables, Secrets & Permissions

- **`${PLUGIN_ROOT}` / `${PLUGIN_DATA}`:** `pluginRootExpansion` is `unknown`. `CopilotCliAdapter` performs no variable rewriting; source validation in [validate-mcp.ts](../../build/validate-mcp.ts) rejects `PLUGIN_ROOT` and `PLUGIN_DATA` as keys inside `mcp.json` `env` maps.
- **Secrets (`meta.json` `secrets`):** Declarations such as `DOCKHAND_MCP_URL` and `DOCKHAND_MCP_AUTH_TOKEN` (`provisioning: "env"`) trigger a `securityWarnings` entry in `compatibility.json`, `COMPATIBILITY.md`, and `.github/plugin/marketplace.json`. Hardcoded secrets fail `scanDirectoryForSecrets()`.
- **Permission mapping ([permissions.md](../../build/adapters/github.copilot.cli/permissions.md)):** Verified by `verifyPermissionMatrix()` on every `emit()`.

| Canonical Permission | Level | Native Mapping (`github.copilot.cli`) | Enforcement Notes |
|---|---:|---|---|
| `read-only` | 1 | Skill instructions + Copilot CLI tool approval prompts | `allowed-tools` is a hint only, never a security boundary |
| `restricted-shell` | 2 | **No equivalent — fail closed** | No portable skill-level shell allowlist |
| `approval-required` | 2 | Interactive user confirmation before mutating actions | Default Copilot CLI tool confirmation |
| `tool-exclusion` | 1 | **No equivalent — fail closed** | Enforce server-side (e.g. `MCP_TOOLS_ALLOW`) rather than `plugin.json` |
| `auth-required` | 2 | External env / `~/.copilot/mcp-config.json` | No secrets embedded in `dist/` |

---

## 5. Local Validation & Deployment

- **Unit & adapter tests:**
  ```bash
  corepack pnpm test build/adapters/github.copilot.cli/index.test.ts
  corepack pnpm validate:plugins
  ```
- **Behavioral CLI integration tests** (uses `createIsolatedCliEnv()` with temporary `HOME` and `XDG_*` dirs):
  ```bash
  corepack pnpm test tests/integration/portable-plugins.test.ts
  corepack pnpm test tests/integration/cli-behavioral.test.ts
  ```
- **Full release gate:** `corepack pnpm release-gate` (runs `typecheck`, `test`, `validate:plugins`, and `build`).
- **Marketplace catalogs ([catalog.ts](../../build/release/catalog.ts)):** Eligible (`!developmentOnly`, >=1 `exact` or `equivalent` component) `github.copilot.cli` builds populate `.github/plugin/marketplace.json`, `.cursor-plugin/marketplace.json`, `.agents/plugins/marketplace.json`, and `marketplaces/catalog.json`. When `MARKETPLACE_REPOSITORY` and `MARKETPLACE_RELEASE_REFS` are set, catalog entries switch from `./dist/<plugin>/github.copilot.cli` to immutable GitHub tag sources.
- **Distribution:** Git/marketplace distribution from `dist/<plugin>/github.copilot.cli/` (not published to npm; `NPM_TARGETS` in [publish.ts](../../build/publish.ts) excludes `github.copilot.cli`).

---

## 6. Quirks & `unverified` Gaps

1. **Local path install deprecation warning:** Copilot CLI `1.0.114` emits a deprecation warning for `copilot plugin install <local-path>`, favoring `plugin@marketplace` in future versions ([evidence](../../capabilities/evidence/github.copilot.cli.agent-plugins-1.0.json)).
2. **Evidence reference drift:** `capabilities/evidence/github.copilot.cli.agent-plugins-1.0.json` lists `testReference: "tests/portable-plugins-copilot.test.ts"`, whereas the actual test file is [portable-plugins.test.ts](../../tests/integration/portable-plugins.test.ts); `agentSkills: standard` in `features.yaml` also lacks its own separate evidence JSON.
3. **Untested runtime dimensions:** Behavioral tests only verify `copilot plugin install` and `copilot plugin list`; skill activation, `${PLUGIN_ROOT}`/`${PLUGIN_DATA}` expansion, `mcp.json` transports (`stdio`, `streamable-http`, `sse`), `com.github.copilot/` extensions, and approval/permission denial are all untested (`unknown`).
4. **Target `verifyTargetFiles()` scope:** Validates `plugin.json` against `schemas/plugin.schema.json` (and `BaseHarnessAdapter` checks containment and skill links), while `mcp.json` schema validation runs at source normalization time (`validatePluginDir`).
5. **90-day evidence window:** `lastVerifiedDate` (`2026-11-25`) triggers a build failure in `build/cli.ts` once > 90 days old against wall-clock `new Date()`.
