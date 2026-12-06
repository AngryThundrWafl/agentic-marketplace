import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parsePluginTag, verifyAllPluginsVersionSync, verifyPluginVersionSync } from "./verify-version-sync.ts";
import { createTempDirTracker, REPO_ROOT } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

interface PluginSyncFixtureOptions {
  pluginJson?: Record<string, unknown> | null;
  antigravityJson?: Record<string, unknown> | null;
  skills?: Array<{ name: string; skillMd?: string | null }>;
  changelog?: string | null;
}

function createRepoWithPlugin(pluginName: string, opts: PluginSyncFixtureOptions = {}): string {
  const repoRoot = temp.makeTempDir("ver-sync-");
  const pluginDir = path.join(repoRoot, "plugins", pluginName);
  fs.mkdirSync(path.join(pluginDir, "agent-plugin"), { recursive: true });

  if (opts.pluginJson !== null) {
    fs.writeFileSync(
      path.join(pluginDir, "agent-plugin/plugin.json"),
      JSON.stringify(opts.pluginJson ?? { name: pluginName, version: "1.2.3" }, null, 2),
    );
  }

  if (opts.antigravityJson !== undefined && opts.antigravityJson !== null) {
    const agyDir = path.join(pluginDir, "overrides/google.antigravity.app/.antigravity-plugin");
    fs.mkdirSync(agyDir, { recursive: true });
    fs.writeFileSync(path.join(agyDir, "plugin.json"), JSON.stringify(opts.antigravityJson, null, 2));
  }

  for (const skill of opts.skills ?? [{ name: "main" }]) {
    const skillDir = path.join(pluginDir, "agent-plugin/skills", skill.name);
    fs.mkdirSync(skillDir, { recursive: true });
    if (skill.skillMd !== null) {
      fs.writeFileSync(
        path.join(skillDir, "SKILL.md"),
        skill.skillMd ??
          `---\nname: ${skill.name}\ndescription: Test skill\nmetadata:\n  version: 1.2.3\n---\n# ${skill.name}\n`,
      );
    }
  }

  if (opts.changelog !== null) {
    fs.writeFileSync(
      path.join(pluginDir, "CHANGELOG.md"),
      opts.changelog ?? "# Changelog\n\n## 1.2.3\n\n- Initial release\n",
    );
  }

  return repoRoot;
}

