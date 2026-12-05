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
  it("emits Claude, Cursor, .agents/plugins, and unified catalogs with immutable releaseRefs and preserves existing refs", () => {
    const outDir = temp.makeTempDir("marketplaces-");
    const entries: CatalogEntryInput[] = [
      {
        description: "Test plugin",
        developmentOnly: false,
        sourcePath: "../custom-dist/demo/anthropic.claude-code.cli",
        repoSourcePath: "dist/demo/anthropic.claude-code.cli",
        report: {
          plugin: { name: "demo", version: "1.2.3" },
          target: "anthropic.claude-code.cli",
          packageFormat: "claude-native",
          adapterVersion: "0.1.0",
          emitted: [{ id: "demo:skill:main", status: "exact" }],
          omitted: [],
          securityWarnings: [],
        } as unknown as CatalogEntryInput["report"],
      },
      {
        description: "Test plugin",
        developmentOnly: false,
        sourcePath: "../custom-dist/demo/anthropic.claude-code.cli",
        repoSourcePath: "dist/demo/anthropic.claude-code.cli",
        report: {
          plugin: { name: "demo", version: "1.2.3" },
          target: "github.copilot.cli",
          packageFormat: "agent-plugins-1.0",
          adapterVersion: "0.1.0",
          emitted: [{ id: "demo:skill:main", status: "exact" }],
          omitted: [],
          securityWarnings: [],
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
      plugins: Array<{ source: { ref: string; repo: string; path: string }; releaseRef: string }>;
    };
    expect(claude.plugins[0]?.source.path).toBe("dist/demo/anthropic.claude-code.cli");

    const cursor = JSON.parse(fs.readFileSync(path.join(outDir, ".cursor-plugin/marketplace.json"), "utf8")) as {
      plugins: Array<{ source: { ref: string; repo: string }; releaseRef: string }>;
    };
    expect(cursor.plugins[0]?.source.repo).toBe("AngryThundrWafl/agentic-marketplace");
    expect(cursor.plugins[0]?.source.ref).toBe("demo@v1.2.3");
    expect(cursor.plugins[0]?.releaseRef).toBe("demo@v1.2.3");

    const updatedEntries: CatalogEntryInput[] = [
      ...entries,
      {
        description: "Second test plugin",
        developmentOnly: false,
        sourcePath: "./plugins/demo2",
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

    const mergedCursor = JSON.parse(fs.readFileSync(path.join(outDir, ".cursor-plugin/marketplace.json"), "utf8")) as {
      plugins: Array<{ name: string; releaseRef?: string }>;
    };
    expect(mergedCursor.plugins.find((p) => p.name === "demo")?.releaseRef).toBe("demo@v1.2.3");
    expect(mergedCursor.plugins.find((p) => p.name === "demo2")?.releaseRef).toBe("demo2@v2.0.0");
  });
});
