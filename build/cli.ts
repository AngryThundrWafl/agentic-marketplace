import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ClaudeCodeCliAdapter } from "./adapters/anthropic.claude-code.cli/index.ts";
import { CursorIdeAdapter } from "./adapters/anysphere.cursor.ide/index.ts";
import { PiPackageAdapter } from "./adapters/earendil.pi.package/index.ts";
import { CopilotCliAdapter } from "./adapters/github.copilot.cli/index.ts";
import { AntigravityAppAdapter } from "./adapters/google.antigravity.app/index.ts";
import { CodexCliAdapter } from "./adapters/openai.codex.cli/index.ts";
import { OpenCodeCliAdapter } from "./adapters/opencode.opencode.cli/index.ts";
import type { HarnessAdapter } from "./adapters/types.ts";
import { loadCapabilityRegistry } from "./capabilities/registry.ts";
import { writeContentManifestWithData } from "./emit/manifest.ts";
import type { TargetConfig } from "./model/component.ts";
import { normalizePlugin } from "./model/normalize.ts";
import { generateMarketplaces, type CatalogEntryInput } from "./release/catalog.ts";
import { writeReleaseBundle } from "./release/sbom.ts";
import { loadPluginValidators } from "./validate-plugins.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NPM_TARGET_IDS = new Set(["opencode.opencode.cli", "earendil.pi.package"]);

export interface FullBuildOptions {
  distDir?: string;
  npmOutDir?: string;
  marketplacesDir?: string;
  catalogRootDir?: string;
  repository?: string;
  releaseRefs?: Record<string, string>;
  preserveExistingReleaseRefs?: boolean;
  emitReleaseMetadata?: boolean;
  referenceNow?: Date;
}

export function resolveChannelSubdir(target: TargetConfig): string {
  if (NPM_TARGET_IDS.has(target.id)) {
    return target.id;
  }
  if (target.packageFormat === "agent-plugins-1.0") {
    return "portable";
  }
  switch (target.id) {
    case "anthropic.claude-code.cli":
      return "claude";
    case "anysphere.cursor.ide":
      return "cursor";
    case "google.antigravity.app":
      return "antigravity";
    case "openai.codex.cli":
      return "codex";
    default:
      return target.id;
  }
}

function toRelativeCatalogSource(catalogRootDir: string, outDir: string): string {
  const rawRel = path.relative(catalogRootDir, outDir).replace(/\\/g, "/");
  if (rawRel.length === 0) return ".";
  return path.isAbsolute(rawRel) || rawRel.startsWith(".") ? rawRel : `./${rawRel}`;
}