describe("verify-version-sync", () => {
  it("passes live-repo smoke check across all shipped plugins", () => {
    expect(verifyAllPluginsVersionSync(REPO_ROOT)).toEqual({ ok: true, errors: [] });
  });

  it("parses valid, prerelease, and invalid plugin release tags", () => {
    expect(parsePluginTag("dockhand-gitops@v1.2.3")).toEqual({
      plugin: "dockhand-gitops",
      version: "1.2.3",
      isPrerelease: false,
    });
    expect(parsePluginTag("prompt-engineering@v1.9.0-beta.1")).toEqual({
      plugin: "prompt-engineering",
      version: "1.9.0-beta.1",
      isPrerelease: true,
    });

    for (const invalid of [
      "invalid-tag",
      "dockhand-gitops@1.2.3",
      "-leading-dash@v1.2.3",
      "Uppercase@v1.2.3",
      "dockhand-gitops@v1.2",
      "",
    ]) {
      expect(() => parsePluginTag(invalid)).toThrow(/Invalid plugin release tag/);
    }
  });

  it("verifies synchronized versions including antigravity override, multiple skills, and v-prefixed or dated changelog headings", () => {
    const repoRoot = createRepoWithPlugin("demo-plugin", {
      pluginJson: { name: "demo-plugin", version: "1.2.3" },
      antigravityJson: { name: "demo-plugin", version: "1.2.3" },
      skills: [{ name: "alpha" }, { name: "beta" }],
      changelog: "# Changelog\n\n## v1.2.3 (2026-12-05)\n\n- Release\n",
    });

    expect(verifyPluginVersionSync("demo-plugin", "1.2.3", repoRoot)).toEqual({ ok: true, errors: [] });
  });

  it("reports missing plugin directory and missing or mismatched plugin.json", () => {
    const emptyRepo = temp.makeTempDir("empty-repo-");
    const missingDir = verifyPluginVersionSync("absent-plugin", "1.0.0", emptyRepo);
    expect(missingDir.ok).toBe(false);
    expect(missingDir.errors).toEqual(["Plugin directory not found: plugins/absent-plugin"]);

    const noPluginJsonRepo = createRepoWithPlugin("no-manifest", { pluginJson: null });
    const noManifest = verifyPluginVersionSync("no-manifest", "1.2.3", noPluginJsonRepo);
    expect(noManifest.ok).toBe(false);
    expect(noManifest.errors).toContain("Missing plugins/no-manifest/agent-plugin/plugin.json");

    const mismatchRepo = createRepoWithPlugin("mismatch-manifest", {
      pluginJson: { name: "mismatch-manifest", version: "1.0.0" },
    });
    const mismatch = verifyPluginVersionSync("mismatch-manifest", "1.2.3", mismatchRepo);
    expect(mismatch.ok).toBe(false);
    expect(mismatch.errors).toContain('agent-plugin/plugin.json version "1.0.0" !== "1.2.3"');
  });

  it("reports antigravity override mismatch and SKILL.md missing or mismatched metadata.version", () => {
    const repoRoot = createRepoWithPlugin("bad-parts", {
      antigravityJson: { name: "bad-parts", version: "0.9.0" },
      skills: [
        {
          name: "no-meta-ver",
          skillMd: "---\nname: no-meta-ver\ndescription: Missing metadata version\n---\n# Skill\n",
        },
        {
          name: "wrong-meta-ver",
          skillMd:
            "---\nname: wrong-meta-ver\ndescription: Wrong version\nmetadata:\n  version: 0.1.0\n---\n# Skill\n",
        },
        {
          name: "empty-dir",
          skillMd: null,
        },
      ],
    });

    const res = verifyPluginVersionSync("bad-parts", "1.2.3", repoRoot);
    expect(res.ok).toBe(false);
    expect(res.errors).toContain('.antigravity-plugin/plugin.json version "0.9.0" !== "1.2.3"');
    expect(res.errors).toContain('skills/no-meta-ver/SKILL.md metadata.version "missing" !== "1.2.3"');
    expect(res.errors).toContain('skills/wrong-meta-ver/SKILL.md metadata.version "0.1.0" !== "1.2.3"');
  });

  it("enforces CHANGELOG.md existence and exact heading boundaries without matching prereleases for stable versions", () => {
    const noChangelogRepo = createRepoWithPlugin("no-changelog", { changelog: null });
    const missingCl = verifyPluginVersionSync("no-changelog", "1.2.3", noChangelogRepo);
    expect(missingCl.ok).toBe(false);
    expect(missingCl.errors).toContain("Missing plugins/no-changelog/CHANGELOG.md");

    const prereleaseHeadingRepo = createRepoWithPlugin("prerelease-cl", {
      changelog: "# Changelog\n\n## 1.2.3-beta.1\n\n- Beta only\n",
    });
    const betaMismatch = verifyPluginVersionSync("prerelease-cl", "1.2.3", prereleaseHeadingRepo);
    expect(betaMismatch.ok).toBe(false);
    expect(betaMismatch.errors).toContain('CHANGELOG.md does not contain a "## 1.2.3" release heading');

    const extendedVersionRepo = createRepoWithPlugin("extended-cl", {
      changelog: "# Changelog\n\n## 1.2.30\n\n- Different patch\n",
    });
    const extendedMismatch = verifyPluginVersionSync("extended-cl", "1.2.3", extendedVersionRepo);
    expect(extendedMismatch.ok).toBe(false);

    const vPrefixedRepo = createRepoWithPlugin("v-prefix-cl", {
      changelog: "# Changelog\n\n## v1.2.3\n\n- Release\n",
    });
    expect(verifyPluginVersionSync("v-prefix-cl", "1.2.3", vPrefixedRepo)).toEqual({ ok: true, errors: [] });

    const prereleaseTargetRepo = createRepoWithPlugin("prerelease-match", {
      pluginJson: { name: "prerelease-match", version: "1.2.3-beta.1" },
      skills: [
        {
          name: "main",
          skillMd:
            "---\nname: main\ndescription: Beta\nmetadata:\n  version: 1.2.3-beta.1\n---\n# main\n",
        },
      ],
      changelog: "# Changelog\n\n## 1.2.3-beta.1\n\n- Beta release\n",
    });
    expect(verifyPluginVersionSync("prerelease-match", "1.2.3-beta.1", prereleaseTargetRepo)).toEqual({
      ok: true,
      errors: [],
    });
  });

  it("reports missing plugins directory and per-plugin failures in verifyAllPluginsVersionSync", () => {
    const emptyRepo = temp.makeTempDir("no-plugins-dir-");
    const noPluginsRes = verifyAllPluginsVersionSync(emptyRepo);
    expect(noPluginsRes.ok).toBe(false);
    expect(noPluginsRes.errors[0]).toContain("Plugins directory not found:");

    const repoRoot = createRepoWithPlugin("alpha-missing-manifest", { pluginJson: null });
    const pluginsDir = path.join(repoRoot, "plugins");

    // Non-directory entry should be ignored
    fs.writeFileSync(path.join(pluginsDir, "README.txt"), "ignore me");

    // Plugin with missing version in plugin.json
    fs.mkdirSync(path.join(pluginsDir, "beta-no-version/agent-plugin"), { recursive: true });
    fs.writeFileSync(
      path.join(pluginsDir, "beta-no-version/agent-plugin/plugin.json"),
      JSON.stringify({ name: "beta-no-version" }),
    );

    // Plugin with valid plugin.json but mismatched CHANGELOG.md
    fs.mkdirSync(path.join(pluginsDir, "gamma-bad-sync/agent-plugin/skills/main"), { recursive: true });
    fs.writeFileSync(
      path.join(pluginsDir, "gamma-bad-sync/agent-plugin/plugin.json"),
      JSON.stringify({ name: "gamma-bad-sync", version: "2.0.0" }),
    );
    fs.writeFileSync(
      path.join(pluginsDir, "gamma-bad-sync/agent-plugin/skills/main/SKILL.md"),
      "---\nname: main\ndescription: Test\nmetadata:\n  version: 1.0.0\n---\n# main\n",
    );

    const res = verifyAllPluginsVersionSync(repoRoot);
    expect(res.ok).toBe(false);
    expect(res.errors).toContain("alpha-missing-manifest: missing agent-plugin/plugin.json");
    expect(res.errors).toContain("beta-no-version: missing version in agent-plugin/plugin.json");
    expect(res.errors).toContain(
      'gamma-bad-sync@2.0.0: skills/main/SKILL.md metadata.version "1.0.0" !== "2.0.0"',
    );
    expect(res.errors).toContain("gamma-bad-sync@2.0.0: Missing plugins/gamma-bad-sync/CHANGELOG.md");
  });
});
