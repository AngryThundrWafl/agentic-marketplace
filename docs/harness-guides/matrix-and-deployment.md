# Cross-Harness Comparison Matrix & Deployment Guide

> **Contracts:** [architecture.md](../architecture.md), [portable-contract.md](../portable-contract.md), [canonical-and-build.md](../canonical-and-build.md), [harnesses.md](../harnesses.md), [releases.md](../releases.md), [security.md](../security.md), [testing.md](../testing.md).

## Table of Contents

- [1. Core Similarities & Repository Invariants](#1-core-similarities--repository-invariants)
- [2. Cross-Harness Comparison Matrix](#2-cross-harness-comparison-matrix)
- [3. Unified Plugin Creation Decision Tree](#3-unified-plugin-creation-decision-tree)
- [4. Deployment & Release Pipeline](#4-deployment--release-pipeline)

---

## 1. Core Similarities & Repository Invariants

All plugins and target builds share five architectural invariants enforced by [validate-plugins.ts](../../build/validate-plugins.ts), [normalize.ts](../../build/model/normalize.ts), and [plan.ts](../../build/translate/plan.ts):

1. **Three-roots separation:** Authoring source lives in `plugins/<name>/` (with non-portable source in `canonical/` and `overrides/<target>/`), the portable Agent Plugins 1.0.0 root lives in `plugins/<name>/agent-plugin/`, and generated target outputs live in `dist/<plugin>/<target>/`. Reusable translators live only in `build/adapters/<target>/`.
2. **Shared portable Skills & MCP core:** Portable skills under `agent-plugin/skills/<skill-name>/SKILL.md` share Agent Skills validation (`name` 1–64 chars matching directory name, `description` 1–1024 chars, `compatibility` <= 500 chars, `< 500` body lines). Portable `agent-plugin/mcp.json` enforces explicit `type` (`stdio | streamable-http | sse`), HTTPS for non-loopback HTTP, no case-insensitive duplicate headers, and no `PLUGIN_ROOT`/`PLUGIN_DATA` keys in `env` ([validate-mcp.ts](../../build/validate-mcp.ts)).
3. **Shared `sharedReferences` & link integrity:** Plugin-root reference packs declared in `meta.json` `sharedReferences` are materialized by [shared-references.ts](../../build/emit/shared-references.ts) (per-skill or once under `<sharedDir>` with rewritten relative links), and `BaseHarnessAdapter.verifyEmittedSkillLinks()` fails any build with broken or escaping relative Markdown links.
4. **Explicit `meta.json` translation & fail-closed security:** Every `canonical/` and `overrides/` file MUST be declared in `meta.json` ([meta.schema.json](../../schemas/internal/meta.schema.json)) with per-target statuses (`exact | equivalent | partial | unsupported | unsafe`). Required `unsupported` components, undeclared `partial` `omittedFeatures`, missing `equivalent` test references, `unsafe` statuses, leaked secrets ([secrets-scan.ts](../../build/secrets-scan.ts)), or privilege-escalating `permissions.md` rows ([permissions.ts](../../build/translate/permissions.ts)) fail closed.
5. **Synchronized SemVer & release gate:** Plugin version bumps MUST stay synchronized across `agent-plugin/plugin.json`, `overrides/google.antigravity.app/.antigravity-plugin/plugin.json` (if present), `SKILL.md` `metadata.version`, and `CHANGELOG.md` ([verify-version-sync.ts](../../build/release/verify-version-sync.ts)), verified alongside output-hash checks ([check-hash-bumps.ts](../../build/release/check-hash-bumps.ts)), 90-day capability evidence freshness ([registry.ts](../../build/capabilities/registry.ts)), and `corepack pnpm release-gate`.

---

## 2. Cross-Harness Comparison Matrix

Capability statuses below come directly from [harnesses.yaml](../../capabilities/harnesses.yaml), [features.yaml](../../capabilities/features.yaml), [evidence/](../../capabilities/evidence), and the adapter implementations under `build/adapters/`.

| Dimension | `github.copilot.cli` | `anthropic.claude-code.cli` | `google.antigravity.app` | `opencode.opencode.cli` | `earendil.pi.package` | `openai.codex.cli` |
|---|---|---|---|---|---|---|
| **Adapter Standing** | Implemented (`CopilotCliAdapter`) | Implemented (`ClaudeCodeCliAdapter`) | Implemented (`AntigravityAppAdapter`) | Implemented (`OpenCodeCliAdapter`) | Implemented (`PiPackageAdapter`) | **Registered-only** (no adapter in `build/adapters/`) |
| **Package Format** | `agent-plugins-1.0` | `claude-native` | `antigravity-native` | `opencode-native` | `pi-package` | `agent-plugins-1.0`, `codex-native` |
| **Emitted Manifest** | `plugin.json` | `.claude-plugin/plugin.json` | `.antigravity-plugin/plugin.json` | `opencode.json`, `index.js`, `package.json` | `package.json` (`"pi"` + `"pi-package"`) | None emitted |
| **`agent-plugins-1.0`** | `standard` | `unsupported` | `unknown` | `unsupported` | `unsupported` | `unknown` |
| **Skill Discovery Path** | `skills/<name>/SKILL.md` (`standard`) | `skills/<name>/SKILL.md` (`unknown`) | `skills/<name>/SKILL.md` (`unknown`) | `.opencode/skills/<name>/SKILL.md` (`native`) | `skills/<name>/SKILL.md` (`native`) | `unknown` |
| **MCP Config & Transports** | Copies `mcp.json` verbatim (`stdio`/`http`/`sse` all `unknown`) | `.mcp.json` (`stdio`, `http`, `sse` translated; all `unknown`) | `mcp_config.json` (`stdio`, `serverUrl`; all `unknown`) | `opencode.json` `mcp.servers` (`streamableHttp`: `native`; `stdio`/`sse`: `unknown`) | `extensions/index.js` shim (`mcpStdio`/`Http`/`Sse` natively `unsupported`) | `unknown` |
| **`${PLUGIN_ROOT}` / `${PLUGIN_DATA}`** | `unknown` (copied verbatim) | `unknown` (no rewrite) | `unknown` (excluded from `variables`) | `unknown` (`${VAR}` -> `{env:VAR}`, preserves `PLUGIN_*`; `index.js` uses `import.meta.url`) | `unknown` natively; auto-generated `extensions/index.js` supplies fallbacks | `unknown` |
| **Agents / Commands / Rules / Hooks** | All `unknown`; use `com.github.copilot/` (no `canonical/` copy) | All `unknown`; adapter copies `canonical/{agents,commands,rules,hooks}` | All `unknown`; no `canonical/` copy | All `unknown`; adapter copies `canonical/{agents,commands}` only | All `unknown`; no `canonical/` copy (TS/JS `extensions/` native) | All `unknown` |
| **Override Mechanism** | `agent-plugin/com.github.copilot/` (`copyOverrides()` not called) | `overrides/anthropic.claude-code.cli/` (e.g. `.mcp.json`) | `overrides/google.antigravity.app/` (`.antigravity-plugin/plugin.json` required) | `overrides/opencode.opencode.cli/` (`opencode.json` merged; `index.js`/`package.json` overwritten) | `overrides/earendil.pi.package/` (e.g. `extensions/index.js`) | None implemented |
| **Permission Model** | [permissions.md](../../build/adapters/github.copilot.cli/permissions.md): interactive prompts; `restricted-shell` & `tool-exclusion` fail closed | [permissions.md](../../build/adapters/anthropic.claude-code.cli/permissions.md): `allowed-tools`, scoped `Bash(...)`, `disallowedTools`; MCP/hooks un-sandboxed | [permissions.md](../../build/adapters/google.antigravity.app/permissions.md): `enabledTools`, `variables`, UI confirmation; `restricted-shell` fails closed | [permissions.md](../../build/adapters/opencode.opencode.cli/permissions.md): `opencode.json` `permission` (`ask`/`deny`/scoped `bash`), `{env:VAR}` | [permissions.md](../../build/adapters/earendil.pi.package/permissions.md): `--tools`, `--exclude-tools`, `tool_call` hook, `.pi/mcp.json` | No `permissions.md` |
| **Distribution Channel** | Git/marketplace (`.github/plugin/`, `.cursor-plugin/`, `.agents/plugins/`) | Git/marketplace (`.claude-plugin/marketplace.json`) | Git tree URL (`agy plugin install`) + `marketplaces/catalog.json` | **npm** (`@scope/<name>-opencode`), GitHub Release tarball, `marketplaces/catalog.json` | **npm** (`@scope/<name>`), Git/local (`pi install`), `marketplaces/catalog.json` | None emitted (`.agents/plugins/` aliases Copilot build) |

---

## 3. Unified Plugin Creation Decision Tree

Follow this ordered translation path ([harnesses.md](../harnesses.md) §4.3) when authoring a new plugin:

```text
1. Portable Core (plugins/<name>/agent-plugin/)
   ├── Always author: plugin.json ($schema 1.0.0 + SemVer) + skills/<skill>/SKILL.md
   └── Static non-secret MCP? -> Add agent-plugin/mcp.json (no ${VAR} URLs or credentials)
         |
         v
2. Reverse-Domain Extension (agent-plugin/<reverse-domain>/)
   └── Need Copilot-specific files on agent-plugins-1.0?
       -> Add agent-plugin/com.github.copilot/ + extensions["com.github.copilot"] in plugin.json
         |
         v
3. Canonical Source (plugins/<name>/canonical/)
   └── Need shared agents/commands/rules/hooks across Claude/OpenCode?
       -> Place under canonical/{agents,commands,rules,hooks}/
       -> Note: Copilot, Antigravity, and Pi skip canonical/; mark optional + unsupported there
         |
         v
4. Per-Target Native Overrides (plugins/<name>/overrides/<target>/)
   ├── google.antigravity.app target? -> REQUIRED: .antigravity-plugin/plugin.json (+ logo.svg)
   ├── Remote MCP with ${VAR} URL / auth headers? -> Omit portable mcp.json and add:
   │     ├── overrides/anthropic.claude-code.cli/.mcp.json
   │     ├── overrides/google.antigravity.app/mcp_config.json
   │     ├── overrides/opencode.opencode.cli/opencode.json
   │     └── overrides/earendil.pi.package/extensions/index.js
   └── Declare EVERY canonical/ and overrides/ file in meta.json components[]
         |
         v
5. Unsupported Targets & Loss Reporting
   └── Target cannot represent a component?
       -> Mark component optional: true + "unsupported" for that target in meta.json
       -> If required (optional: false) or "unsafe", buildTranslationPlan() fails closed
```

---

## 4. Deployment & Release Pipeline

### 4.1 Build, Provenance & Catalog Generation (`corepack pnpm build`)

`runFullBuild()` in [cli.ts](../../build/cli.ts) executes the release assembly pipeline deterministically:

1. **Evidence freshness check:** Rejects the build if any entry in `capabilities/evidence/*.json` has a `lastVerifiedDate` older than 90 days relative to wall-clock `new Date()`.
2. **Plan, emit & verify:** Normalizes each `plugins/<name>/`, validates against `schemas/`, runs `adapter.plan()` -> `adapter.emit()` -> `adapter.verify()` into `dist/<plugin>/<target>/`.
3. **Compatibility & release bundle ([sbom.ts](../../build/release/sbom.ts)):** Writes `compatibility.json` + `COMPATIBILITY.md`, `manifest.json` (input + output SHA-256 hashes + `pnpm-lock.yaml` hash), CycloneDX 1.6 `bom.cdx.json`, `SHA256SUMS`, and `provenance.json` (including the Sigstore verify command `cosign verify-blob --bundle SHA256SUMS.bundle SHA256SUMS`).
4. **Marketplace catalog generation ([catalog.ts](../../build/release/catalog.ts)):** Excludes `developmentOnly: true` plugins and targets with zero `exact`/`equivalent` components, then writes:
   - `marketplaces/catalog.json` — unified catalog across all eligible targets.
   - `.claude-plugin/marketplace.json` — built from `anthropic.claude-code.cli`.
   - `.github/plugin/marketplace.json`, `.cursor-plugin/marketplace.json`, and `.agents/plugins/marketplace.json` — built from `github.copilot.cli`.
   - Setting `MARKETPLACE_REPOSITORY`, `MARKETPLACE_RELEASE_REFS`, and `MARKETPLACE_PRESERVE_EXISTING_REFS=true` rewrites relative `./dist/...` sources to immutable `{ source: "github", repo, ref, path }` entries.

### 4.2 CI, npm Publishing & Tag Releases

| Stage / Trigger | Script / Workflow | Behavior |
|---|---|---|
| Local / PR validation | `corepack pnpm release-gate` & [ci.yml](../../.github/workflows/ci.yml) | Runs `typecheck`, `test` (21 files including live `copilot`, `opencode`, `pi` behavioral tests), `validate:plugins`, `build`, `git diff --exit-code` on generated outputs, and [check-hash-bumps.ts](../../build/release/check-hash-bumps.ts). |
| npm publish preview | `corepack pnpm publish:npm -- --dry-run` ([publish.ts](../../build/publish.ts)) | Discovers `package.json` under `dist/*/{earendil.pi.package,opencode.opencode.cli}` (`NPM_TARGETS`) and runs `npm stage publish --access public` (supports `--plugin`, `--tag`, `--skip-published`). |
| Plugin tag release | `<plugin>@v<semver>` ([release-plugin.yml](../../.github/workflows/release-plugin.yml)) | Runs `release-gate` + `verify-version-sync.ts --tag`, packages `.tar.gz` archives + `bom.cdx.json`/`SHA256SUMS`/`provenance.json`, signs blobs with Cosign keyless OIDC (`.bundle`), triggers [publish-npm.yml](../../.github/workflows/publish-npm.yml) (`latest` or `next`), creates the GitHub Release, and triggers [sync-marketplaces.yml](../../.github/workflows/sync-marketplaces.yml) for stable tags. |
| Marketplace release | `v<semver>` ([release-marketplace.yml](../../.github/workflows/release-marketplace.yml)) | Verifies `package.json` version and `verify-version-sync.ts --all`, packages and Cosign-signs all `dist/*/*` bundles, publishes npm targets, and creates a GitHub Release. |

### 4.3 Local Pre-Release Verification Checklist

1. Run `corepack pnpm verify:version-sync -- --all` and `corepack pnpm release-gate`.
2. Preview npm packages without publishing: `corepack pnpm publish:npm -- --dry-run`.
3. Validate Antigravity manifests when present: `agy plugin validate ./plugins/<plugin>/agent-plugin` and `agy plugin validate ./plugins/<plugin>/overrides/google.antigravity.app`.
4. Exercise built `dist/` packages in isolated `PI_CODING_AGENT_DIR` or `XDG_*` environments as documented in [AGENTS.md](../../AGENTS.md).
