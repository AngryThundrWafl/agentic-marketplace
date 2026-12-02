import { execFileSync } from "node:child_process";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { validatePluginDir } from "../../build/validate-plugins.ts";
import {
  createIsolatedCliEnv,
  createTempDirTracker,
  getTestValidators,
  readPluginVersion,
  REPO_ROOT,
} from "../helpers/test-utils.ts";

const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("migrated portable plugins", () => {
  it("validates plugins/dockhand-gitops against Phase 0/1 schemas, containment, and skill rules", () => {
    const res = validatePluginDir(path.join(REPO_ROOT, "plugins/dockhand-gitops"), validators);
    expect(res.issues).toEqual([]);
    expect(res.ok).toBe(true);
  });

  it("validates plugins/prompt-engineering against Phase 0/1 schemas, containment, and skill rules", () => {
    const res = validatePluginDir(path.join(REPO_ROOT, "plugins/prompt-engineering"), validators);
    expect(res.issues).toEqual([]);
    expect(res.ok).toBe(true);
  });

  it("installs and lists both portable agent-plugin packages in GitHub Copilot CLI", () => {
    const env = createIsolatedCliEnv(temp.makeTempDir("copilot-phase1-"));
    const dockhandOut = execFileSync(
      "copilot",
      ["plugin", "install", path.join(REPO_ROOT, "plugins/dockhand-gitops/agent-plugin")],
      { env, encoding: "utf8" },
    );
    expect(dockhandOut).toContain('Plugin "dockhand-gitops" installed successfully. Installed 1 skill.');

    const promptOut = execFileSync(
      "copilot",
      ["plugin", "install", path.join(REPO_ROOT, "plugins/prompt-engineering/agent-plugin")],
      { env, encoding: "utf8" },
    );
    expect(promptOut).toContain('Plugin "prompt-engineering" installed successfully. Installed 2 skills.');

    const listOut = execFileSync("copilot", ["plugin", "list"], { env, encoding: "utf8" });
    expect(listOut).toContain(`dockhand-gitops (v${readPluginVersion("dockhand-gitops")})`);
    expect(listOut).toContain(`prompt-engineering (v${readPluginVersion("prompt-engineering")})`);
  }, 30_000);
});
