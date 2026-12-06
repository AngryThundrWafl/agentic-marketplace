import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { detectUnbumpedOutputChanges } from "./check-hash-bumps.ts";
import { createTempDirTracker } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

function writeManifest(
  root: string,
  plugin: string,
  target: string,
  version: string,
  outputs: Record<string, string>,
  manifestTarget = target,
): void {
  const dir = path.join(root, plugin, target);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "manifest.json"),
    JSON.stringify({
      plugin,
      version,
      target: manifestTarget,
      adapterVersion: "0.1.0",
      capabilityRegistryVersion: "1",
      inputs: {},
      outputs,
    }),
  );
}

function writeChannelFiles(
  root: string,
  plugin: string,
  target: string,
  files: Record<string, string>,
): void {
  const baseDir = path.join(root, plugin, target);
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(baseDir, relPath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content);
  }
}

function sha256(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

describe("check-hash-bumps", () => {
  it("detects output hash changes when plugin version is not bumped and ignores bumped versions", () => {
    const curDir = temp.makeTempDir("cur-dist-");
    const baseDir = temp.makeTempDir("base-dist-");

    writeManifest(baseDir, "dockhand-gitops", "github.copilot.cli", "1.0.3", { "SKILL.md": "aaa" });
    writeManifest(curDir, "dockhand-gitops", "github.copilot.cli", "1.0.3", { "SKILL.md": "bbb" });
    writeManifest(baseDir, "prompt-engineering", "github.copilot.cli", "1.8.0", { "SKILL.md": "ccc" });
    writeManifest(curDir, "prompt-engineering", "github.copilot.cli", "1.8.1", { "SKILL.md": "ddd" });

    expect(detectUnbumpedOutputChanges(curDir, baseDir)).toEqual([
      {
        plugin: "dockhand-gitops",
        target: "github.copilot.cli",
        version: "1.0.3",
        changedOutputs: ["SKILL.md"],
      },
    ]);
  });

  it("supports non-manifest working trees with recursive files, added/deleted files, and version resolution across channel manifests", () => {
    const curDir = temp.makeTempDir("cur-wt-");
    const baseDir = temp.makeTempDir("base-wt-");

    const versionManifestPaths = [
      { target: "portable", file: "plugin.json", version: "1.1.0" },
      { target: "claude", file: ".claude-plugin/plugin.json", version: "1.2.0" },
      { target: "cursor", file: ".cursor-plugin/plugin.json", version: "1.3.0" },
      { target: "antigravity", file: ".antigravity-plugin/plugin.json", version: "1.4.0" },
      { target: "codex", file: ".codex-plugin/plugin.json", version: "1.5.0" },
      { target: "npm", file: "package.json", version: "1.6.0" },
    ];

    for (const item of versionManifestPaths) {
      writeChannelFiles(baseDir, "zeta", item.target, {
        [item.file]: JSON.stringify({ version: item.version }),
        "skills/main/SKILL.md": "same",
      });
      writeChannelFiles(curDir, "zeta", item.target, {
        [item.file]: JSON.stringify({ version: item.version }),
        "skills/main/SKILL.md": "same",
      });
    }

    // Mutate one nested file, add one file, delete one file without version bump; also fall back to "0.0.0" on malformed/missing manifest
    writeChannelFiles(baseDir, "alpha", "portable", {
      "plugin.json": "{broken json",
      "skills/sub/old.md": "old",
      "skills/sub/shared.md": "v1",
    });
    writeChannelFiles(curDir, "alpha", "portable", {
      "plugin.json": "{broken json",
      "skills/sub/added.md": "new",
      "skills/sub/shared.md": "v2",
    });

    // Version bump in .claude-plugin/plugin.json clears violation even when nested content changes
    writeChannelFiles(baseDir, "zeta", "claude", {
      ".claude-plugin/plugin.json": JSON.stringify({ version: "1.2.0" }),
      "skills/main/SKILL.md": "before",
    });
    writeChannelFiles(curDir, "zeta", "claude", {
      ".claude-plugin/plugin.json": JSON.stringify({ version: "1.2.1" }),
      "skills/main/SKILL.md": "after",
    });

    // Mutate package.json-backed channel without bump
    writeChannelFiles(curDir, "zeta", "npm", {
      "package.json": JSON.stringify({ version: "1.6.0" }),
      "skills/main/SKILL.md": "changed",
    });

    const violations = detectUnbumpedOutputChanges(curDir, baseDir);
    expect(violations).toEqual([
      {
        plugin: "alpha",
        target: "portable",
        version: "0.0.0",
        changedOutputs: ["skills/sub/added.md", "skills/sub/old.md", "skills/sub/shared.md"],
      },
      {
        plugin: "zeta",
        target: "npm",
        version: "1.6.0",
        changedOutputs: ["skills/main/SKILL.md"],
      },
    ]);
  });

  it("compares manifest baseline against non-manifest working tree consistently via dirKey even when manifest.target differs from directory name", () => {
    const baseDir = temp.makeTempDir("base-cross-");
    const curDir = temp.makeTempDir("cur-cross-");

    const pluginJson = JSON.stringify({ name: "demo", version: "1.0.0" });
    const unchangedSkill = "# Same\n";

    // Baseline has manifest.json in portable/ where manifest.target is "github.copilot.cli"
    writeManifest(
      baseDir,
      "demo",
      "portable",
      "1.0.0",
      {
        "plugin.json": sha256(pluginJson),
        "skills/main/SKILL.md": sha256(unchangedSkill),
      },
      "github.copilot.cli",
    );

    // Identical working-tree files should produce zero violations
    writeChannelFiles(curDir, "demo", "portable", {
      "plugin.json": pluginJson,
      "skills/main/SKILL.md": unchangedSkill,
    });
    expect(detectUnbumpedOutputChanges(curDir, baseDir)).toEqual([]);

    // Changing a working-tree file without bumping version is detected
    writeChannelFiles(curDir, "demo", "portable", {
      "plugin.json": pluginJson,
      "skills/main/SKILL.md": "# Changed\n",
    });
    expect(detectUnbumpedOutputChanges(curDir, baseDir)).toEqual([
      {
        plugin: "demo",
        target: "portable",
        version: "1.0.0",
        changedOutputs: ["skills/main/SKILL.md"],
      },
    ]);

    // Reverse: non-manifest baseline vs manifest current
    expect(detectUnbumpedOutputChanges(baseDir, curDir)).toEqual([
      {
        plugin: "demo",
        target: "github.copilot.cli",
        version: "1.0.0",
        changedOutputs: ["skills/main/SKILL.md"],
      },
    ]);
  });

  it("skips missing baseline/current targets, sorts violations by plugin/target, and throws on malformed manifest.json", () => {
    const curDir = temp.makeTempDir("cur-edge-");
    const baseDir = temp.makeTempDir("base-edge-");

    // Only in current or only in baseline -> no violations
    writeManifest(curDir, "only-current", "portable", "1.0.0", { "a.txt": "1" });
    writeManifest(baseDir, "only-baseline", "portable", "1.0.0", { "a.txt": "1" });

    // Non-existent baseline directory -> no violations
    expect(detectUnbumpedOutputChanges(curDir, path.join(baseDir, "missing"))).toEqual([]);

    // Multiple violations sorted by plugin/target
    writeManifest(baseDir, "b-plugin", "portable", "1.0.0", { "a.txt": "1" });
    writeManifest(curDir, "b-plugin", "portable", "1.0.0", { "a.txt": "2" });
    writeManifest(baseDir, "a-plugin", "portable", "1.0.0", { "a.txt": "1" });
    writeManifest(curDir, "a-plugin", "portable", "1.0.0", { "a.txt": "2" });
    writeManifest(baseDir, "a-plugin", "claude", "1.0.0", { "a.txt": "1" });
    writeManifest(curDir, "a-plugin", "claude", "1.0.0", { "a.txt": "2" });

    expect(detectUnbumpedOutputChanges(curDir, baseDir).map((v) => `${v.plugin}/${v.target}`)).toEqual([
      "a-plugin/claude",
      "a-plugin/portable",
      "b-plugin/portable",
    ]);

    // Malformed manifest.json throws explicit error
    const badManifestDir = path.join(curDir, "broken", "portable");
    fs.mkdirSync(badManifestDir, { recursive: true });
    fs.writeFileSync(path.join(badManifestDir, "manifest.json"), "{invalid");
    expect(() => detectUnbumpedOutputChanges(curDir, baseDir)).toThrow(/Malformed manifest JSON/);
  });
});
