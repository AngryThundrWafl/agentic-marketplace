import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runFullBuild } from "../../build/cli.ts";
import { createTempDirTracker, REPO_ROOT } from "../helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("full build, CycloneDX 1.6 SBOM, provenance, and marketplace catalogs", () => {
  it("builds all plugins across all declared targets, emits SBOM/provenance, and generates isolated marketplaces/", async () => {
    const distDir = temp.makeTempDir("full-build-dist-");
    const marketplacesDir = temp.makeTempDir("full-build-marketplaces-");
    await runFullBuild(REPO_ROOT, { distDir, marketplacesDir, catalogRootDir: marketplacesDir });

    for (const plugin of ["dockhand-gitops", "prompt-engineering"]) {
      for (const target of [
        "github.copilot.cli",
        "anthropic.claude-code.cli",
        "google.antigravity.app",
        "opencode.opencode.cli",
        "earendil.pi.package",
      ]) {
        const outDir = path.join(distDir, plugin, target);
        expect(fs.existsSync(path.join(outDir, "manifest.json"))).toBe(true);
        expect(fs.existsSync(path.join(outDir, "compatibility.json"))).toBe(true);
        expect(fs.existsSync(path.join(outDir, "COMPATIBILITY.md"))).toBe(true);
        expect(fs.existsSync(path.join(outDir, "bom.cdx.json"))).toBe(true);
        expect(fs.existsSync(path.join(outDir, "SHA256SUMS"))).toBe(true);
        expect(fs.existsSync(path.join(outDir, "provenance.json"))).toBe(true);

        const bom = JSON.parse(fs.readFileSync(path.join(outDir, "bom.cdx.json"), "utf8")) as {
          bomFormat: string;
          specVersion: string;
        };
        expect(bom.bomFormat).toBe("CycloneDX");
        expect(bom.specVersion).toBe("1.6");
      }
    }

    const claudeCatalog = JSON.parse(
      fs.readFileSync(path.join(marketplacesDir, ".claude-plugin/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ name: string; source: string }> };
    expect(claudeCatalog.plugins.map((p) => p.name).sort()).toEqual(["dockhand-gitops", "prompt-engineering"]);
    const claudePromptSource = claudeCatalog.plugins.find((p) => p.name === "prompt-engineering")?.source;
    expect(claudePromptSource).toBeTruthy();
    expect(path.resolve(marketplacesDir, claudePromptSource!)).toBe(
      path.join(distDir, "prompt-engineering/anthropic.claude-code.cli"),
    );
    expect(fs.existsSync(path.resolve(marketplacesDir, claudePromptSource!))).toBe(true);

    const copilotCatalog = JSON.parse(
      fs.readFileSync(path.join(marketplacesDir, ".github/plugin/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ name: string; source: string }> };
    expect(copilotCatalog.plugins.map((p) => p.name).sort()).toEqual(["dockhand-gitops", "prompt-engineering"]);
    const copilotPromptSource = copilotCatalog.plugins.find((p) => p.name === "prompt-engineering")?.source;
    expect(copilotPromptSource).toBeTruthy();
    expect(path.resolve(marketplacesDir, copilotPromptSource!)).toBe(
      path.join(distDir, "prompt-engineering/github.copilot.cli"),
    );
    expect(fs.existsSync(path.resolve(marketplacesDir, copilotPromptSource!))).toBe(true);

    // Also verify default shared-root layout emits ./dist/<plugin>/<target>
    const sharedRoot = temp.makeTempDir("full-build-shared-");
    await runFullBuild(REPO_ROOT, {
      distDir: path.join(sharedRoot, "dist"),
      marketplacesDir: path.join(sharedRoot, "marketplaces"),
      catalogRootDir: sharedRoot,
    });
    const sharedClaude = JSON.parse(
      fs.readFileSync(path.join(sharedRoot, ".claude-plugin/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ name: string; source: string }> };
    expect(sharedClaude.plugins.find((p) => p.name === "prompt-engineering")?.source).toBe(
      "./dist/prompt-engineering/anthropic.claude-code.cli",
    );

    const unifiedCatalog = JSON.parse(
      fs.readFileSync(path.join(marketplacesDir, "catalog.json"), "utf8"),
    ) as { entries: unknown[] };
    expect(unifiedCatalog.entries).toHaveLength(10);
  });
});
