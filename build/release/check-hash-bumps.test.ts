import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { detectUnbumpedOutputChanges } from "./check-hash-bumps.ts";
import { createTempDirTracker } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("check-hash-bumps", () => {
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
});
