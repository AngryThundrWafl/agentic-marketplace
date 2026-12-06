# Generated Artifacts, Distribution, and Versioning

> **Parent contract:** [architecture.md](architecture.md) (boundaries and invariants win on conflict).

---

## 1. Output policy

Generated output MUST never become a second source of truth. Release bundles (`corepack pnpm build:release-bundle` / tag CI) MUST be reproducibly generated, validated, and retained, with:

- a content-hash manifest (`manifest.json`) listing every input file + hash and every output file + hash;
- the compatibility report (`compatibility.json` + `COMPATIBILITY.md`);
- the SBOM (**CycloneDX 1.6 JSON**, `bom.cdx.json`) and provenance bundle (`provenance.json`), with **Sigstore Cosign keyless OIDC** detached `.sig` / `.bundle` signatures alongside `SHA256SUMS` checksums (`cosign verify-blob --bundle <artifact>.bundle <artifact>`).

Lean working-tree builds (`corepack pnpm build`) commit only the channel-split plugin packages under `dist/<plugin>/<channel>/` (`portable`, `claude`, `cursor`, `antigravity`) and emit npm packages into gitignored `out-npm/<plugin>/<target>/`, keeping release metadata out of everyday branch diffs. If any of those three release-bundle components is missing or stale in a release archive, the artifact is not a release.

---

## 2. Commit vs. Exclude

- **Commit:** `plugins/<plugin-name>/` (`agent-plugin/`, `canonical/`, `overrides/`, `meta.json`, `mcp.spec.json`, `assets/`, docs), `build/` (including `build/adapters/`), `capabilities/` (including `evidence/`), `schemas/`, repo-level `tests/`, `evals/`, `docs/`, `pnpm-lock.yaml`, CI-verified lean channel outputs under `dist/<plugin>/<channel>/` (never hand-edited), root marketplace catalogs (`.github/plugin/marketplace.json`, `.claude-plugin/marketplace.json`, `.cursor-plugin/marketplace.json`, `.agents/plugins/marketplace.json`), and `marketplaces/catalog.json`.
- **Never commit:** gitignored npm build outputs (`out-npm/`), temporary staging directories, intermediate normalized JSON, local caches, `node_modules/`, or test runtime state.

---

## 3. Publish and marketplace generation

Publish versioned artifacts per target capability (portable Agent Plugins packages, Claude Code plugin distributions, Codex/ChatGPT marketplace or ZIP bundles, Cursor plugin distributions, Copilot marketplace packages, Antigravity packages, Pi npm packages, OpenCode npm packages, and direct Git skills distribution from `agent-plugin/skills/`).

The marketplace generator MUST:

- emit target-valid catalog schemas (e.g. `.claude-plugin/marketplace.json`, `.cursor-plugin/marketplace.json`, `.agents/plugins/`);
- use valid source URLs/paths and immutable version references where supported;
- derive target compatibility metadata directly from `compatibility.json` (never hand-written claims);
- exclude development-only plugins (`developmentOnly: true` in `meta.json`) and any plugin with zero `exact` / `equivalent` components for that target.

---

## 4. Plugin & adapter SemVer

Independent SemVer per plugin and per adapter. Whether a build/adapter change requires a plugin version bump is determined mechanically by comparing output hashes (`build/release/check-hash-bumps.ts`, supporting both `manifest.json` release bundles and lean working-tree channels). Spec upgrades (e.g. Agent Plugins `1.0.0` → `1.1.0`) are explicit migrations with pinned schemas, compatibility tests, and loss reports.
