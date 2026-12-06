import fs from "node:fs";
import path from "node:path";
import type { ValidateFunction } from "ajv";
import { afterEach, describe, expect, it } from "vitest";
import { runFullBuild } from "../../build/cli.ts";
import { sha256File, type ContentHashManifest } from "../../build/emit/manifest.ts";
import type { CycloneDxBom } from "../../build/release/sbom.ts";
import {
  createTempDirTracker,
  getTestValidators,
  PINNED_REGISTRY_DATE,
  REPO_ROOT,
} from "../helpers/test-utils.ts";

const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

const GIT_CHANNELS: ReadonlyArray<readonly [plugin: string, channel: string]> = [
  ["copilot-code-review", "portable"],
  ["copilot-code-review", "claude"],
  ["copilot-code-review", "antigravity"],
  ["dockhand-gitops", "portable"],
  ["dockhand-gitops", "claude"],
  ["dockhand-gitops", "cursor"],
  ["dockhand-gitops", "antigravity"],
  ["prompt-engineering", "portable"],
  ["prompt-engineering", "claude"],
  ["prompt-engineering", "antigravity"],
];

const NPM_TARGETS: ReadonlyArray<readonly [plugin: string, target: string]> = [
  ["copilot-code-review", "opencode.opencode.cli"],
  ["copilot-code-review", "earendil.pi.package"],
  ["dockhand-gitops", "opencode.opencode.cli"],
  ["dockhand-gitops", "earendil.pi.package"],
  ["prompt-engineering", "opencode.opencode.cli"],
  ["prompt-engineering", "earendil.pi.package"],
];

const RELEASE_METADATA_FILES = [
  "manifest.json",
  "compatibility.json",
  "COMPATIBILITY.md",
  "bom.cdx.json",
  "SHA256SUMS",
  "provenance.json",
] as const;

function parseSha256Sums(checksumsPath: string): Record<string, string> {
  const raw = fs.readFileSync(checksumsPath, "utf8").trim();
  expect(raw.length).toBeGreaterThan(0);
  const entries: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const match = /^([0-9a-f]{64})  (.+)$/.exec(line);
    expect(match).not.toBeNull();
    entries[match![2]!] = match![1]!;
  }
  return entries;
}

function assertReleaseBundleDir(
  outDir: string,
  expectedLockfileSha256: string,
  compatibilityValidator: ValidateFunction,
): void {
  for (const req of RELEASE_METADATA_FILES) {
    expect(fs.existsSync(path.join(outDir, req)), `Missing ${req} in ${outDir}`).toBe(true);
  }

  const compatJson = JSON.parse(fs.readFileSync(path.join(outDir, "compatibility.json"), "utf8")) as unknown;
  expect(compatibilityValidator(compatJson), JSON.stringify(compatibilityValidator.errors)).toBe(true);

  const manifest = JSON.parse(fs.readFileSync(path.join(outDir, "manifest.json"), "utf8")) as ContentHashManifest;
  const checksums = parseSha256Sums(path.join(outDir, "SHA256SUMS"));

  for (const [relPath, expectedDigest] of Object.entries(checksums)) {
    const diskPath = path.join(outDir, relPath);
    expect(fs.existsSync(diskPath), `SHA256SUMS references missing file ${diskPath}`).toBe(true);
    expect(sha256File(diskPath)).toBe(expectedDigest);
  }

  for (const requiredChecksumKey of [...Object.keys(manifest.outputs), "bom.cdx.json", "manifest.json"]) {
    expect(checksums[requiredChecksumKey], `Missing ${requiredChecksumKey} in SHA256SUMS`).toBeDefined();
  }

  const provenance = JSON.parse(fs.readFileSync(path.join(outDir, "provenance.json"), "utf8")) as {
    plugin: string;
    version: string;
    target: string;
    adapterVersion: string;
    capabilityRegistryVersion: string;
    lockfileSha256: string;
    sbomFormat: string;
    artifacts: Record<string, string>;
  };
  expect(provenance.plugin).toBe(manifest.plugin);
  expect(provenance.version).toBe(manifest.version);
  expect(provenance.target).toBe(manifest.target);
  expect(provenance.adapterVersion).toBe(manifest.adapterVersion);
  expect(provenance.capabilityRegistryVersion).toBe(manifest.capabilityRegistryVersion);
  expect(provenance.lockfileSha256).toBe(expectedLockfileSha256);
  expect(provenance.sbomFormat).toBe("CycloneDX 1.6 JSON");
  expect(provenance.artifacts).toEqual(checksums);

  const bom = JSON.parse(fs.readFileSync(path.join(outDir, "bom.cdx.json"), "utf8")) as CycloneDxBom;
  expect(bom.bomFormat).toBe("CycloneDX");
  expect(bom.specVersion).toBe("1.6");
  expect(bom.metadata.component).toEqual({
    type: "application",
    name: `${manifest.plugin}-${manifest.target}`,
    version: manifest.version,
  });
  expect(bom.components.map((c) => c.name)).toEqual(
    Object.keys(manifest.outputs).sort((a, b) => a.localeCompare(b)),
  );
  for (const comp of bom.components) {
    expect(comp.type).toBe("file");
    expect(comp.hashes).toEqual([
      {
        alg: "SHA-256",
        content: sha256File(path.join(outDir, comp.name)),
      },
    ]);
  }
}