export async function runFullBuild(repoRoot = REPO_ROOT, options: FullBuildOptions = {}): Promise<void> {
  const validators = loadPluginValidators(repoRoot);
  const registry = loadCapabilityRegistry(repoRoot, validators.capability, options.referenceNow);
  if (registry.staleEvidence.length > 0) {
    const staleNames = registry.staleEvidence.map((e) => `${e.targetId}:${e.featureId}`).join(", ");
    console.warn(`WARNING: Stale capability evidence (> 90 days): ${staleNames}`);
  }

  const adapters = new Map<string, HarnessAdapter>([
    ["github.copilot.cli", new CopilotCliAdapter("working-tree", validators)],
    ["openai.codex.cli", new CodexCliAdapter("working-tree", validators)],
    ["anysphere.cursor.ide", new CursorIdeAdapter("working-tree", validators)],
    ["anthropic.claude-code.cli", new ClaudeCodeCliAdapter("working-tree", validators)],
    ["google.antigravity.app", new AntigravityAppAdapter("working-tree", validators)],
    ["opencode.opencode.cli", new OpenCodeCliAdapter("working-tree", validators)],
    ["earendil.pi.package", new PiPackageAdapter("working-tree", validators)],
  ]);

  const lockfilePath = path.join(repoRoot, "pnpm-lock.yaml");
  const lockfileHash = fs.existsSync(lockfilePath)
    ? crypto.createHash("sha256").update(fs.readFileSync(lockfilePath)).digest("hex")
    : "missing";

  const emitReleaseMetadata =
    options.emitReleaseMetadata ?? process.env.MARKETPLACE_RELEASE_BUNDLE === "true";

  const pluginsDir = path.join(repoRoot, "plugins");
  const distDir = path.resolve(options.distDir ?? path.join(repoRoot, "dist"));
  const npmOutDir = path.resolve(options.npmOutDir ?? path.join(repoRoot, "out-npm"));
  const marketplacesDir = path.resolve(options.marketplacesDir ?? path.join(repoRoot, "marketplaces"));
  const catalogRootDir = path.resolve(options.catalogRootDir ?? repoRoot);

  // Clean distDir & npmOutDir before emitting so removed/renamed targets never leave stale dirs
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });
  fs.rmSync(npmOutDir, { recursive: true, force: true });
  fs.mkdirSync(npmOutDir, { recursive: true });

  const pluginEntries = fs
    .readdirSync(pluginsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const catalogEntries: CatalogEntryInput[] = [];

  for (const entry of pluginEntries) {
    const pluginDir = path.join(pluginsDir, entry.name);
    const plugin = normalizePlugin(pluginDir, validators);
    const emittedChannels = new Map<string, Promise<void>>();

    for (const target of plugin.targets) {
      const adapter = adapters.get(target.id);
      if (!adapter) {
        throw new Error(`No adapter registered for target "${target.id}" in plugin "${plugin.name}"`);
      }

      const plan = adapter.plan(plugin, target, registry);
      if (plan.blockingFailures.length > 0) {
        throw new Error(
          `Translation plan failed for (${plugin.name}, ${target.id}): ${plan.blockingFailures.join("; ")}`,
        );
      }

      const isNpmTarget = NPM_TARGET_IDS.has(target.id);
      const channel = resolveChannelSubdir(target);
      const outDir = isNpmTarget
        ? path.join(npmOutDir, plugin.name, target.id)
        : path.join(distDir, plugin.name, channel);
      const channelKey = `${isNpmTarget ? "npm" : "git"}:${plugin.name}:${channel}`;

      let emitPromise = emittedChannels.get(channelKey);
      if (!emitPromise) {
        emitPromise = (async () => {
          const emission = await adapter.emit(plan, pluginDir, outDir, { emitReleaseMetadata });
          const verifyRes = await adapter.verify(outDir, {
            requireReleaseMetadata: emitReleaseMetadata,
          });
          if (!verifyRes.ok) {
            throw new Error(
              `Verification failed for (${plugin.name}, ${target.id}): ${verifyRes.errors.join("; ")}`,
            );
          }

          if (emitReleaseMetadata) {
            const manifestObj = writeContentManifestWithData(outDir, pluginDir, {
              plugin: plan.plugin.name,
              version: plan.plugin.version,
              target: target.id,
              adapterVersion: adapter.version,
              capabilityRegistryVersion: adapter.capabilityRegistryVersion,
            }).manifest;
            writeReleaseBundle(outDir, manifestObj, lockfileHash);
          } else {
            // Keep source emission deterministic without leftover metadata files
            void emission;
          }
        })();
        emittedChannels.set(channelKey, emitPromise);
      }

      const dryPlan = await adapter.dryRun(plan);
      const report = (await import("./translate/compatibility.ts")).generateCompatibilityReport(dryPlan);
      await emitPromise;

      const localSourcePath = toRelativeCatalogSource(catalogRootDir, outDir);
      const repoSourcePath = isNpmTarget
        ? `out-npm/${plugin.name}/${target.id}`
        : `dist/${plugin.name}/${channel}`;

      catalogEntries.push({
        report,
        description: plugin.description,
        developmentOnly: plugin.developmentOnly,
        hasSecrets: plugin.secrets.length > 0,
        sourcePath: localSourcePath,
        repoSourcePath,
      });
    }
  }

  catalogEntries.sort((a, b) =>
    `${a.report.plugin.name}/${a.report.target}`.localeCompare(`${b.report.plugin.name}/${b.report.target}`),
  );

  let releaseRefs = options.releaseRefs;
  if (releaseRefs === undefined) {
    const releaseRefsRaw = process.env.MARKETPLACE_RELEASE_REFS;
    if (releaseRefsRaw) {
      try {
        const parsed: unknown = JSON.parse(releaseRefsRaw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("Expected a JSON object mapping plugin names to release refs");
        }
        releaseRefs = parsed as Record<string, string>;
      } catch (err) {
        throw new Error(
          `Invalid MARKETPLACE_RELEASE_REFS JSON: ${err instanceof Error ? err.message : String(err)}`,
          { cause: err },
        );
      }
    }
  }

  const repository = options.repository ?? process.env.MARKETPLACE_REPOSITORY;
  const preserveExistingReleaseRefs =
    options.preserveExistingReleaseRefs ?? process.env.MARKETPLACE_PRESERVE_EXISTING_REFS === "true";

  generateMarketplaces(catalogEntries, marketplacesDir, {
    catalogRootDir,
    ...(repository ? { repository } : {}),
    ...(releaseRefs ? { releaseRefs } : {}),
    preserveExistingReleaseRefs,
  });

  console.log(`Build & release gate PASSED for ${catalogEntries.length} (plugin, target) entries.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const { values } = parseArgs({
    args: args[0] === "--" ? args.slice(1) : args,
    options: {
      "release-bundle": { type: "boolean" },
    },
    strict: false,
  });
  runFullBuild(REPO_ROOT, {
    ...(values["release-bundle"] ? { emitReleaseMetadata: true } : {}),
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
