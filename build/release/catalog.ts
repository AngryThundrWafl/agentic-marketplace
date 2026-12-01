import fs from "node:fs";
import path from "node:path";
import type { CompatibilityReport } from "../translate/compatibility.ts";

export interface CatalogEntryInput {
  report: CompatibilityReport;
  description: string;
  developmentOnly: boolean;
  sourcePath: string;
  releaseRef?: string;
}

export interface MarketplaceOptions {
  repository?: string;
  releaseRefs?: Record<string, string>;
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
              path: e.sourcePath.replace(/^\.\//, ""),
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
  fs.mkdirSync(path.join(marketplacesDir, ".claude-plugin"), { recursive: true });
  fs.mkdirSync(path.join(marketplacesDir, ".cursor-plugin"), { recursive: true });
  fs.mkdirSync(path.join(marketplacesDir, ".agents/plugins"), { recursive: true });

  const eligible = entries.filter((e) => {
    if (e.developmentOnly) return false;
    return e.report.emitted.some((c) => c.status === "exact" || c.status === "equivalent");
  });

  const claudePlugins = buildMarketplacePlugins(eligible, "anthropic.claude-code.cli", options);
  const claudeMarketplace = {
    name: "agentic-marketplace",
    owner: { name: "Agentic Marketplace Maintainers" },
    description: "Generated Claude Code marketplace catalog derived from compatibility.json.",
    plugins: claudePlugins,
  };
  fs.writeFileSync(
    path.join(marketplacesDir, ".claude-plugin/marketplace.json"),
    `${JSON.stringify(claudeMarketplace, null, 2)}\n`,
  );

  const portablePlugins = buildMarketplacePlugins(eligible, "github.copilot.cli", options);
  const cursorMarketplace = {
    name: "agentic-marketplace",
    owner: { name: "Agentic Marketplace Maintainers" },
    description: "Generated Cursor marketplace catalog derived from compatibility.json.",
    plugins: portablePlugins,
  };
  fs.writeFileSync(
    path.join(marketplacesDir, ".cursor-plugin/marketplace.json"),
    `${JSON.stringify(cursorMarketplace, null, 2)}\n`,
  );

  const agentsMarketplace = {
    name: "agentic-marketplace",
    owner: { name: "Agentic Marketplace Maintainers" },
    description: "Generated portable .agents/plugins marketplace catalog derived from compatibility.json.",
    plugins: portablePlugins,
  };
  fs.writeFileSync(
    path.join(marketplacesDir, ".agents/plugins/marketplace.json"),
    `${JSON.stringify(agentsMarketplace, null, 2)}\n`,
  );

  const unifiedCatalog = {
    schemaVersion: 1,
    generatedFrom: "compatibility.json",
    entries: eligible.map((e) => {
      const ref = e.releaseRef ?? options.releaseRefs?.[e.report.plugin.name];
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

  fs.writeFileSync(
    path.join(marketplacesDir, "catalog.json"),
    `${JSON.stringify(unifiedCatalog, null, 2)}\n`,
  );
}
