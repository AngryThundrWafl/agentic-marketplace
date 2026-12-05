import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runFullBuild } from "../../build/cli.ts";
import { createTempDirTracker, REPO_ROOT } from "../helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("full build, channel-split dist/out-npm, CycloneDX 1.6 SBOM, and marketplace catalogs", () => {
  it("emits lean git-marketplace dist/ by default and full SBOM/provenance bundles when emitReleaseMetadata is true", async () => {
    const slimDist = temp.makeTempDir("slim-dist-");
    const slimNpm = temp.makeTempDir("slim-npm-");
    const slimMkt = temp.makeTempDir("slim-mkt-");
    await runFullBuild(REPO_ROOT, {
      distDir: slimDist,
      npmOutDir: slimNpm,
      marketplacesDir: slimMkt,
      catalogRootDir: slimMkt,
    });

    // Git-marketplace channels exist without SBOM/manifest/compatibility bloat
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/portable/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/claude/.claude-plugin/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/cursor/.cursor-plugin/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/antigravity/.antigravity-plugin/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/portable/bom.cdx.json"))).toBe(false);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/opencode.opencode.cli"))).toBe(false);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/earendil.pi.package"))).toBe(false);

    // prompt-engineering shares portable/ across Copilot, Codex, and Cursor
    expect(fs.existsSync(path.join(slimDist, "prompt-engineering/portable/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "prompt-engineering/cursor"))).toBe(false);

    // npm targets live in out-npm/
    expect(fs.existsSync(path.join(slimNpm, "dockhand-gitops/opencode.opencode.cli/package.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimNpm, "dockhand-gitops/earendil.pi.package/package.json"))).toBe(true);

    // Full release-bundle mode emits SBOM/checksums/provenance
    const relDist = temp.makeTempDir("rel-dist-");
    const relNpm = temp.makeTempDir("rel-npm-");
    const relMkt = temp.makeTempDir("rel-mkt-");
    await runFullBuild(REPO_ROOT, {
      distDir: relDist,
      npmOutDir: relNpm,
      marketplacesDir: relMkt,
      catalogRootDir: relMkt,
      emitReleaseMetadata: true,
    });

    for (const [plugin, channel] of [
      ["dockhand-gitops", "portable"],
      ["dockhand-gitops", "claude"],
      ["dockhand-gitops", "cursor"],
      ["dockhand-gitops", "antigravity"],
      ["prompt-engineering", "portable"],
      ["prompt-engineering", "claude"],
      ["prompt-engineering", "antigravity"],
    ]) {
      const outDir = path.join(relDist, plugin!, channel!);
      for (const req of ["manifest.json", "compatibility.json", "COMPATIBILITY.md", "bom.cdx.json", "SHA256SUMS", "provenance.json"]) {
        expect(fs.existsSync(path.join(outDir, req))).toBe(true);
      }
      const bom = JSON.parse(fs.readFileSync(path.join(outDir, "bom.cdx.json"), "utf8")) as {
        bomFormat: string;
        specVersion: string;
      };
      expect(bom.bomFormat).toBe("CycloneDX");
      expect(bom.specVersion).toBe("1.6");
    }

    for (const plugin of ["dockhand-gitops", "prompt-engineering"]) {
      for (const target of ["opencode.opencode.cli", "earendil.pi.package"]) {
        const outDir = path.join(relNpm, plugin, target);
        expect(fs.existsSync(path.join(outDir, "bom.cdx.json"))).toBe(true);
        expect(fs.existsSync(path.join(outDir, "SHA256SUMS"))).toBe(true);
      }
    }

    // Shared-root layout emits ./dist/<plugin>/<channel>
    const sharedRoot = temp.makeTempDir("full-build-shared-");
    await runFullBuild(REPO_ROOT, {
      distDir: path.join(sharedRoot, "dist"),
      npmOutDir: path.join(sharedRoot, "out-npm"),
      marketplacesDir: path.join(sharedRoot, "marketplaces"),
      catalogRootDir: sharedRoot,
    });

    const sharedClaude = JSON.parse(
      fs.readFileSync(path.join(sharedRoot, ".claude-plugin/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ name: string; source: string }> };
    expect(sharedClaude.plugins.find((p) => p.name === "prompt-engineering")?.source).toBe(
      "./dist/prompt-engineering/claude",
    );

    const sharedCursor = JSON.parse(
      fs.readFileSync(path.join(sharedRoot, ".cursor-plugin/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ name: string; source: string }> };
    expect(sharedCursor.plugins.find((p) => p.name === "dockhand-gitops")?.source).toBe(
      "./dist/dockhand-gitops/cursor",
    );
    expect(sharedCursor.plugins.find((p) => p.name === "prompt-engineering")?.source).toBe(
      "./dist/prompt-engineering/portable",
    );

    const sharedCodex = JSON.parse(
      fs.readFileSync(path.join(sharedRoot, ".agents/plugins/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ name: string; source: { source: string; path: string } }> };
    expect(sharedCodex.plugins.find((p) => p.name === "dockhand-gitops")?.source).toEqual({
      source: "local",
      path: "./dist/dockhand-gitops/portable",
    });

    const unifiedCatalog = JSON.parse(
      fs.readFileSync(path.join(sharedRoot, "marketplaces/catalog.json"), "utf8"),
    ) as { entries: unknown[] };
    expect(unifiedCatalog.entries).toHaveLength(14);
  });
});
