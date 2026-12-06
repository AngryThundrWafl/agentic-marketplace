import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { CompatibilityReport } from "../translate/compatibility.ts";
import { generateMarketplaces, loadExistingReleaseRefs, type CatalogEntryInput } from "./catalog.ts";
import { createTempDirTracker } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

interface MakeReportOverrides {
  pluginName?: string;
  pluginVersion?: string;
  target?: string;
  packageFormat?: string;
  adapterVersion?: string;
  capabilityRegistryVersion?: string;
  emitted?: CompatibilityReport["emitted"];
  omitted?: CompatibilityReport["omitted"];
  securityWarnings?: string[];
}

function makeReport(overrides: MakeReportOverrides = {}): CompatibilityReport {
  return {
    plugin: {
      name: overrides.pluginName ?? "demo",
      version: overrides.pluginVersion ?? "1.2.3",
    },
    target: overrides.target ?? "github.copilot.cli",
    packageFormat: overrides.packageFormat ?? "agent-plugins-1.0",
    adapterVersion: overrides.adapterVersion ?? "0.1.0",
    capabilityRegistryVersion: overrides.capabilityRegistryVersion ?? "working-tree",
    provenance: {
      sourceCommit: "working-tree",
      buildId: "deterministic",
    },
    emitted: overrides.emitted ?? [{ id: "demo:skill:main", status: "exact", adapterVersion: "0.1.0" }],
    omitted: overrides.omitted ?? [],
    rewrittenFeatures: [],
    dependencies: [],
    nativeExtensions: [],
    unsupportedFunctionality: [],
    securityWarnings: overrides.securityWarnings ?? [],
  };
}

