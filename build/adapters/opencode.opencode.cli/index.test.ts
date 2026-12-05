import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { OpenCodeCliAdapter } from "./index.ts";
import {
  assertDeterministicEmission,
  createTempDirTracker,
  getTestValidators,
} from "../../../tests/helpers/test-utils.ts";

const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("opencode.opencode.cli adapter", () => {
  it("emits reproducible, verified OpenCode plugin packages for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new OpenCodeCliAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("oc-dist1-");
    const outRoot2 = temp.makeTempDir("oc-dist2-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const { out1 } = await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);
      expect(fs.existsSync(path.join(out1, ".opencode/skills"))).toBe(true);
    }

    const dockhandDist = path.join(outRoot1, "dockhand-gitops/opencode.opencode.cli");
    const openCodeConfigPath = path.join(dockhandDist, "opencode.json");
    expect(fs.existsSync(openCodeConfigPath)).toBe(true);
    const openCodeConfig = JSON.parse(fs.readFileSync(openCodeConfigPath, "utf8")) as {
      skills?: string[];
      mcp?: { servers?: { dockhand?: { type?: string; url?: string } } };
    };
    expect(openCodeConfig.skills).toEqual(["./.opencode/skills"]);
    expect(openCodeConfig.mcp?.servers?.dockhand?.type).toBe("remote");
    expect(openCodeConfig.mcp?.servers?.dockhand?.url).toBe("{env:DOCKHAND_MCP_URL}");
    expect(fs.existsSync(path.join(dockhandDist, ".opencode/skills/dockhand-gitops/SKILL.md"))).toBe(true);

    const dockhandPkg = JSON.parse(fs.readFileSync(path.join(dockhandDist, "package.json"), "utf8")) as {
      name: string;
      main: string;
      files: string[];
    };
    expect(dockhandPkg.name).toBe("@angrythundrwafl/dockhand-gitops-opencode");
    expect(dockhandPkg.main).toBe("./index.js");
    expect(dockhandPkg.files).toContain("opencode.json");
    expect(dockhandPkg.files).toContain(".opencode/skills");
    expect(fs.existsSync(path.join(dockhandDist, "index.js"))).toBe(true);

    const dockhandPluginMod = (await import(path.join(dockhandDist, "index.js"))) as {
      default: {
        id: string;
        setup: (context: {
          skill: { transform: (cb: (draft: { source: (src: unknown) => void }) => void) => Promise<void> };
        }) => Promise<void>;
      };
    };
    expect(dockhandPluginMod.default.id).toBe("@angrythundrwafl/dockhand-gitops-opencode");
    const registeredSkills: unknown[] = [];
    await dockhandPluginMod.default.setup({
      skill: {
        transform: async (cb) => {
          cb({ source: (src) => registeredSkills.push(src) });
        },
      },
    });
    expect(registeredSkills).toEqual([{ type: "directory", path: path.join(dockhandDist, ".opencode/skills") }]);

    const promptDist = path.join(outRoot1, "prompt-engineering/opencode.opencode.cli");
    const promptConfig = JSON.parse(fs.readFileSync(path.join(promptDist, "opencode.json"), "utf8")) as {
      skills?: string[];
    };
    expect(promptConfig.skills).toEqual(["./.opencode/skills"]);
    expect(fs.existsSync(path.join(promptDist, ".opencode/skills/prompt-creator/SKILL.md"))).toBe(true);
    expect(fs.existsSync(path.join(promptDist, ".opencode/skills/skill-creator/SKILL.md"))).toBe(true);
    expect(fs.existsSync(path.join(promptDist, ".opencode/references/pack/gemini/core.md"))).toBe(true);
    const promptPkg = JSON.parse(fs.readFileSync(path.join(promptDist, "package.json"), "utf8")) as {
      files: string[];
    };
    expect(promptPkg.files).toContain(".opencode/references");
  });
});
