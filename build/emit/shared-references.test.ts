import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { materializeSharedReferences } from "./shared-references.ts";
import { createTempDirTracker, REPO_ROOT } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

function listFilesRecursive(dir: string, prefix = ""): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...listFilesRecursive(path.join(dir, entry.name), rel));
    } else {
      files.push(rel);
    }
  }
  return files.sort();
}

describe("shared-references materialization", () => {
  it("emits prompt-engineering reference pack once under sharedDir and rewrites SKILL.md links", () => {
    const pluginDir = path.join(REPO_ROOT, "plugins/prompt-engineering");
    const sharedRefs = path.join(pluginDir, "references");
    const promptPack = path.join(pluginDir, "agent-plugin/skills/prompt-creator/references/pack");
    const skillPack = path.join(pluginDir, "agent-plugin/skills/skill-creator/references/pack");

    expect(fs.existsSync(sharedRefs)).toBe(true);
    expect(fs.existsSync(promptPack)).toBe(false);
    expect(fs.existsSync(skillPack)).toBe(false);

    const tmpOut = temp.makeTempDir("shared-refs-");
    const tmpSkills = path.join(tmpOut, "skills");
    fs.cpSync(path.join(pluginDir, "agent-plugin/skills"), tmpSkills, { recursive: true });
    materializeSharedReferences(pluginDir, tmpSkills);

    const expectedFiles = listFilesRecursive(sharedRefs);
    expect(expectedFiles.length).toBeGreaterThan(0);

    const sharedPack = path.join(tmpOut, "references/pack");
    expect(listFilesRecursive(sharedPack)).toEqual(expectedFiles);
    for (const file of expectedFiles) {
      expect(fs.readFileSync(path.join(sharedPack, file), "utf8")).toBe(
        fs.readFileSync(path.join(sharedRefs, file), "utf8"),
      );
    }

    for (const skillName of ["prompt-creator", "skill-creator"]) {
      expect(fs.existsSync(path.join(tmpSkills, skillName, "references/pack"))).toBe(false);
      const skillMd = fs.readFileSync(path.join(tmpSkills, skillName, "SKILL.md"), "utf8");
      expect(skillMd).toContain("(../../references/pack/gemini/core.md)");
      expect(skillMd).not.toContain("(references/pack/");
    }
  });

  it("supports per-skill materialization when sharedDir is omitted", () => {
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
