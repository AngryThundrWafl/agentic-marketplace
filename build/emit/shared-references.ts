import fs from "node:fs";
import path from "node:path";
import { isInsideRoot, isSuspiciousPathString } from "../validation/common.ts";

export interface SharedReferenceMapping {
  source: string;
  targets: string[];
}

interface MetaWithSharedRefs {
  sharedReferences?: SharedReferenceMapping[];
}

/**
 * Reads `sharedReferences` declarations from a plugin's `meta.json`.
 */
export function loadSharedReferences(pluginDir: string): SharedReferenceMapping[] {
  const metaPath = path.join(pluginDir, "meta.json");
  if (!fs.existsSync(metaPath)) return [];
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as MetaWithSharedRefs;
  return meta.sharedReferences ?? [];
}

/**
 * Materializes plugin-root shared reference directories into each target skill's
 * directory inside a built `skillsRootDir` (e.g. `dist/<plugin>/<target>/skills`).
 */
export function materializeSharedReferences(pluginDir: string, skillsRootDir: string): void {
  const mappings = loadSharedReferences(pluginDir);
  if (mappings.length === 0) return;

  const resolvedPluginDir = path.resolve(pluginDir);
  const realPluginDir = fs.existsSync(resolvedPluginDir) ? fs.realpathSync(resolvedPluginDir) : resolvedPluginDir;
  const resolvedSkillsRoot = path.resolve(skillsRootDir);

  for (const mapping of mappings) {
    if (isSuspiciousPathString(mapping.source)) {
      throw new Error(`Suspicious shared references source path: ${mapping.source}`);
    }
    const srcDir = path.resolve(resolvedPluginDir, mapping.source);
    if (!isInsideRoot(srcDir, resolvedPluginDir)) {
      throw new Error(`Shared references source path escapes plugin root: ${mapping.source}`);
    }
    if (!fs.existsSync(srcDir)) {
      throw new Error(`Shared references source directory missing: ${srcDir}`);
    }
    const realSrcDir = fs.realpathSync(srcDir);
    if (!isInsideRoot(realSrcDir, realPluginDir)) {
      throw new Error(`Shared references source path resolves outside plugin root: ${mapping.source}`);
    }

    for (const target of mapping.targets) {
      if (isSuspiciousPathString(target)) {
        throw new Error(`Suspicious shared references target path: ${target}`);
      }
      const relUnderSkills = target.startsWith("skills/") ? target.slice("skills/".length) : target;
      const destDir = path.resolve(resolvedSkillsRoot, relUnderSkills);
      if (!isInsideRoot(destDir, resolvedSkillsRoot)) {
        throw new Error(`Shared references target path escapes skills root: ${target}`);
      }
      fs.mkdirSync(path.dirname(destDir), { recursive: true });
      const realSkillsRoot = fs.realpathSync(resolvedSkillsRoot);
      const realDestParent = fs.realpathSync(path.dirname(destDir));
      if (!isInsideRoot(realDestParent, realSkillsRoot)) {
        throw new Error(`Shared references target parent resolves outside skills root: ${target}`);
      }
      if (fs.existsSync(destDir) && !isInsideRoot(fs.realpathSync(destDir), realSkillsRoot)) {
        throw new Error(`Shared references target resolves outside skills root: ${target}`);
      }
      fs.cpSync(srcDir, destDir, { recursive: true });
    }
  }
}
