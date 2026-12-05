import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { generateMarketplaces, type CatalogEntryInput } from "./catalog.ts";
import { createTempDirTracker } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("marketplace catalog generation", () => {
  it("emits harness-native Claude, Copilot, Cursor, Codex, and unified catalogs with immutable releaseRefs", () => {
    const outDir = temp.makeTempDir("marketplaces-");
    const entries: CatalogEntryInput[] = [
      {
        description: "Test plugin",
        developmentOnly: false,
        hasSecrets: true,
        sourcePath: "./dist/demo/claude",
        repoSourcePath: "dist/demo/claude",
        report: {
          plugin: { name: "demo", version: "1.2.3" },
          target: "anthropic.claude-code.cli",
          packageFormat: "claude-native",
          adapterVersion: "0.1.0",
          emitted: [{ id: "demo:skill:main", status: "exact" }],
          omitted: [],
          securityWarnings: ["Requires secret"],
        } as unknown as CatalogEntryInput["report"],
      },
      {
        description: "Test plugin",
        developmentOnly: false,
        hasSecrets: true,
        sourcePath: "./dist/demo/portable",
        repoSourcePath: "dist/demo/portable",
        report: {
          plugin: { name: "demo", version: "1.2.3" },
          target: "github.copilot.cli",
          packageFormat: "agent-plugins-1.0",
          adapterVersion: "0.1.0",
          emitted: [{ id: "demo:skill:main", status: "exact" }],
          omitted: [],
          securityWarnings: ["Requires secret"],
        } as unknown as CatalogEntryInput["report"],
      },
      {
        description: "Test plugin",
        developmentOnly: false,
        hasSecrets: true,
        sourcePath: "./dist/demo/cursor",
        repoSourcePath: "dist/demo/cursor",
        report: {
          plugin: { name: "demo", version: "1.2.3" },
          target: "anysphere.cursor.ide",
          packageFormat: "cursor-native",
          adapterVersion: "0.1.0",
          emitted: [{ id: "demo:skill:main", status: "exact" }],
          omitted: [],
          securityWarnings: ["Requires secret"],
        } as unknown as CatalogEntryInput["report"],
      },
      {
        description: "Test plugin",
        developmentOnly: false,
        hasSecrets: true,
        sourcePath: "./dist/demo/portable",
        repoSourcePath: "dist/demo/portable",
        report: {
          plugin: { name: "demo", version: "1.2.3" },
          target: "openai.codex.cli",
          packageFormat: "agent-plugins-1.0",
          adapterVersion: "0.1.0",
          emitted: [{ id: "demo:skill:main", status: "exact" }],
          omitted: [],
          securityWarnings: ["Requires secret"],
        } as unknown as CatalogEntryInput["report"],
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

    // Codex MUST emit local source object + policy
    const codex = JSON.parse(fs.readFileSync(path.join(outDir, ".agents/plugins/marketplace.json"), "utf8")) as {
      interface: { displayName: string };
      plugins: Array<{ source: { source: string; path: string }; policy: { installation: string; authentication: string } }>;
    };
    expect(codex.interface.displayName).toBe("Agentic Marketplace");
    expect(codex.plugins[0]?.source).toEqual({ source: "local", path: "./dist/demo/portable" });
    expect(codex.plugins[0]?.policy).toEqual({ installation: "AVAILABLE", authentication: "ON_INSTALL" });

    const updatedEntries: CatalogEntryInput[] = [
      ...entries,
      {
        description: "Second test plugin",
        developmentOnly: false,
        sourcePath: "./dist/demo2/portable",
        repoSourcePath: "dist/demo2/portable",
        report: {
          plugin: { name: "demo2", version: "2.0.0" },
          target: "github.copilot.cli",
          packageFormat: "agent-plugins-1.0",
          adapterVersion: "0.1.0",
          emitted: [{ id: "demo2:skill:main", status: "exact" }],
          omitted: [],
          securityWarnings: [],
        } as unknown as CatalogEntryInput["report"],
      },
    ];

    generateMarketplaces(updatedEntries, outDir, {
      repository: "AngryThundrWafl/agentic-marketplace",
      preserveExistingReleaseRefs: true,
      releaseRefs: { demo2: "demo2@v2.0.0" },
    });

    const mergedCatalog = JSON.parse(fs.readFileSync(path.join(outDir, "catalog.json"), "utf8")) as {
      entries: Array<{ plugin: string; releaseRef?: string }>;
    };
    expect(mergedCatalog.entries.find((e) => e.plugin === "demo")?.releaseRef).toBe("demo@v1.2.3");
    expect(mergedCatalog.entries.find((e) => e.plugin === "demo2")?.releaseRef).toBe("demo2@v2.0.0");
  });
});
