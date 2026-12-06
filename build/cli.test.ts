import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveChannelSubdir, runFullBuild } from "./cli.ts";
import type { TargetConfig } from "./model/component.ts";
import { createTempDirTracker, PINNED_REGISTRY_DATE, REPO_ROOT } from "../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

const ENV_KEYS = [
  "MARKETPLACE_RELEASE_BUNDLE",
  "MARKETPLACE_RELEASE_REFS",
  "MARKETPLACE_REPOSITORY",
  "MARKETPLACE_PRESERVE_EXISTING_REFS",
] as const;

const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]])) as Record<
  (typeof ENV_KEYS)[number],
  string | undefined
>;

afterEach(() => {
  for (const key of ENV_KEYS) {
    const val = originalEnv[key];
    if (val === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = val;
    }
  }
  vi.restoreAllMocks();
  temp.cleanup();
});

interface TempRepoPluginOptions {
  pluginName?: string;
  targets?: TargetConfig[];
  skillBody?: string;
  translationStatus?: "exact" | "equivalent" | "partial" | "unsupported" | "unsafe";
  optional?: boolean;
}

function createTempBuildRepo(opts: TempRepoPluginOptions = {}): string {
  const repoRoot = temp.makeTempDir("cli-build-repo-");
  fs.cpSync(path.join(REPO_ROOT, "schemas"), path.join(repoRoot, "schemas"), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, "capabilities"), path.join(repoRoot, "capabilities"), { recursive: true });

  const pluginName = opts.pluginName ?? "demo-plugin";
  const targets = opts.targets ?? [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }];
  const status = opts.translationStatus ?? "exact";
  const translations = Object.fromEntries(targets.map((t) => [t.id, status]));

  const pluginDir = path.join(repoRoot, "plugins", pluginName);
  const skillDir = path.join(pluginDir, "agent-plugin/skills/main");
  fs.mkdirSync(skillDir, { recursive: true });

  fs.writeFileSync(
    path.join(pluginDir, "agent-plugin/plugin.json"),
    JSON.stringify(
      {
        $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        name: pluginName,
        version: "1.0.0",
        description: "Test build plugin",
      },
      null,
      2,
    ),
  );
  fs.writeFileSync(
    path.join(skillDir, "SKILL.md"),
    `---\nname: main\ndescription: Test skill\nmetadata:\n  version: 1.0.0\n---\n${opts.skillBody ?? "# Main\n\nInstructions.\n"}`,
  );
  fs.writeFileSync(
    path.join(pluginDir, "meta.json"),
    JSON.stringify(
      {
        $schema: "../../schemas/internal/meta.schema.json",
        targets,
        components: [
          {
            id: `${pluginName}:skill:main`,
            source: "agent-plugin/skills/main/SKILL.md",
            optional: opts.optional ?? false,
            translations,
          },
        ],
      },
      null,
      2,
    ),
  );

  return repoRoot;
}