describe("full build, channel-split dist/out-npm, CycloneDX 1.6 SBOM, and marketplace catalogs", () => {
  it("emits lean git-marketplace dist/, out-npm packages, and all 5 catalogs when emitReleaseMetadata is false", async () => {
    const sharedRoot = temp.makeTempDir("full-build-slim-");
    const slimDist = path.join(sharedRoot, "dist");
    const slimNpm = path.join(sharedRoot, "out-npm");
    const slimMkt = path.join(sharedRoot, "marketplaces");

    await runFullBuild(REPO_ROOT, {
      distDir: slimDist,
      npmOutDir: slimNpm,
      marketplacesDir: slimMkt,
      catalogRootDir: sharedRoot,
      emitReleaseMetadata: false,
      referenceNow: PINNED_REGISTRY_DATE,
    });

    // Git-marketplace channels for dockhand-gitops and prompt-engineering (Codex shares portable/)
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/portable/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/claude/.claude-plugin/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/cursor/.cursor-plugin/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/antigravity/.antigravity-plugin/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/codex"))).toBe(false);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/opencode.opencode.cli"))).toBe(false);
    expect(fs.existsSync(path.join(slimDist, "dockhand-gitops/earendil.pi.package"))).toBe(false);

    // prompt-engineering shares portable/ across Copilot, Codex, and Cursor
    expect(fs.existsSync(path.join(slimDist, "prompt-engineering/portable/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "prompt-engineering/claude/.claude-plugin/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "prompt-engineering/antigravity/.antigravity-plugin/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(slimDist, "prompt-engineering/cursor"))).toBe(false);
    expect(fs.existsSync(path.join(slimDist, "prompt-engineering/codex"))).toBe(false);

    // Slim mode omits SBOM/manifest/compatibility/provenance bloat from both dist/ and out-npm/
    for (const [plugin, channel] of GIT_CHANNELS) {
      const outDir = path.join(slimDist, plugin, channel);
      for (const metadataFile of RELEASE_METADATA_FILES) {
        expect(fs.existsSync(path.join(outDir, metadataFile))).toBe(false);
      }
    }
    for (const [plugin, target] of NPM_TARGETS) {
      const outDir = path.join(slimNpm, plugin, target);
      expect(fs.existsSync(path.join(outDir, "package.json"))).toBe(true);
      if (target === "opencode.opencode.cli") {
        expect(fs.existsSync(path.join(outDir, "opencode.json"))).toBe(true);
        expect(fs.existsSync(path.join(outDir, "index.js"))).toBe(true);
      }
      for (const metadataFile of RELEASE_METADATA_FILES) {
        expect(fs.existsSync(path.join(outDir, metadataFile))).toBe(false);
      }
    }

    // All 5 marketplace catalogs reflect the exact channel-split layout
    const sharedCopilot = JSON.parse(
      fs.readFileSync(path.join(sharedRoot, ".github/plugin/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ name: string; source: string }> };
    expect(sharedCopilot.plugins.map((p) => ({ name: p.name, source: p.source }))).toEqual([
      { name: "copilot-code-review", source: "./dist/copilot-code-review/portable" },
      { name: "dockhand-gitops", source: "./dist/dockhand-gitops/portable" },
      { name: "prompt-engineering", source: "./dist/prompt-engineering/portable" },
    ]);

    const sharedClaude = JSON.parse(
      fs.readFileSync(path.join(sharedRoot, ".claude-plugin/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ name: string; source: string }> };
    expect(sharedClaude.plugins.map((p) => ({ name: p.name, source: p.source }))).toEqual([
      { name: "copilot-code-review", source: "./dist/copilot-code-review/claude" },
      { name: "dockhand-gitops", source: "./dist/dockhand-gitops/claude" },
      { name: "prompt-engineering", source: "./dist/prompt-engineering/claude" },
    ]);

    const sharedCursor = JSON.parse(
      fs.readFileSync(path.join(sharedRoot, ".cursor-plugin/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ name: string; source: string }> };
    expect(sharedCursor.plugins.map((p) => ({ name: p.name, source: p.source }))).toEqual([
      { name: "copilot-code-review", source: "./dist/copilot-code-review/portable" },
      { name: "dockhand-gitops", source: "./dist/dockhand-gitops/cursor" },
      { name: "prompt-engineering", source: "./dist/prompt-engineering/portable" },
    ]);

    const sharedCodex = JSON.parse(
      fs.readFileSync(path.join(sharedRoot, ".agents/plugins/marketplace.json"), "utf8"),
    ) as {
      plugins: Array<{
        name: string;
        source: { source: string; path: string };
        policy: { installation: string; authentication: string };
      }>;
    };
    expect(sharedCodex.plugins.map((p) => ({ name: p.name, source: p.source, policy: p.policy }))).toEqual([
      {
        name: "copilot-code-review",
        source: { source: "local", path: "./dist/copilot-code-review/portable" },
        policy: { installation: "AVAILABLE", authentication: "ON_FIRST_USE" },
      },
      {
        name: "dockhand-gitops",
        source: { source: "local", path: "./dist/dockhand-gitops/portable" },
        policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
      },
      {
        name: "prompt-engineering",
        source: { source: "local", path: "./dist/prompt-engineering/portable" },
        policy: { installation: "AVAILABLE", authentication: "ON_FIRST_USE" },
      },
    ]);

    const unifiedCatalog = JSON.parse(
      fs.readFileSync(path.join(slimMkt, "catalog.json"), "utf8"),
    ) as {
      schemaVersion: number;
      generatedFrom: string;
      entries: Array<{ plugin: string; target: string; channelPath: string }>;
    };
    expect(unifiedCatalog.schemaVersion).toBe(2);
    expect(unifiedCatalog.generatedFrom).toBe("compatibility.json");
    expect(
      unifiedCatalog.entries.map((e) => ({
        plugin: e.plugin,
        target: e.target,
        channelPath: e.channelPath,
      })),
    ).toEqual([
      { plugin: "copilot-code-review", target: "anthropic.claude-code.cli", channelPath: "dist/copilot-code-review/claude" },
      { plugin: "copilot-code-review", target: "anysphere.cursor.ide", channelPath: "dist/copilot-code-review/portable" },
      { plugin: "copilot-code-review", target: "earendil.pi.package", channelPath: "out-npm/copilot-code-review/earendil.pi.package" },
      { plugin: "copilot-code-review", target: "github.copilot.cli", channelPath: "dist/copilot-code-review/portable" },
      { plugin: "copilot-code-review", target: "google.antigravity.app", channelPath: "dist/copilot-code-review/antigravity" },
      { plugin: "copilot-code-review", target: "openai.codex.cli", channelPath: "dist/copilot-code-review/portable" },
      { plugin: "copilot-code-review", target: "opencode.opencode.cli", channelPath: "out-npm/copilot-code-review/opencode.opencode.cli" },
      { plugin: "dockhand-gitops", target: "anthropic.claude-code.cli", channelPath: "dist/dockhand-gitops/claude" },
      { plugin: "dockhand-gitops", target: "anysphere.cursor.ide", channelPath: "dist/dockhand-gitops/cursor" },
      { plugin: "dockhand-gitops", target: "earendil.pi.package", channelPath: "out-npm/dockhand-gitops/earendil.pi.package" },
      { plugin: "dockhand-gitops", target: "github.copilot.cli", channelPath: "dist/dockhand-gitops/portable" },
      { plugin: "dockhand-gitops", target: "google.antigravity.app", channelPath: "dist/dockhand-gitops/antigravity" },
      { plugin: "dockhand-gitops", target: "openai.codex.cli", channelPath: "dist/dockhand-gitops/portable" },
      { plugin: "dockhand-gitops", target: "opencode.opencode.cli", channelPath: "out-npm/dockhand-gitops/opencode.opencode.cli" },
      { plugin: "prompt-engineering", target: "anthropic.claude-code.cli", channelPath: "dist/prompt-engineering/claude" },
      { plugin: "prompt-engineering", target: "anysphere.cursor.ide", channelPath: "dist/prompt-engineering/portable" },
      { plugin: "prompt-engineering", target: "earendil.pi.package", channelPath: "out-npm/prompt-engineering/earendil.pi.package" },
      { plugin: "prompt-engineering", target: "github.copilot.cli", channelPath: "dist/prompt-engineering/portable" },
      { plugin: "prompt-engineering", target: "google.antigravity.app", channelPath: "dist/prompt-engineering/antigravity" },
      { plugin: "prompt-engineering", target: "openai.codex.cli", channelPath: "dist/prompt-engineering/portable" },
      { plugin: "prompt-engineering", target: "opencode.opencode.cli", channelPath: "out-npm/prompt-engineering/opencode.opencode.cli" },
    ]);
  });

  it("emits full CycloneDX 1.6 SBOM, SHA256SUMS, provenance, and schema-valid compatibility bundles when emitReleaseMetadata is true", async () => {
    const relDist = temp.makeTempDir("rel-dist-");
    const relNpm = temp.makeTempDir("rel-npm-");
    const relMkt = temp.makeTempDir("rel-mkt-");
    const expectedLockfileSha256 = sha256File(path.join(REPO_ROOT, "pnpm-lock.yaml"));

    await runFullBuild(REPO_ROOT, {
      distDir: relDist,
      npmOutDir: relNpm,
      marketplacesDir: relMkt,
      catalogRootDir: relMkt,
      emitReleaseMetadata: true,
      referenceNow: PINNED_REGISTRY_DATE,
    });

    for (const [plugin, channel] of GIT_CHANNELS) {
      assertReleaseBundleDir(
        path.join(relDist, plugin, channel),
        expectedLockfileSha256,
        validators.compatibility,
      );
    }

    for (const [plugin, target] of NPM_TARGETS) {
      assertReleaseBundleDir(
        path.join(relNpm, plugin, target),
        expectedLockfileSha256,
        validators.compatibility,
      );
    }
  });
});
