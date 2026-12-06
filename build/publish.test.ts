import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  findPublishablePackages,
  isVersionPublished,
  isVersionPublishedAsync,
  parsePublishArgs,
  publishNpmPackages,
} from "./publish.ts";
import { createTempDirTracker } from "../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();
const originalPath = process.env.PATH;

afterEach(() => {
  if (originalPath === undefined) {
    delete process.env.PATH;
  } else {
    process.env.PATH = originalPath;
  }
  vi.restoreAllMocks();
  temp.cleanup();
});

function installFakeNpm(publishedSpecs: string[] = []): { logFile: string } {
  const binDir = temp.makeTempDir("fake-npm-bin-");
  const logFile = path.join(binDir, "npm-calls.log");
  const npmBin = path.join(binDir, "npm");
  const publishedFile = path.join(binDir, "published.txt");
  fs.writeFileSync(publishedFile, publishedSpecs.join("\n"));

  const script = `#!/bin/sh
echo "$(pwd)|$*" >> "${logFile}"
if [ "$1" = "view" ]; then
  spec="$2"
  if grep -Fxq "$spec" "${publishedFile}"; then
    echo "\${spec##*@}"
    exit 0
  fi
  exit 1
fi
exit 0
`;
  fs.writeFileSync(npmBin, script);
  fs.chmodSync(npmBin, 0o755);
  process.env.PATH = `${binDir}${path.delimiter}${originalPath ?? ""}`;
  return { logFile };
}

function createPackageFixture(
  distRoot: string,
  plugin: string,
  target: string,
  pkgJson: Record<string, unknown>,
): string {
  const dir = path.join(distRoot, plugin, target);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify(pkgJson, null, 2));
  return dir;
}

describe("npm publish CLI", () => {
  it("parses publish CLI flags and rejects unknown or incomplete flags", () => {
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
    expect(parsePublishArgs([])).toEqual({});
    expect(() => parsePublishArgs(["--unknown-flag"])).toThrow();
    expect(() => parsePublishArgs(["--plugin"])).toThrow();
  });

  it("finds publishable npm packages sorted, skips non-dirs/non-npm targets, and errors on missing distRoot", () => {
    const missingRoot = path.join(temp.makeTempDir("missing-parent-"), "does-not-exist");
    expect(() => findPublishablePackages(missingRoot)).toThrow(/Missing npm package output directory/);

    const distRoot = temp.makeTempDir("dist-root-");
    fs.writeFileSync(path.join(distRoot, "stray-file.txt"), "ignore");

    createPackageFixture(distRoot, "zeta-plugin", "opencode.opencode.cli", { name: "@scope/zeta-opencode" });
    createPackageFixture(distRoot, "alpha-plugin", "earendil.pi.package", { name: "@scope/alpha-pi" });
    createPackageFixture(distRoot, "alpha-plugin", "opencode.opencode.cli", { name: "@scope/alpha-opencode" });
    // Non-npm target should be ignored even with package.json
    createPackageFixture(distRoot, "alpha-plugin", "github.copilot.cli", { name: "@scope/ignored" });
    // npm target directory without package.json should be ignored
    fs.mkdirSync(path.join(distRoot, "zeta-plugin", "earendil.pi.package"), { recursive: true });

    expect(findPublishablePackages(distRoot)).toEqual([
      path.join(distRoot, "alpha-plugin/earendil.pi.package"),
      path.join(distRoot, "alpha-plugin/opencode.opencode.cli"),
      path.join(distRoot, "zeta-plugin/opencode.opencode.cli"),
    ]);

    expect(findPublishablePackages(distRoot, "alpha-plugin")).toEqual([
      path.join(distRoot, "alpha-plugin/earendil.pi.package"),
      path.join(distRoot, "alpha-plugin/opencode.opencode.cli"),
    ]);
  });

  it("checks published versions synchronously and asynchronously via npm view", async () => {
    installFakeNpm(["@scope/demo@1.2.3", "@scope/other@2.0.0"]);

    expect(isVersionPublished("@scope/demo", "1.2.3")).toBe(true);
    expect(isVersionPublished("@scope/demo", "1.2.4")).toBe(false);

    expect(await isVersionPublishedAsync("@scope/other", "2.0.0")).toBe(true);
    expect(await isVersionPublishedAsync("@scope/other", "2.0.1")).toBe(false);
  });

  it("publishes with --dry-run, forwards --tag, and ignores skipPublished during dry-run", async () => {
    const { logFile } = installFakeNpm(["@scope/demo-pi@1.0.0"]);
    const distRoot = temp.makeTempDir("pub-dry-");
    const piDir = createPackageFixture(distRoot, "demo", "earendil.pi.package", {
      name: "@scope/demo-pi",
      version: "1.0.0",
    });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    await publishNpmPackages({
      distRoot,
      dryRun: true,
      skipPublished: true,
      tag: "next_1.0",
    });

    const calls = fs.readFileSync(logFile, "utf8").trim().split("\n");
    expect(calls).toEqual([
      `${fs.realpathSync(piDir)}|stage publish --access public --tag next_1.0 --dry-run`,
    ]);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining("[dry-run] Staging @scope/demo-pi@1.0.0 (tag: next_1.0)"));
  });

  it("skips already-published packages when skipPublished is enabled and defaults missing version to 0.0.0", async () => {
    const { logFile } = installFakeNpm(["@scope/already@1.2.0"]);
    const distRoot = temp.makeTempDir("pub-skip-");
    createPackageFixture(distRoot, "a-published", "earendil.pi.package", {
      name: "@scope/already",
      version: "1.2.0",
    });
    const unpubDir = createPackageFixture(distRoot, "b-unpublished", "opencode.opencode.cli", {
      name: "@scope/fresh",
    });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    await publishNpmPackages({
      distRoot,
      skipPublished: true,
    });

    const calls = fs.readFileSync(logFile, "utf8").trim().split("\n");
    expect(calls.some((line) => line.endsWith("|view @scope/already@1.2.0 version"))).toBe(true);
    expect(calls.some((line) => line.endsWith("|view @scope/fresh@0.0.0 version"))).toBe(true);
    expect(calls.filter((line) => line.includes("|stage publish"))).toEqual([
      `${fs.realpathSync(unpubDir)}|stage publish --access public`,
    ]);
    expect(logSpy).toHaveBeenCalledWith("Skipping @scope/already@1.2.0 (already published on npm).");
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining("Staging @scope/fresh@0.0.0"));
  });

  it("rejects empty package directories and invalid npm dist-tags", async () => {
    const emptyDist = temp.makeTempDir("pub-empty-");
    await expect(publishNpmPackages({ distRoot: emptyDist })).rejects.toThrow(
      /No publishable npm packages found/,
    );
    await expect(publishNpmPackages({ distRoot: emptyDist, plugin: "missing-plugin" })).rejects.toThrow(
      /for plugin "missing-plugin"/,
    );

    const distRoot = temp.makeTempDir("pub-bad-tag-");
    createPackageFixture(distRoot, "demo", "earendil.pi.package", {
      name: "@scope/demo-pi",
      version: "1.0.0",
    });
    await expect(publishNpmPackages({ distRoot, tag: "bad tag!" })).rejects.toThrow(/Invalid npm dist-tag/);
    await expect(publishNpmPackages({ distRoot, tag: "" })).rejects.toThrow(/Invalid npm dist-tag/);
  });
});
