import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  hashDirectory,
  sha256Buffer,
  sha256File,
  writeContentManifest,
  writeContentManifestWithData,
} from "./manifest.ts";
import { createTempDirTracker } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

function sha256(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

describe("content hash manifest utilities", () => {
  it("computes SHA-256 digests for buffers and files", () => {
    const dir = temp.makeTempDir("manifest-sha-");
    const filePath = path.join(dir, "sample.txt");
    fs.writeFileSync(filePath, "hello world");

    expect(sha256Buffer(Buffer.from("hello world"))).toBe(sha256("hello world"));
    expect(sha256File(filePath)).toBe(sha256("hello world"));
  });

  it("hashes nested directories deterministically, handles missing directories, and applies excludeFiles by basename and relative path", () => {
    const baseDir = temp.makeTempDir("manifest-hash-");
    expect(hashDirectory(path.join(baseDir, "does-not-exist"))).toEqual({});

    const files: Record<string, string> = {
      "z.txt": "z",
      "a/nested.txt": "nested",
      "a/skip-rel.txt": "skip-rel",
      "node_modules/pkg/index.js": "ignored-by-basename",
      "b/manifest.json": "ignored-by-basename",
    };
    for (const [rel, content] of Object.entries(files)) {
      const full = path.join(baseDir, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
    }

    const hashes = hashDirectory(baseDir, new Set(["node_modules", "manifest.json", "a/skip-rel.txt"]));
    expect(Object.keys(hashes)).toEqual(["a/nested.txt", "z.txt"]);
    expect(hashes).toEqual({
      "a/nested.txt": sha256("nested"),
      "z.txt": sha256("z"),
    });
  });

  it("writes manifest.json excluding node_modules from inputs and manifest.json from outputs", () => {
    const pluginDir = temp.makeTempDir("manifest-plugin-");
    const outputDir = temp.makeTempDir("manifest-out-");

    fs.mkdirSync(path.join(pluginDir, "agent-plugin"), { recursive: true });
    fs.writeFileSync(path.join(pluginDir, "agent-plugin/plugin.json"), '{"name":"demo"}');
    fs.mkdirSync(path.join(pluginDir, "node_modules/dep"), { recursive: true });
    fs.writeFileSync(path.join(pluginDir, "node_modules/dep/index.js"), "ignored");

    fs.mkdirSync(path.join(outputDir, "skills/main"), { recursive: true });
    fs.writeFileSync(path.join(outputDir, "plugin.json"), '{"name":"demo"}');
    fs.writeFileSync(path.join(outputDir, "skills/main/SKILL.md"), "# Main\n");
    // Pre-existing manifest.json must be excluded from outputs hashing
    fs.writeFileSync(path.join(outputDir, "manifest.json"), '{"stale":true}');

    const meta = {
      plugin: "demo",
      version: "1.0.0",
      target: "github.copilot.cli",
      adapterVersion: "0.1.0",
      capabilityRegistryVersion: "working-tree",
    };

    const { manifestPath, manifest } = writeContentManifestWithData(outputDir, pluginDir, meta);
    expect(manifestPath).toBe(path.join(outputDir, "manifest.json"));
    expect(manifest).toEqual({
      ...meta,
      inputs: {
        "agent-plugin/plugin.json": sha256('{"name":"demo"}'),
      },
      outputs: {
        "plugin.json": sha256('{"name":"demo"}'),
        "skills/main/SKILL.md": sha256("# Main\n"),
      },
    });

    const rawOnDisk = fs.readFileSync(manifestPath, "utf8");
    expect(rawOnDisk.endsWith("\n")).toBe(true);
    expect(JSON.parse(rawOnDisk)).toEqual(manifest);

    // writeContentManifest delegates and returns the path
    expect(writeContentManifest(outputDir, pluginDir, meta)).toBe(manifestPath);
  });
});
