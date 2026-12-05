import fs from "node:fs";
import path from "node:path";
import type { CompatibilityReport } from "../translate/compatibility.ts";

export interface CatalogEntryInput {
  report: CompatibilityReport;
  description: string;
  developmentOnly: boolean;
  sourcePath: string;
  repoSourcePath?: string;
  releaseRef?: string;
}

export interface MarketplaceOptions {
  catalogRootDir?: string;
  repository?: string;
  releaseRefs?: Record<string, string>;
  preserveExistingReleaseRefs?: boolean;
}

export function loadExistingReleaseRefs(marketplacesDir: string): Record<string, string> {
  const catalogPath = path.join(marketplacesDir, "catalog.json");
  if (!fs.existsSync(catalogPath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(catalogPath, "utf8")) as {
      entries?: Array<{ plugin?: unknown; releaseRef?: unknown }>;
    };
    const refs: Record<string, string> = {};
    for (const entry of parsed.entries ?? []) {
      if (typeof entry.plugin === "string" && typeof entry.releaseRef === "string" && entry.releaseRef.length > 0) {
        refs[entry.plugin] = entry.releaseRef;
      }
    }
    return refs;
  } catch {
    return {};
  }
}

function writeMarketplaceFile(
  filePath: string,
  description: string,
  plugins: Array<Record<string, unknown>>,
): void {
  const envelope = {
    name: "agentic-marketplace",
    owner: { name: "Agentic Marketplace Maintainers" },
    description,
    plugins,
  };
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(envelope, null, 2)}\n`);
}

function buildMarketplacePlugins(
  entries: CatalogEntryInput[],
  targetId: string,
  options: MarketplaceOptions,
): Array<Record<string, unknown>> {
  return entries
    .filter((e) => e.report.target === targetId)
    .map((e) => {
      const ref = e.releaseRef ?? options.releaseRefs?.[e.report.plugin.name];
      const source =
        ref && options.repository
          ? {
              source: "github",
              repo: options.repository,
              ref,
              path: (e.repoSourcePath ?? e.sourcePath).replace(/^\.\//, ""),
            }
          : e.sourcePath;

      return {
        name: e.report.plugin.name,
        source,
        version: e.report.plugin.version,
        description: e.description,
        ...(ref ? { releaseRef: ref } : {}),
        compatibility: {
          emittedCount: e.report.emitted.length,
          omittedCount: e.report.omitted.length,
          securityWarnings: e.report.securityWarnings,
        },
      };
    });
}

export function generateMarketplaces(
  entries: CatalogEntryInput[],
  marketplacesDir: string,
  options: MarketplaceOptions = {},
): void {
  const mergedReleaseRefs = options.preserveExistingReleaseRefs
    ? {
        ...loadExistingReleaseRefs(marketplacesDir),
        ...options.releaseRefs,
      }
    : options.releaseRefs;
  const effectiveOptions: MarketplaceOptions = mergedReleaseRefs
    ? { ...options, releaseRefs: mergedReleaseRefs }
    : options;

  const eligible = entries.filter((e) => {
    if (e.developmentOnly) return false;
    return e.report.emitted.some((c) => c.status === "exact" || c.status === "equivalent");
  });

  const catalogRootDir = options.catalogRootDir ?? marketplacesDir;

  const claudePlugins = buildMarketplacePlugins(eligible, "anthropic.claude-code.cli", effectiveOptions);
  writeMarketplaceFile(
    path.join(catalogRootDir, ".claude-plugin/marketplace.json"),
    "Generated Claude Code marketplace catalog derived from compatibility.json.",
    claudePlugins,
  );

  const portablePlugins = buildMarketplacePlugins(eligible, "github.copilot.cli", effectiveOptions);
  writeMarketplaceFile(
    path.join(catalogRootDir, ".github/plugin/marketplace.json"),
    "Generated GitHub Copilot CLI marketplace catalog derived from compatibility.json.",
    portablePlugins,
  );
  writeMarketplaceFile(
    path.join(catalogRootDir, ".cursor-plugin/marketplace.json"),
    "Generated Cursor marketplace catalog derived from compatibility.json.",
    portablePlugins,
  );
  writeMarketplaceFile(
    path.join(catalogRootDir, ".agents/plugins/marketplace.json"),
    "Generated portable .agents/plugins marketplace catalog derived from compatibility.json.",
    portablePlugins,
  );

  const unifiedCatalog = {
    schemaVersion: 1,
    generatedFrom: "compatibility.json",
    entries: eligible.map((e) => {
      const ref = e.releaseRef ?? effectiveOptions.releaseRefs?.[e.report.plugin.name];
      return {
        plugin: e.report.plugin.name,
        version: e.report.plugin.version,
        ...(ref ? { releaseRef: ref } : {}),
        target: e.report.target,
        packageFormat: e.report.packageFormat,
        adapterVersion: e.report.adapterVersion,
        emitted: e.report.emitted.map((c) => ({ id: c.id, status: c.status })),
        omitted: e.report.omitted.map((c) => ({ id: c.id, optional: c.optional })),
      };
    }),
  };

  fs.mkdirSync(marketplacesDir, { recursive: true });
  fs.writeFileSync(
    path.join(marketplacesDir, "catalog.json"),
    `${JSON.stringify(unifiedCatalog, null, 2)}\n`,
  );
}
