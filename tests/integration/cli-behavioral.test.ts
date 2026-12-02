import { execFileSync } from "node:child_process";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PiPackageAdapter } from "../../build/adapters/earendil.pi.package/index.ts";
import { CopilotCliAdapter } from "../../build/adapters/github.copilot.cli/index.ts";
import { OpenCodeCliAdapter } from "../../build/adapters/opencode.opencode.cli/index.ts";
import { normalizePlugin } from "../../build/model/normalize.ts";
import {
  createIsolatedCliEnv,
  createTempDirTracker,
  getTestRegistry,
  getTestValidators,
  readPluginVersion,
  REPO_ROOT,
} from "../helpers/test-utils.ts";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("harness CLI behavioral integration", () => {
  it("installs emitted dist artifacts into GitHub Copilot CLI", async () => {
    const adapter = new CopilotCliAdapter("working-tree", validators);
    const distRoot = temp.makeTempDir("phase5-dist-");
    const env = createIsolatedCliEnv(temp.makeTempDir("phase5-copilot-home-"));

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const pluginDir = path.join(REPO_ROOT, "plugins", pluginName);
      const plugin = normalizePlugin(pluginDir, validators);
      const target = plugin.targets.find((t) => t.id === "github.copilot.cli")!;
      const plan = adapter.plan(plugin, target, registry);
      const outDir = path.join(distRoot, pluginName, "github.copilot.cli");
      await adapter.emit(plan, pluginDir, outDir);

      execFileSync("copilot", ["plugin", "install", outDir], { env, encoding: "utf8" });
    }

    const listOut = execFileSync("copilot", ["plugin", "list"], { env, encoding: "utf8" });
    expect(listOut).toContain(`dockhand-gitops (v${readPluginVersion("dockhand-gitops")})`);
    expect(listOut).toContain(`prompt-engineering (v${readPluginVersion("prompt-engineering")})`);
  }, 30_000);

  it("runs behavioral OpenCode CLI checks for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new OpenCodeCliAdapter("working-tree", validators);
    const distRoot = temp.makeTempDir("oc-cli-dist-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const pluginDir = path.join(REPO_ROOT, "plugins", pluginName);
      const plugin = normalizePlugin(pluginDir, validators);
      const target = plugin.targets.find((t) => t.id === "opencode.opencode.cli")!;
      const plan = adapter.plan(plugin, target, registry);
      const outDir = path.join(distRoot, pluginName, "opencode.opencode.cli");
      await adapter.emit(plan, pluginDir, outDir);
    }

    const dockhandDist = path.join(distRoot, "dockhand-gitops/opencode.opencode.cli");
    const promptDist = path.join(distRoot, "prompt-engineering/opencode.opencode.cli");
    const env = createIsolatedCliEnv(temp.makeTempDir("oc-cli-env-"), {
      DOCKHAND_MCP_URL: "https://example.invalid/mcp",
      DOCKHAND_MCP_AUTH_TOKEN: "test-token",
    });

    const openCodeVersion = execFileSync("opencode", ["--version"], { env, encoding: "utf8" }).trim();
    const isOpenCodeV2 = /\bv?2\./.test(openCodeVersion);

    const dockhandDebugConfig = execFileSync("opencode", ["debug", "config"], {
      cwd: dockhandDist,
      env,
      encoding: "utf8",
    });
    expect(dockhandDebugConfig).toContain("dockhand");
    expect(dockhandDebugConfig).toContain(".opencode");

    const promptDebugConfig = execFileSync("opencode", ["debug", "config"], {
      cwd: promptDist,
      env,
      encoding: "utf8",
    });
    expect(promptDebugConfig).toContain("./.opencode/skills");
    expect(promptDebugConfig).toContain(".opencode");

    if (isOpenCodeV2) {
      const dockhandApiConfig = execFileSync("opencode", ["api", "--standalone", "GET", "/api/config"], {
        cwd: dockhandDist,
        env,
        encoding: "utf8",
      });
      expect(dockhandApiConfig).toContain("https://example.invalid/mcp");
      expect(dockhandApiConfig).toContain("Bearer test-token");
    } else {
      const dockhandSkills = execFileSync("opencode", ["debug", "skill"], {
        cwd: dockhandDist,
        env,
        encoding: "utf8",
      });
      expect(dockhandSkills).toContain('"name": "dockhand-gitops"');

      const promptSkills = execFileSync("opencode", ["debug", "skill"], {
        cwd: promptDist,
        env,
        encoding: "utf8",
      });
      expect(promptSkills).toContain('"name": "prompt-creator"');
      expect(promptSkills).toContain('"name": "skill-creator"');
    }
  }, 30_000);

  it("runs behavioral Pi package install/list checks for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new PiPackageAdapter("working-tree", validators);
    const distRoot = temp.makeTempDir("pi-cli-dist-");
    const env = createIsolatedCliEnv(temp.makeTempDir("pi-agent-home-"));

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const pluginDir = path.join(REPO_ROOT, "plugins", pluginName);
      const plugin = normalizePlugin(pluginDir, validators);
      const target = plugin.targets.find((t) => t.id === "earendil.pi.package")!;
      const plan = adapter.plan(plugin, target, registry);
      const outDir = path.join(distRoot, pluginName, "earendil.pi.package");
      await adapter.emit(plan, pluginDir, outDir);

      execFileSync("pi", ["install", outDir], { env, encoding: "utf8" });
    }

    const listOut = execFileSync("pi", ["list"], { env, encoding: "utf8" });
    expect(listOut).toContain("dockhand-gitops");
    expect(listOut).toContain("prompt-engineering");
  }, 30_000);
});
