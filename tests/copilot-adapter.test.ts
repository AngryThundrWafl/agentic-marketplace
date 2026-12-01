import { execFileSync } from "node:child_process";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CopilotCliAdapter } from "../build/adapters/github.copilot.cli/index.ts";
import { normalizePlugin } from "../build/model/normalize.ts";
import {
  assertDeterministicEmission,
  createIsolatedCliEnv,
  createTempDirTracker,
  getTestRegistry,
  getTestValidators,
  readPluginVersion,
  REPO_ROOT,
} from "./helpers/test-utils.ts";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("github.copilot.cli adapter end-to-end", () => {
  it("emits reproducible, verified dist packages for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new CopilotCliAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("phase5-dist1-");
    const outRoot2 = temp.makeTempDir("phase5-dist2-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);
    }
  });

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
});