describe("marketplace catalog generation", () => {
  it("emits harness-native Claude, Copilot, Cursor, Codex, and unified catalogs", () => {
    const outDir = temp.makeTempDir("marketplaces-");
    const entries: CatalogEntryInput[] = [
      {
        description: "Test plugin",
        developmentOnly: false,
        hasSecrets: true,
        sourcePath: "./dist/demo/claude",
        repoSourcePath: "dist/demo/claude",
        report: makeReport({
          target: "anthropic.claude-code.cli",
          packageFormat: "claude-native",
          securityWarnings: ["Requires secret"],
        }),
      },
      {
        description: "Test plugin",
        developmentOnly: false,
        hasSecrets: true,
        sourcePath: "./dist/demo/portable",
        repoSourcePath: "dist/demo/portable",
        report: makeReport({
          target: "github.copilot.cli",
          packageFormat: "agent-plugins-1.0",
          securityWarnings: ["Requires secret"],
        }),
      },
      {
        description: "Test plugin",
        developmentOnly: false,
        hasSecrets: true,
        sourcePath: "./dist/demo/cursor",
        repoSourcePath: "dist/demo/cursor",
        report: makeReport({
          target: "anysphere.cursor.ide",
          packageFormat: "cursor-native",
          securityWarnings: ["Requires secret"],
        }),
      },
      {
        description: "Test plugin",
        developmentOnly: false,
        hasSecrets: true,
        sourcePath: "./dist/demo/portable",
        repoSourcePath: "dist/demo/portable",
        report: makeReport({
          target: "openai.codex.cli",
          packageFormat: "agent-plugins-1.0",
          securityWarnings: ["Requires secret"],
        }),
      },
    ];

    generateMarketplaces(entries, outDir, {
      repository: "AngryThundrWafl/agentic-marketplace",
      releaseRefs: { demo: "demo@v1.2.3" },
    });

    for (const rel of [
      ".github/plugin/marketplace.json",
      ".claude-plugin/marketplace.json",
      ".cursor-plugin/marketplace.json",
      ".agents/plugins/marketplace.json",
      "catalog.json",
    ]) {
      expect(fs.existsSync(path.join(outDir, rel))).toBe(true);
    }

    const claude = JSON.parse(fs.readFileSync(path.join(outDir, ".claude-plugin/marketplace.json"), "utf8")) as {
      plugins: Array<{ source: { source: string; url: string; ref: string; path: string }; compatibility?: unknown }>;
    };
    expect(claude.plugins[0]?.source).toEqual({
      source: "git-subdir",
      url: "https://github.com/AngryThundrWafl/agentic-marketplace.git",
      path: "dist/demo/claude",
      ref: "demo@v1.2.3",
    });
    expect(claude.plugins[0]?.compatibility).toBeUndefined();

    const copilot = JSON.parse(fs.readFileSync(path.join(outDir, ".github/plugin/marketplace.json"), "utf8")) as {
      plugins: Array<{ source: { source: string; repo: string; ref: string; path: string } }>;
    };
    expect(copilot.plugins[0]?.source).toEqual({
      source: "github",
      repo: "AngryThundrWafl/agentic-marketplace",
      ref: "demo@v1.2.3",
      path: "dist/demo/portable",
    });

    // Cursor MUST preserve in-repo relative paths even when releaseRefs + repository are set
    const cursor = JSON.parse(fs.readFileSync(path.join(outDir, ".cursor-plugin/marketplace.json"), "utf8")) as {
      plugins: Array<{ source: string }>;
    };
    expect(cursor.plugins[0]?.source).toBe("./dist/demo/cursor");

    const codex = JSON.parse(fs.readFileSync(path.join(outDir, ".agents/plugins/marketplace.json"), "utf8")) as {
      interface: { displayName: string };
      plugins: Array<{ source: { source: string; path: string }; policy: { installation: string; authentication: string } }>;
    };
    expect(codex.interface.displayName).toBe("Agentic Marketplace");
    expect(codex.plugins[0]?.source).toEqual({ source: "local", path: "./dist/demo/portable" });
    expect(codex.plugins[0]?.policy).toEqual({ installation: "AVAILABLE", authentication: "ON_INSTALL" });
  });

  it("excludes developmentOnly entries and partial-only or omitted-only entries while keeping equivalent entries", () => {
    const outDir = temp.makeTempDir("mkt-filter-");
    const entries: CatalogEntryInput[] = [
      {
        description: "Dev only plugin",
        developmentOnly: true,
        sourcePath: "./dist/dev/portable",
        report: makeReport({ pluginName: "dev-only", target: "github.copilot.cli" }),
      },
      {
        description: "Partial only plugin",
        developmentOnly: false,
        sourcePath: "./dist/partial/portable",
        report: makeReport({
          pluginName: "partial-only",
          target: "github.copilot.cli",
          emitted: [{ id: "partial-only:mcp:srv", status: "partial", adapterVersion: "0.1.0", omittedFeatures: ["x"] }],
        }),
      },
      {
        description: "Omitted only plugin",
        developmentOnly: false,
        sourcePath: "./dist/omitted/portable",
        report: makeReport({
          pluginName: "omitted-only",
          target: "github.copilot.cli",
          emitted: [],
          omitted: [{ id: "omitted-only:mcp:srv", reason: "Unsupported", optional: true }],
        }),
      },
      {
        description: "Equivalent plugin",
        developmentOnly: false,
        sourcePath: "./dist/equiv/portable",
        report: makeReport({
          pluginName: "equiv-ok",
          target: "github.copilot.cli",
          emitted: [
            { id: "equiv-ok:skill:main", status: "equivalent", adapterVersion: "0.1.0", equivalenceTest: "t1" },
            { id: "equiv-ok:mcp:srv", status: "partial", adapterVersion: "0.1.0", omittedFeatures: ["y"] },
          ],
        }),
      },
    ];

    generateMarketplaces(entries, outDir);

    const copilot = JSON.parse(fs.readFileSync(path.join(outDir, ".github/plugin/marketplace.json"), "utf8")) as {
      plugins: Array<{ name: string }>;
    };
    expect(copilot.plugins.map((p) => p.name)).toEqual(["equiv-ok"]);

    const catalog = JSON.parse(fs.readFileSync(path.join(outDir, "catalog.json"), "utf8")) as {
      entries: Array<{ plugin: string }>;
    };
    expect(catalog.entries.map((e) => e.plugin)).toEqual(["equiv-ok"]);
  });

  it("handles buildStandardPlugins source fallbacks, repoSourcePath fallback, and entry releaseRef override", () => {
    const outDir = temp.makeTempDir("mkt-fallbacks-");
    const entries: CatalogEntryInput[] = [
      {
        description: "Fallback without repoSourcePath or releaseRef",
        developmentOnly: false,
        sourcePath: "./dist/alpha/portable",
        report: makeReport({ pluginName: "alpha", target: "github.copilot.cli" }),
      },
      {
        description: "Entry releaseRef overrides options.releaseRefs",
        developmentOnly: false,
        sourcePath: "./dist/beta/claude",
        releaseRef: "beta@v9.9.9",
        report: makeReport({
          pluginName: "beta",
          pluginVersion: "9.9.9",
          target: "anthropic.claude-code.cli",
          packageFormat: "claude-native",
        }),
      },
      {
        description: "Copilot with releaseRef from options but no repository falls back to sourcePath",
        developmentOnly: false,
        sourcePath: "./dist/gamma/portable",
        report: makeReport({ pluginName: "gamma", target: "github.copilot.cli" }),
      },
    ];

    // First run without repository -> all standard plugins keep relative sourcePath
    generateMarketplaces(entries, outDir, {
      releaseRefs: { beta: "beta@v1.0.0", gamma: "gamma@v1.0.0" },
    });
    const noRepoCopilot = JSON.parse(fs.readFileSync(path.join(outDir, ".github/plugin/marketplace.json"), "utf8")) as {
      plugins: Array<{ name: string; source: unknown }>;
    };
    expect(noRepoCopilot.plugins).toEqual([
      { name: "alpha", source: "./dist/alpha/portable", version: "1.2.3", description: "Fallback without repoSourcePath or releaseRef" },
      { name: "gamma", source: "./dist/gamma/portable", version: "1.2.3", description: "Copilot with releaseRef from options but no repository falls back to sourcePath" },
    ]);

    // Second run with repository -> entry releaseRef overrides options.releaseRefs, and repoSourcePath falls back to sourcePath without leading "./"
    generateMarketplaces(entries, outDir, {
      repository: "Org/Repo",
      releaseRefs: { beta: "beta@v1.0.0" },
    });
    const claude = JSON.parse(fs.readFileSync(path.join(outDir, ".claude-plugin/marketplace.json"), "utf8")) as {
      plugins: Array<{ name: string; source: unknown }>;
    };
    expect(claude.plugins[0]?.source).toEqual({
      source: "git-subdir",
      url: "https://github.com/Org/Repo.git",
      path: "dist/beta/claude",
      ref: "beta@v9.9.9",
    });

    const copilot = JSON.parse(fs.readFileSync(path.join(outDir, ".github/plugin/marketplace.json"), "utf8")) as {
      plugins: Array<{ name: string; source: unknown }>;
    };
    // alpha has no ref so falls back to string sourcePath
    expect(copilot.plugins.find((p) => p.name === "alpha")?.source).toBe("./dist/alpha/portable");

    const unified = JSON.parse(fs.readFileSync(path.join(outDir, "catalog.json"), "utf8")) as {
      entries: Array<{ plugin: string; releaseRef?: string; channelPath: string }>;
    };
    expect(unified.entries.find((e) => e.plugin === "beta")?.releaseRef).toBe("beta@v9.9.9");
    expect(unified.entries.find((e) => e.plugin === "alpha")?.channelPath).toBe("./dist/alpha/portable");
    expect(unified.entries.find((e) => e.plugin === "alpha")?.releaseRef).toBeUndefined();
  });

  it("sets Codex authentication to ON_FIRST_USE when no secrets or warnings exist and preserves custom category", () => {
    const outDir = temp.makeTempDir("mkt-codex-");
    const entries: CatalogEntryInput[] = [
      {
        description: "No auth needed",
        developmentOnly: false,
        sourcePath: "./dist/clean/portable",
        report: makeReport({ pluginName: "clean", target: "openai.codex.cli", securityWarnings: [] }),
      },
      {
        description: "Warning only triggers ON_INSTALL",
        developmentOnly: false,
        hasSecrets: false,
        category: "Infrastructure",
        sourcePath: "./dist/warned/portable",
        report: makeReport({
          pluginName: "warned",
          target: "openai.codex.cli",
          securityWarnings: ["Executes external tool"],
        }),
      },
    ];

    generateMarketplaces(entries, outDir);

    const codex = JSON.parse(fs.readFileSync(path.join(outDir, ".agents/plugins/marketplace.json"), "utf8")) as {
      plugins: Array<{ name: string; policy: { authentication: string }; category: string }>;
    };
    expect(codex.plugins).toEqual([
      expect.objectContaining({
        name: "clean",
        policy: { installation: "AVAILABLE", authentication: "ON_FIRST_USE" },
        category: "Developer Tools",
      }),
      expect.objectContaining({
        name: "warned",
        policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
        category: "Infrastructure",
      }),
    ]);
  });

  it("separates catalogRootDir from marketplacesDir when configured", () => {
    const catalogRootDir = temp.makeTempDir("mkt-catalog-root-");
    const marketplacesDir = temp.makeTempDir("mkt-index-dir-");
    const entries: CatalogEntryInput[] = [
      {
        description: "Split layout plugin",
        developmentOnly: false,
        sourcePath: "./dist/demo/portable",
        report: makeReport({ pluginName: "demo", target: "github.copilot.cli" }),
      },
    ];

    generateMarketplaces(entries, marketplacesDir, { catalogRootDir });

    expect(fs.existsSync(path.join(catalogRootDir, ".github/plugin/marketplace.json"))).toBe(true);
    expect(fs.existsSync(path.join(catalogRootDir, ".claude-plugin/marketplace.json"))).toBe(true);
    expect(fs.existsSync(path.join(catalogRootDir, ".cursor-plugin/marketplace.json"))).toBe(true);
    expect(fs.existsSync(path.join(catalogRootDir, ".agents/plugins/marketplace.json"))).toBe(true);
    expect(fs.existsSync(path.join(catalogRootDir, "catalog.json"))).toBe(false);

    expect(fs.existsSync(path.join(marketplacesDir, "catalog.json"))).toBe(true);
    expect(fs.existsSync(path.join(marketplacesDir, ".github/plugin/marketplace.json"))).toBe(false);
  });

  it("loads existing releaseRefs safely and lets explicit releaseRefs override preserved refs", () => {
    const emptyDir = temp.makeTempDir("mkt-refs-empty-");
    expect(loadExistingReleaseRefs(emptyDir)).toEqual({});

    const badJsonDir = temp.makeTempDir("mkt-refs-bad-");
    fs.writeFileSync(path.join(badJsonDir, "catalog.json"), "{not valid json");
    expect(loadExistingReleaseRefs(badJsonDir)).toEqual({});

    const validDir = temp.makeTempDir("mkt-refs-valid-");
    fs.writeFileSync(
      path.join(validDir, "catalog.json"),
      JSON.stringify({
        entries: [
          { plugin: "demo", releaseRef: "demo@v1.0.0" },
          { plugin: "empty-ref", releaseRef: "" },
          { plugin: 123, releaseRef: "bad@v1.0.0" },
          { plugin: "other", releaseRef: "other@v2.0.0" },
        ],
      }),
    );
    expect(loadExistingReleaseRefs(validDir)).toEqual({
      demo: "demo@v1.0.0",
      other: "other@v2.0.0",
    });

    const entries: CatalogEntryInput[] = [
      {
        description: "Demo",
        developmentOnly: false,
        sourcePath: "./dist/demo/portable",
        report: makeReport({ pluginName: "demo", pluginVersion: "1.1.0", target: "github.copilot.cli" }),
      },
      {
        description: "Other",
        developmentOnly: false,
        sourcePath: "./dist/other/portable",
        report: makeReport({ pluginName: "other", pluginVersion: "2.0.0", target: "github.copilot.cli" }),
      },
    ];

    generateMarketplaces(entries, validDir, {
      repository: "Org/Repo",
      preserveExistingReleaseRefs: true,
      releaseRefs: { demo: "demo@v1.1.0" },
    });

    const merged = JSON.parse(fs.readFileSync(path.join(validDir, "catalog.json"), "utf8")) as {
      entries: Array<{ plugin: string; releaseRef?: string }>;
    };
    expect(merged.entries.find((e) => e.plugin === "demo")?.releaseRef).toBe("demo@v1.1.0");
    expect(merged.entries.find((e) => e.plugin === "other")?.releaseRef).toBe("other@v2.0.0");
  });
});
