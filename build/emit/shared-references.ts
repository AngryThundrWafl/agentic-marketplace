import fs from "node:fs";
import path from "node:path";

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

  for (const mapping of mappings) {
    const srcDir = path.join(pluginDir, mapping.source);
    if (!fs.existsSync(srcDir)) {
      throw new Error(`Shared references source directory missing: ${srcDir}`);
    }
    for (const target of mapping.targets) {
      const relUnderSkills = target.startsWith("skills/") ? target.slice("skills/".length) : target;
      const destDir = path.join(skillsRootDir, relUnderSkills);
      fs.mkdirSync(path.dirname(destDir), { recursive: true });
      fs.cpSync(srcDir, destDir, { recursive: true });
    }
  }
}
