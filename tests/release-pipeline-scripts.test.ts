import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findPublishablePackages, parsePublishArgs } from "../build/publish.ts";
import { generateMarketplaces, type CatalogEntryInput } from "../build/release/catalog.ts";
import { detectUnbumpedOutputChanges } from "../build/release/check-hash-bumps.ts";
import { parsePluginTag, verifyPluginVersionSync } from "../build/release/verify-version-sync.ts";
import { createTempDirTracker, readPluginVersion, REPO_ROOT } from "./helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("release pipeline scripts", () => {
  it("parses publish CLI flags, rejects unknown flags, and filters publishable packages by plugin", () => {
    expect(parsePublishArgs(["--dry-run", "--plugin", "dockhand-gitops", "--tag=next", "--skip-published"])).toEqual({
      dryRun: true,
      plugin: "dockhand-gitops",
      tag: "next",
      skipPublished: true,
    });
    expect(parsePublishArgs(["--", "--dry-run", "--plugin", "dockhand-gitops"])).toEqual({
      dryRun: true,
      plugin: "dockhand-gitops",
    });
    expect(() => parsePublishArgs(["--unknown-flag"])).toThrow();
    expect(() => parsePublishArgs(["--plugin"])).toThrow();

    const distRoot = temp.makeTempDir("dist-filter-");
    for (const plugin of ["dockhand-gitops", "prompt-engineering"]) {
      for (const target of ["earendil.pi.package", "opencode.opencode.cli", "github.copilot.cli"]) {
        const dir = path.join(distRoot, plugin, target);
        fs.mkdirSync(dir, { recursive: true });
        if (target !== "github.copilot.cli") {
          fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: `${plugin}-${target}` }));
        }
      }
    }

    const filtered = findPublishablePackages(distRoot, "dockhand-gitops");
    expect(filtered).toEqual([
      path.join(distRoot, "dockhand-gitops/earendil.pi.package"),
      path.join(distRoot, "dockhand-gitops/opencode.opencode.cli"),
    ]);
  });

  it("validates plugin release tags and synchronized versions across repo files", () => {
    const dockhandVersion = readPluginVersion("dockhand-gitops");
    const promptVersion = readPluginVersion("prompt-engineering");

    expect(parsePluginTag(`dockhand-gitops@v${dockhandVersion}`)).toEqual({
      plugin: "dockhand-gitops",
      version: dockhandVersion,
      isPrerelease: false,
    });
    expect(parsePluginTag("prompt-engineering@v1.9.0-beta.1")).toEqual({
      plugin: "prompt-engineering",
      version: "1.9.0-beta.1",
      isPrerelease: true,
    });
    expect(() => parsePluginTag("invalid-tag")).toThrow();

    expect(verifyPluginVersionSync("dockhand-gitops", dockhandVersion, REPO_ROOT)).toEqual({ ok: true, errors: [] });
    expect(verifyPluginVersionSync("prompt-engineering", promptVersion, REPO_ROOT)).toEqual({ ok: true, errors: [] });

    const mismatch = verifyPluginVersionSync("dockhand-gitops", "9.9.9", REPO_ROOT);
    expect(mismatch.ok).toBe(false);
    expect(mismatch.errors.length).toBeGreaterThanOrEqual(4);
  });

  it("detects output hash changes when plugin version is not bumped", () => {
    const curDir = temp.makeTempDir("cur-dist-");
    const baseDir = temp.makeTempDir("base-dist-");

    const writeManifest = (root: string, plugin: string, target: string, version: string, hash: string) => {
      const dir = path.join(root, plugin, target);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        path.join(dir, "manifest.json"),
        JSON.stringify({
          plugin,
          version,
          target,
          adapterVersion: "0.1.0",
          capabilityRegistryVersion: "1",
          inputs: {},
          outputs: { "SKILL.md": hash },
        }),
      );
    };

    writeManifest(baseDir, "dockhand-gitops", "github.copilot.cli", "1.0.3", "aaa");
    writeManifest(curDir, "dockhand-gitops", "github.copilot.cli", "1.0.3", "bbb");
    writeManifest(baseDir, "prompt-engineering", "github.copilot.cli", "1.8.0", "ccc");
    writeManifest(curDir, "prompt-engineering", "github.copilot.cli", "1.8.1", "ddd");

    const violations = detectUnbumpedOutputChanges(curDir, baseDir);
    expect(violations).toEqual([
      {
        plugin: "dockhand-gitops",
        target: "github.copilot.cli",
        version: "1.0.3",
        changedOutputs: ["SKILL.md"],
      },
    ]);
  });

  it("emits Claude, Cursor, .agents/plugins, and unified catalogs with immutable releaseRefs and preserves existing refs", () => {
    const outDir = temp.makeTempDir("marketplaces-");
    const entries: CatalogEntryInput[] = [
      {
        description: "Test plugin",
        developmentOnly: false,
        sourcePath: "./plugins/demo",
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
        sourcePath: "./plugins/demo",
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
      ".claude-plugin/marketplace.json",
      ".cursor-plugin/marketplace.json",
      ".agents/plugins/marketplace.json",
      "catalog.json",
    ]) {
      expect(fs.existsSync(path.join(outDir, rel))).toBe(true);
    }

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
