import fs from "node:fs";
import path from "node:path";
import type { CompatibilityReport } from "../translate/compatibility.ts";

export interface CatalogEntryInput {
  report: CompatibilityReport;
  description: string;
  developmentOnly: boolean;
  hasSecrets?: boolean;
  category?: string;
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

function writeJsonFile(filePath: string, data: Record<string, unknown>): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

function buildStandardPlugins(
  entries: CatalogEntryInput[],
  targetId: string,
  options: MarketplaceOptions,
  mode: "copilot" | "claude" | "cursor",
): Array<Record<string, unknown>> {
  return entries
    .filter((e) => e.report.target === targetId)
    .map((e) => {
      const ref = e.releaseRef ?? options.releaseRefs?.[e.report.plugin.name];
      const repoRelPath = (e.repoSourcePath ?? e.sourcePath).replace(/^\.\//, "");

      let source: unknown = e.sourcePath;
      if (mode !== "cursor" && ref && options.repository) {
        if (mode === "claude") {
          source = {
            source: "git-subdir",
            url: `https://github.com/${options.repository}.git`,
            path: repoRelPath,
            ref,
          };
        } else {
          source = {
            source: "github",
            repo: options.repository,
            ref,
            path: repoRelPath,
          };
        }
      }

      return {
        name: e.report.plugin.name,
        source,
        version: e.report.plugin.version,
        description: e.description,
      };
    });
}

function buildCodexPlugins(entries: CatalogEntryInput[]): Array<Record<string, unknown>> {
  return entries
    .filter((e) => e.report.target === "openai.codex.cli")
    .map((e) => {
      const needsAuth = Boolean(e.hasSecrets) || e.report.securityWarnings.length > 0;
      return {
        name: e.report.plugin.name,
        version: e.report.plugin.version,
        description: e.description,
        source: {
          source: "local",
          path: e.sourcePath,
        },
        policy: {
          installation: "AVAILABLE",
          authentication: needsAuth ? "ON_INSTALL" : "ON_FIRST_USE",
        },
        category: e.category ?? "Developer Tools",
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

  // 1. Claude Code (.claude-plugin/marketplace.json)
  writeJsonFile(path.join(catalogRootDir, ".claude-plugin/marketplace.json"), {
    name: "agentic-marketplace",
    owner: { name: "Agentic Marketplace Maintainers" },
    description: "Claude Code marketplace catalog derived from compatibility reports.",
    plugins: buildStandardPlugins(eligible, "anthropic.claude-code.cli", effectiveOptions, "claude"),
  });

  // 2. GitHub Copilot CLI & VS Code (.github/plugin/marketplace.json)
  writeJsonFile(path.join(catalogRootDir, ".github/plugin/marketplace.json"), {
    name: "agentic-marketplace",
    owner: { name: "Agentic Marketplace Maintainers" },
    description: "GitHub Copilot & VS Code Agent Plugins marketplace catalog.",
    plugins: buildStandardPlugins(eligible, "github.copilot.cli", effectiveOptions, "copilot"),
  });

  // 3. Cursor (.cursor-plugin/marketplace.json — strictly in-repo relative paths)
  writeJsonFile(path.join(catalogRootDir, ".cursor-plugin/marketplace.json"), {
    name: "agentic-marketplace",
    owner: { name: "Agentic Marketplace Maintainers" },
    metadata: {
      description: "Cursor plugin marketplace catalog (in-repo relative paths).",
    },
    plugins: buildStandardPlugins(eligible, "anysphere.cursor.ide", effectiveOptions, "cursor"),
  });

  // 4. OpenAI Codex / ChatGPT (.agents/plugins/marketplace.json)
  writeJsonFile(path.join(catalogRootDir, ".agents/plugins/marketplace.json"), {
    name: "agentic-marketplace",
    interface: {
      displayName: "Agentic Marketplace",
    },
    plugins: buildCodexPlugins(eligible),
  });

  // 5. Unified repository compatibility & release index (marketplaces/catalog.json)
  const unifiedCatalog = {
    schemaVersion: 2,
    generatedFrom: "compatibility.json",
    entries: eligible.map((e) => {
      const ref = e.releaseRef ?? effectiveOptions.releaseRefs?.[e.report.plugin.name];
      return {
        plugin: e.report.plugin.name,
        version: e.report.plugin.version,
        ...(ref ? { releaseRef: ref } : {}),
        target: e.report.target,
        packageFormat: e.report.packageFormat,
        channelPath: e.repoSourcePath ?? e.sourcePath,
        adapterVersion: e.report.adapterVersion,
        emitted: e.report.emitted.map((c) => ({ id: c.id, status: c.status })),
        omitted: e.report.omitted.map((c) => ({ id: c.id, optional: c.optional })),
        securityWarnings: e.report.securityWarnings,
      };
    }),
  };

  fs.mkdirSync(marketplacesDir, { recursive: true });
  fs.writeFileSync(
    path.join(marketplacesDir, "catalog.json"),
    `${JSON.stringify(unifiedCatalog, null, 2)}\n`,
  );
}
