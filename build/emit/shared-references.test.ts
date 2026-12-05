import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { materializeSharedReferences } from "./shared-references.ts";
import { createTempDirTracker, REPO_ROOT } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("shared-references and self-contained prompt-engineering pack", () => {
  it("keeps prompt-engineering self-contained inside agent-plugin/skills/prompt-creator/references/pack without duplication", () => {
    const pluginDir = path.join(REPO_ROOT, "plugins/prompt-engineering");
    const promptPack = path.join(pluginDir, "agent-plugin/skills/prompt-creator/references/pack");
    const skillPack = path.join(pluginDir, "agent-plugin/skills/skill-creator/references/pack");

    expect(fs.existsSync(path.join(pluginDir, "references"))).toBe(false);
    expect(fs.existsSync(path.join(promptPack, "gemini/core.md"))).toBe(true);
    expect(fs.existsSync(skillPack)).toBe(false);

    const promptSkillMd = fs.readFileSync(
      path.join(pluginDir, "agent-plugin/skills/prompt-creator/SKILL.md"),
      "utf8",
    );
    const skillCreatorMd = fs.readFileSync(
      path.join(pluginDir, "agent-plugin/skills/skill-creator/SKILL.md"),
      "utf8",
    );
    expect(promptSkillMd).toContain("(references/pack/gemini/core.md)");
    expect(skillCreatorMd).toContain("(../prompt-creator/references/pack/gemini/core.md)");
  });

  it("supports sharedDir materialization and per-skill materialization for fixture plugins declaring sharedReferences", () => {
    const pluginDir = temp.makeTempDir("per-skill-refs-plugin-");
    const outRoot = temp.makeTempDir("per-skill-refs-out-");
    const skillsOut = path.join(outRoot, "skills");

    fs.mkdirSync(path.join(pluginDir, "references"), { recursive: true });
    fs.mkdirSync(path.join(pluginDir, "agent-plugin/skills/alpha"), { recursive: true });
    fs.mkdirSync(path.join(pluginDir, "agent-plugin/skills/beta"), { recursive: true });
    fs.writeFileSync(path.join(pluginDir, "references/guide.md"), "# Guide\n");
    fs.writeFileSync(
      path.join(pluginDir, "meta.json"),
      JSON.stringify({
        sharedReferences: [
          {
            source: "references",
            targets: ["skills/alpha/references/pack", "skills/beta/references/pack"],
          },
        ],
      }),
    );

    fs.cpSync(path.join(pluginDir, "agent-plugin/skills"), skillsOut, { recursive: true });
    materializeSharedReferences(pluginDir, skillsOut);

    expect(fs.readFileSync(path.join(skillsOut, "alpha/references/pack/guide.md"), "utf8")).toBe("# Guide\n");
    expect(fs.readFileSync(path.join(skillsOut, "beta/references/pack/guide.md"), "utf8")).toBe("# Guide\n");
    expect(fs.existsSync(path.join(outRoot, "references"))).toBe(false);
  });
});
