import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { materializeSharedReferences } from "./shared-references.ts";
import { createTempDirTracker, REPO_ROOT } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("shared-references materialization", () => {
  it("stores prompt-engineering reference pack once at plugin root and materializes identical copies", () => {
    const pluginDir = path.join(REPO_ROOT, "plugins/prompt-engineering");
    const sharedRefs = path.join(pluginDir, "references");
    const promptPack = path.join(pluginDir, "agent-plugin/skills/prompt-creator/references/pack");
    const skillPack = path.join(pluginDir, "agent-plugin/skills/skill-creator/references/pack");

    expect(fs.existsSync(sharedRefs)).toBe(true);
    expect(fs.existsSync(promptPack)).toBe(false);
    expect(fs.existsSync(skillPack)).toBe(false);

    const tmpSkills = temp.makeTempDir("shared-refs-");
    materializeSharedReferences(pluginDir, tmpSkills);

    const listFilesRecursive = (dir: string, prefix = ""): string[] => {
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
    };

    const expectedFiles = listFilesRecursive(sharedRefs);
    expect(expectedFiles.length).toBeGreaterThan(0);

    for (const skillName of ["prompt-creator", "skill-creator"]) {
      const materialized = path.join(tmpSkills, skillName, "references/pack");
      expect(listFilesRecursive(materialized)).toEqual(expectedFiles);
      for (const file of expectedFiles) {
        expect(fs.readFileSync(path.join(materialized, file), "utf8")).toBe(
          fs.readFileSync(path.join(sharedRefs, file), "utf8"),
        );
      }
    }
  });
});
