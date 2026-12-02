import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findPublishablePackages, parsePublishArgs } from "./publish.ts";
import { createTempDirTracker } from "../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("npm publish CLI", () => {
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
});
