import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ClaudeCodeCliAdapter } from "./adapters/anthropic.claude-code.cli/index.ts";
import { PiPackageAdapter } from "./adapters/earendil.pi.package/index.ts";
import { CopilotCliAdapter } from "./adapters/github.copilot.cli/index.ts";
import { AntigravityAppAdapter } from "./adapters/google.antigravity.app/index.ts";
import { OpenCodeCliAdapter } from "./adapters/opencode.opencode.cli/index.ts";
import type { HarnessAdapter } from "./adapters/types.ts";
import { loadCapabilityRegistry } from "./capabilities/registry.ts";
import { normalizePlugin } from "./model/normalize.ts";
import { generateMarketplaces, type CatalogEntryInput } from "./release/catalog.ts";
import { writeReleaseBundle } from "./release/sbom.ts";
import { loadPluginValidators } from "./validate-plugins.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export interface FullBuildOptions {
  distDir?: string;
  marketplacesDir?: string;
  catalogRootDir?: string;
  repository?: string;
  releaseRefs?: Record<string, string>;
  preserveExistingReleaseRefs?: boolean;
}

export async function runFullBuild(repoRoot = REPO_ROOT, options: FullBuildOptions = {}): Promise<void> {
  const validators = loadPluginValidators(repoRoot);
  const registry = loadCapabilityRegistry(repoRoot, validators.capability);
  if (registry.staleEvidence.length > 0) {
    const staleNames = registry.staleEvidence.map((e) => `${e.targetId}:${e.featureId}`).join(", ");
    throw new Error(`Stale capability evidence (> 90 days): ${staleNames}`);
  }

  const adapters = new Map<string, HarnessAdapter>([
    ["github.copilot.cli", new CopilotCliAdapter("working-tree", validators)],
    ["anthropic.claude-code.cli", new ClaudeCodeCliAdapter("working-tree", validators)],
    ["google.antigravity.app", new AntigravityAppAdapter("working-tree", validators)],
    ["opencode.opencode.cli", new OpenCodeCliAdapter("working-tree", validators)],
    ["earendil.pi.package", new PiPackageAdapter("working-tree", validators)],
  ]);

  const lockfilePath = path.join(repoRoot, "pnpm-lock.yaml");
  const lockfileHash = fs.existsSync(lockfilePath)
    ? crypto.createHash("sha256").update(fs.readFileSync(lockfilePath)).digest("hex")
    : "missing";

  const pluginsDir = path.join(repoRoot, "plugins");
  const distDir = path.resolve(options.distDir ?? path.join(repoRoot, "dist"));
  const marketplacesDir = path.resolve(options.marketplacesDir ?? path.join(repoRoot, "marketplaces"));
  const catalogRootDir = path.resolve(options.catalogRootDir ?? repoRoot);

  const buildTasks: Array<() => Promise<CatalogEntryInput>> = [];
  const pluginEntries = fs
    .readdirSync(pluginsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of pluginEntries) {
    const pluginDir = path.join(pluginsDir, entry.name);
    const plugin = normalizePlugin(pluginDir, validators);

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

      buildTasks.push(async () => {
        const outDir = path.join(distDir, plugin.name, target.id);
        const emission = await adapter.emit(plan, pluginDir, outDir);
        const verifyRes = await adapter.verify(outDir);
        if (!verifyRes.ok) {
          throw new Error(`Verification failed for (${plugin.name}, ${target.id}): ${verifyRes.errors.join("; ")}`);
        }

        writeReleaseBundle(outDir, emission.manifest, lockfileHash);

        const rawRel = path.relative(catalogRootDir, outDir).replace(/\\/g, "/");
        const localSourcePath =
          rawRel.length === 0
            ? "."
            : path.isAbsolute(rawRel) || rawRel.startsWith(".")
              ? rawRel
              : `./${rawRel}`;

        return {
          report: emission.report,
          description: plugin.description,
          developmentOnly: plugin.developmentOnly,
          sourcePath: localSourcePath,
          repoSourcePath: `dist/${plugin.name}/${target.id}`,
        };
      });
    }
  }

  const catalogEntries = await Promise.all(buildTasks.map((task) => task()));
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
  console.log(`Build & release gate PASSED for ${catalogEntries.length} (plugin, target) artifacts.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runFullBuild().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
