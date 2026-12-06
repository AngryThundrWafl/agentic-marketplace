# Repository Agent Instructions

Work directly in the repository using tools, read files before editing or describing them so claims match current code, and batch independent read or search calls in parallel to minimize turns.

## Commands

Run verification from the repository root with `corepack pnpm` so workspace tooling and Node `--experimental-strip-types` flags resolve consistently:

- **Full gate (run before reporting code, schema, or plugin changes done):** `corepack pnpm release-gate` — runs `typecheck`, `test`, `validate:plugins`, and `build` in sequence so committed `dist/` and marketplace catalogs stay in sync.
- **Typecheck:** `corepack pnpm typecheck` (`tsc --noEmit`).
- **Full test suite:** `corepack pnpm test` (`vitest run`, 32 files) — runs unit tests under `build/**/*.test.ts` plus integration/eval suites under `tests/` (invoking globally installed `copilot`, `opencode`, and `pi` CLIs from `PATH` for behavioral tests).
- **Unit / integration subsets:** `corepack pnpm test:unit` (`vitest run build/`, fast unit & emit/verify tests without live CLIs) and `corepack pnpm test:integration` (`vitest run tests/integration/`, live CLI behavioral & full-build E2E tests).
- **Single test file:** `corepack pnpm test <path/to/file.test.ts>` (e.g., `corepack pnpm test build/sandbox/runner.test.ts` or `corepack pnpm test tests/integration/cli-behavioral.test.ts`; omit `--`, because passing `--` makes Vitest run all files instead of filtering).
- **Plugin validation:** `corepack pnpm validate:plugins` — checks fixtures and `plugins/*` schemas, MCP rules (`mcp.json` & `mcp.spec.json`), secrets, and symlink containment.
- **Build & catalog generation:** `corepack pnpm build` — regenerates lean committed `dist/<plugin>/<channel>/` (`portable`, `claude`, `cursor`, `antigravity`), gitignored npm builds in `out-npm/<plugin>/<target>/`, root marketplace catalogs (`.github/plugin/marketplace.json`, `.claude-plugin/marketplace.json`, `.cursor-plugin/marketplace.json`, `.agents/plugins/marketplace.json`), and `marketplaces/catalog.json`. Use `corepack pnpm build:release-bundle` to include SBOM, `SHA256SUMS`, `provenance.json`, `manifest.json`, and `compatibility.json`.
- **Capability evidence audit:** `corepack pnpm check:evidence` (or `--strict`) — checks 90-day capability evidence freshness independently of `pnpm build`.
- **Antigravity manifest validation:** `agy plugin validate ./plugins/<plugin>/agent-plugin` and `agy plugin validate ./dist/<plugin>/antigravity`.
- **Local skill evals (live LLM endpoint, separate from `release-gate`):** `OPENAI_MODEL="<model-id>" npx promptfoo@latest eval -c evals/promptfooconfig.yaml --no-cache` (or `--env-file evals/.env.local`; see [evals/README.md](evals/README.md) for OpenAI-compatible endpoint options).
- **npm publish dry-run:** `corepack pnpm publish:npm -- --dry-run` — previews `npm stage publish` for `earendil.pi.package` and `opencode.opencode.cli` packages under `out-npm/`.
- **Local Pi & OpenCode package testing (from `out-npm/`):** After `corepack pnpm build`, test built packages locally without publishing to npm or hardcoding secrets:
  - **Pi:** Create an isolated `PI_CODING_AGENT_DIR=/tmp/pi-test`, copy your `~/.pi/agent/{models.json,models-store.json,auth.json}` (and symlink `~/.pi/agent/extensions` if your provider uses local extensions), and copy `~/.pi/agent/settings.json` with `"packages": []` so only the local `out-npm/` build is loaded. Run `PI_CODING_AGENT_DIR=/tmp/pi-test pi install ./out-npm/dockhand-gitops/earendil.pi.package` (and `prompt-engineering`). Verify offline extension loading with `DOCKHAND_MCP_URL="https://example.invalid/mcp" DOCKHAND_MCP_AUTH_TOKEN="test-token" PI_CODING_AGENT_DIR=/tmp/pi-test pi -p --no-session --no-mcp --mode json "Reply OK"`, or test live MCP tool calls with `DOCKHAND_MCP_URL` + `DOCKHAND_MCP_AUTH_TOKEN` set and `--model <provider/model>`.
  - **OpenCode v2:** `opencode --standalone mcp list` and `GET /api/mcp` do not eagerly connect to remote MCP servers, and `opencode --standalone plugin list` queries `/api/plugin` before async `setup()` finishes (so it only confirms zero `PluginModule.LoadError` in stderr logs). To verify active plugin registration (`status: "active"`) and live MCP tool calls, use an isolated `XDG_CONFIG_HOME`/`XDG_CACHE_HOME`/`XDG_DATA_HOME`/`XDG_STATE_HOME` whose `opencode.jsonc` points `"plugins"` at `file://<repo>/out-npm/<plugin>/opencode.opencode.cli`, then query `/api/plugin` + `/api/skill` via `opencode serve` (or `opencode --server <url> plugin list` from the package directory) and run `opencode --standalone run --auto -m <provider/model> "..."` from `./out-npm/dockhand-gitops/opencode.opencode.cli`.