describe("build CLI orchestrator", () => {
  it("resolves channel subdirectories for npm, portable, native, and unknown targets", () => {
    expect(resolveChannelSubdir({ id: "opencode.opencode.cli", packageFormat: "opencode-native" })).toBe(
      "opencode.opencode.cli",
    );
    expect(resolveChannelSubdir({ id: "earendil.pi.package", packageFormat: "pi-package" })).toBe(
      "earendil.pi.package",
    );
    expect(resolveChannelSubdir({ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" })).toBe("portable");
    expect(resolveChannelSubdir({ id: "openai.codex.cli", packageFormat: "agent-plugins-1.0" })).toBe("portable");
    expect(resolveChannelSubdir({ id: "anthropic.claude-code.cli", packageFormat: "claude-native" })).toBe("claude");
    expect(resolveChannelSubdir({ id: "anysphere.cursor.ide", packageFormat: "cursor-native" })).toBe("cursor");
    expect(resolveChannelSubdir({ id: "google.antigravity.app", packageFormat: "antigravity-native" })).toBe(
      "antigravity",
    );
    expect(resolveChannelSubdir({ id: "openai.codex.cli", packageFormat: "codex-native" })).toBe("codex");
    expect(resolveChannelSubdir({ id: "custom.vendor.cli", packageFormat: "claude-native" })).toBe("custom.vendor.cli");
  });

  it("uses referenceNow to detect stale capability evidence without relying on wall-clock time", async () => {
    const repoRoot = createTempBuildRepo();
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});

    await runFullBuild(repoRoot, {
      distDir: path.join(repoRoot, "dist"),
      npmOutDir: path.join(repoRoot, "out-npm"),
      marketplacesDir: path.join(repoRoot, "marketplaces"),
      catalogRootDir: repoRoot,
      referenceNow: PINNED_REGISTRY_DATE,
    });
    expect(warnSpy).not.toHaveBeenCalled();

    await runFullBuild(repoRoot, {
      distDir: path.join(repoRoot, "dist"),
      npmOutDir: path.join(repoRoot, "out-npm"),
      marketplacesDir: path.join(repoRoot, "marketplaces"),
      catalogRootDir: repoRoot,
      referenceNow: new Date("2030-01-01T00:00:00Z"),
    });
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("WARNING: Stale capability evidence (> 90 days):"));
  });

  it("rejects invalid or non-object MARKETPLACE_RELEASE_REFS JSON", async () => {
    const repoRoot = createTempBuildRepo();
    vi.spyOn(console, "log").mockImplementation(() => {});

    for (const raw of ["{not-json", '["array"]', '"string"', "null"]) {
      process.env.MARKETPLACE_RELEASE_REFS = raw;
      await expect(
        runFullBuild(repoRoot, {
          distDir: path.join(repoRoot, "dist"),
          npmOutDir: path.join(repoRoot, "out-npm"),
          marketplacesDir: path.join(repoRoot, "marketplaces"),
          catalogRootDir: repoRoot,
          referenceNow: PINNED_REGISTRY_DATE,
        }),
      ).rejects.toThrow(/Invalid MARKETPLACE_RELEASE_REFS JSON/);
    }
  });

  it("applies MARKETPLACE_REPOSITORY, MARKETPLACE_RELEASE_REFS, and MARKETPLACE_PRESERVE_EXISTING_REFS env vars", async () => {
    const repoRoot = createTempBuildRepo({ pluginName: "demo-plugin" });
    const marketplacesDir = path.join(repoRoot, "marketplaces");
    vi.spyOn(console, "log").mockImplementation(() => {});

    process.env.MARKETPLACE_REPOSITORY = "Org/Repo";
    process.env.MARKETPLACE_RELEASE_REFS = JSON.stringify({ "demo-plugin": "demo-plugin@v1.0.0" });

    await runFullBuild(repoRoot, {
      distDir: path.join(repoRoot, "dist"),
      npmOutDir: path.join(repoRoot, "out-npm"),
      marketplacesDir,
      catalogRootDir: repoRoot,
      referenceNow: PINNED_REGISTRY_DATE,
    });

    const copilot1 = JSON.parse(
      fs.readFileSync(path.join(repoRoot, ".github/plugin/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ source: unknown }> };
    expect(copilot1.plugins[0]?.source).toEqual({
      source: "github",
      repo: "Org/Repo",
      ref: "demo-plugin@v1.0.0",
      path: "dist/demo-plugin/portable",
    });

    // Rebuild without MARKETPLACE_RELEASE_REFS but with MARKETPLACE_PRESERVE_EXISTING_REFS=true
    delete process.env.MARKETPLACE_RELEASE_REFS;
    process.env.MARKETPLACE_PRESERVE_EXISTING_REFS = "true";

    await runFullBuild(repoRoot, {
      distDir: path.join(repoRoot, "dist"),
      npmOutDir: path.join(repoRoot, "out-npm"),
      marketplacesDir,
      catalogRootDir: repoRoot,
      referenceNow: PINNED_REGISTRY_DATE,
    });

    const catalogAfterPreserve = JSON.parse(
      fs.readFileSync(path.join(marketplacesDir, "catalog.json"), "utf8"),
    ) as { entries: Array<{ plugin: string; releaseRef?: string }> };
    expect(catalogAfterPreserve.entries[0]?.releaseRef).toBe("demo-plugin@v1.0.0");

    const copilot2 = JSON.parse(
      fs.readFileSync(path.join(repoRoot, ".github/plugin/marketplace.json"), "utf8"),
    ) as { plugins: Array<{ source: unknown }> };
    expect(copilot2.plugins[0]?.source).toEqual({
      source: "github",
      repo: "Org/Repo",
      ref: "demo-plugin@v1.0.0",
      path: "dist/demo-plugin/portable",
    });
  });

  it("aborts on translation plan blocking failures and unregistered targets without writing catalogs", async () => {
    const blockedRepo = createTempBuildRepo({
      pluginName: "blocked-plugin",
      translationStatus: "unsafe",
    });

    await expect(
      runFullBuild(blockedRepo, {
        distDir: path.join(blockedRepo, "dist"),
        npmOutDir: path.join(blockedRepo, "out-npm"),
        marketplacesDir: path.join(blockedRepo, "marketplaces"),
        catalogRootDir: blockedRepo,
        referenceNow: PINNED_REGISTRY_DATE,
      }),
    ).rejects.toThrow(/Translation plan failed for \(blocked-plugin, github\.copilot\.cli\)/);
    expect(fs.existsSync(path.join(blockedRepo, "marketplaces/catalog.json"))).toBe(false);

    const unregisteredRepo = createTempBuildRepo({
      pluginName: "unregistered-plugin",
      targets: [{ id: "acme.unknown.cli", packageFormat: "agent-plugins-1.0" }],
    });
    await expect(
      runFullBuild(unregisteredRepo, {
        distDir: path.join(unregisteredRepo, "dist"),
        npmOutDir: path.join(unregisteredRepo, "out-npm"),
        marketplacesDir: path.join(unregisteredRepo, "marketplaces"),
        catalogRootDir: unregisteredRepo,
        referenceNow: PINNED_REGISTRY_DATE,
      }),
    ).rejects.toThrow(/No adapter registered for target "acme\.unknown\.cli"/);
  });

  it("aborts when emitted output fails adapter verification without writing catalogs", async () => {
    const badVerifyRepo = createTempBuildRepo({
      pluginName: "broken-link-plugin",
      skillBody: "# Main\n\nSee [broken reference](./does-not-exist.md).\n",
    });

    await expect(
      runFullBuild(badVerifyRepo, {
        distDir: path.join(badVerifyRepo, "dist"),
        npmOutDir: path.join(badVerifyRepo, "out-npm"),
        marketplacesDir: path.join(badVerifyRepo, "marketplaces"),
        catalogRootDir: badVerifyRepo,
        referenceNow: PINNED_REGISTRY_DATE,
      }),
    ).rejects.toThrow(/Verification failed for \(broken-link-plugin, github\.copilot\.cli\)/);
    expect(fs.existsSync(path.join(badVerifyRepo, "marketplaces/catalog.json"))).toBe(false);
  });
});