- **Search note:** `rg` is not installed in this environment, so use `grep -rn` or `find` for repository searches.

## Architecture Map

This monorepo separates authoring source, portable Agent Plugins 1.0.0 packages, emitted target outputs, and reusable adapters so changes stay isolated and reproducible. Read only the contract doc needed for your active task:

- `plugins/<name>/agent-plugin/` — portable Agent Plugins 1.0.0 package root (`plugin.json`, `skills/<skill>/SKILL.md`, optional `mcp.json`, reverse-domain dirs). Contract: [docs/portable-contract.md](docs/portable-contract.md).
- `plugins/<name>/canonical/` & `overrides/<target>/` — non-portable source and per-plugin native overrides declared in `plugins/<name>/meta.json`. Contract: [docs/canonical-and-build.md](docs/canonical-and-build.md).
- `build/adapters/<target>/` — reusable target translators (`github.copilot.cli`, `openai.codex.cli`, `anysphere.cursor.ide`, `anthropic.claude-code.cli`, `google.antigravity.app`, `opencode.opencode.cli`, `earendil.pi.package`) and 4-column `permissions.md` matrices (`Canonical Permission | Privilege Level | Native Mapping | Enforcement Notes`). Contract: [docs/harnesses.md](docs/harnesses.md).
- `capabilities/` — `harnesses.yaml`, `features.yaml`, and `evidence/*.json`. Contract: [docs/harnesses.md](docs/harnesses.md).
- `schemas/` — pinned Agent Plugins 1.0.0 schemas (`plugin.schema.json`, `mcp.schema.json`) and `schemas/internal/`.
- `build/**/*.test.ts` — co-located unit and adapter emit/verify Vitest suites alongside their source modules.
- `tests/` — cross-cutting integration suites (`integration/*.test.ts`), eval mock tests (`evals/*.test.ts`), shared `helpers/`, `fixtures/`, and `sandbox/`. Contract: [docs/testing.md](docs/testing.md).
- `evals/` — provider-agnostic Promptfoo skill evaluation suite (`promptfooconfig.yaml`, `skill-agent-provider.mjs`, `openai-grader-provider.mjs`). Guide: [evals/README.md](evals/README.md).
- `docs/harness-guides/` — progressive-disclosure hub for per-harness plugin authoring, capability comparison, and deployment. Entrypoint: [docs/harness-guides/README.md](docs/harness-guides/README.md).
- Full boundaries & invariants: [docs/architecture.md](docs/architecture.md), [docs/security.md](docs/security.md), [docs/releases.md](docs/releases.md).

## Conventions and Gotchas

- **90-day capability evidence window:** `build/capabilities/registry.ts` treats `lastVerifiedDate` older than 90 days (or unparseable) as stale. `build/cli.ts` defaults to wall-clock `new Date()` unless `FullBuildOptions.referenceNow` is passed, whereas tests pass a pinned `referenceNow` (such as `new Date("2026-11-25T12:00:00Z")`) so unit tests remain deterministic.
- **MCP validation rules:** `mcp.json` rejects `PLUGIN_ROOT` and `PLUGIN_DATA` keys in `env`, requires HTTPS for non-loopback HTTP endpoints, and rejects case-insensitive duplicate headers (`build/validate-mcp.ts`).
- **Synchronized plugin version bumps:** When modifying content in a shipped plugin skill, bump `version` consistently across `plugin.json`, `overrides/google.antigravity.app/.antigravity-plugin/plugin.json` (if present), `SKILL.md` `metadata.version`, `CHANGELOG.md`, `README.md`, regenerated `marketplaces/` (via `corepack pnpm build`), and version assertions in `tests/` so harnesses refresh cached packages.
- **Minimal scoped edits:** Keep changes within the requested scope so unrelated code, comments, and `docs/` contracts remain intact.

## Ask Before

Request explicit user confirmation before any destructive, hard-to-reverse, or externally visible action:

- Force-pushing, resetting published git history, deleting branches, or bypassing git hooks.
- Publishing packages to npm (`corepack pnpm publish:npm` without `--dry-run`).
- Updating `lastVerifiedDate` in `capabilities/evidence/*.json` without running the target runtime verification.
- Editing pinned upstream schemas (`schemas/plugin.schema.json`, `schemas/mcp.schema.json`).
- Invoking live `dockhand-gitops` container lifecycle tools (`start_container`, `stop_container`, `restart_container`, `pause_container`, `unpause_container`) or probing external homelab endpoints.

## Final Checklist

1. Keep edits inside the requested scope and follow the three-roots separation (`plugins/<name>/`, `plugins/<name>/agent-plugin/`, `dist/<plugin>/<channel>/` and `out-npm/<plugin>/<target>/`).
2. Verify single tests with `corepack pnpm test <path/to/file.test.ts>` (no `--`).
3. Pass `corepack pnpm release-gate` before reporting code, schema, or plugin changes done.
