import fs from "node:fs";
import path from "node:path";
import { isInsideRoot, isSuspiciousPathString } from "../validation/common.ts";

export interface SharedReferenceMapping {
  source: string;
  targets: string[];
  sharedDir?: string;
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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function rewriteSkillReferenceLinks(
  skillDir: string,
  fromRelPrefix: string,
  toRelPrefix: string,
): void {
  const normalizedFrom = fromRelPrefix.replace(/\\/g, "/").replace(/\/+$/, "");
  const normalizedTo = toRelPrefix.replace(/\\/g, "/").replace(/\/+$/, "");
  const linkPattern = new RegExp(
    `(\\[|\\(<?)${escapeRegExp(normalizedFrom)}/`,
    "g",
  );

  const skillMdPath = path.join(skillDir, "SKILL.md");
  if (fs.existsSync(skillMdPath)) {
    const content = fs.readFileSync(skillMdPath, "utf8");
    const updated = content.replace(linkPattern, `$1${normalizedTo}/`);
    if (updated !== content) {
      fs.writeFileSync(skillMdPath, updated);
    }
  }
}

function copyCheckedDir(srcDir: string, destDir: string, allowedRoot: string, label: string): void {
  if (!isInsideRoot(destDir, allowedRoot)) {
    throw new Error(`Shared references destination path escapes ${label}: ${destDir}`);
  }
  fs.mkdirSync(path.dirname(destDir), { recursive: true });
  const realRoot = fs.realpathSync(allowedRoot);
  const realDestParent = fs.realpathSync(path.dirname(destDir));
  if (!isInsideRoot(realDestParent, realRoot)) {
    throw new Error(`Shared references destination parent resolves outside ${label}: ${destDir}`);
  }
  if (fs.existsSync(destDir) && !isInsideRoot(fs.realpathSync(destDir), realRoot)) {
    throw new Error(`Shared references destination resolves outside ${label}: ${destDir}`);
  }
  fs.cpSync(srcDir, destDir, { recursive: true });
}

/**
 * Materializes plugin-root shared reference directories inside a built `skillsRootDir`
 * (per-skill by default, or once under `path.dirname(skillsRootDir)/<sharedDir>` with
 * rewritten relative `SKILL.md` links when `sharedDir` is declared).
 */
export function materializeSharedReferences(pluginDir: string, skillsRootDir: string): void {
  const mappings = loadSharedReferences(pluginDir);
  if (mappings.length === 0) return;

  const resolvedPluginDir = path.resolve(pluginDir);
  const realPluginDir = fs.existsSync(resolvedPluginDir) ? fs.realpathSync(resolvedPluginDir) : resolvedPluginDir;
  const resolvedSkillsRoot = path.resolve(skillsRootDir);
  const resolvedSharedBase = path.dirname(resolvedSkillsRoot);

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

    if (mapping.sharedDir) {
      if (isSuspiciousPathString(mapping.sharedDir)) {
        throw new Error(`Suspicious shared references sharedDir path: ${mapping.sharedDir}`);
      }
      const sharedDestDir = path.resolve(resolvedSharedBase, mapping.sharedDir);
      copyCheckedDir(srcDir, sharedDestDir, resolvedSharedBase, "shared base");

      for (const target of mapping.targets) {
        if (isSuspiciousPathString(target)) {
          throw new Error(`Suspicious shared references target path: ${target}`);
        }
        const relUnderSkills = target.startsWith("skills/") ? target.slice("skills/".length) : target;
        const slashIdx = relUnderSkills.indexOf("/");
        if (slashIdx <= 0) {
          throw new Error(`Invalid shared references target path: ${target}`);
        }
        const skillName = relUnderSkills.slice(0, slashIdx);
        const targetUnderSkill = relUnderSkills.slice(slashIdx + 1);
        const skillDir = path.resolve(resolvedSkillsRoot, skillName);
        if (!isInsideRoot(skillDir, resolvedSkillsRoot)) {
          throw new Error(`Shared references skill path escapes skills root: ${target}`);
        }
        const relativeRefPrefix = path.relative(skillDir, sharedDestDir).replace(/\\/g, "/");
        rewriteSkillReferenceLinks(skillDir, targetUnderSkill, relativeRefPrefix);
      }
      continue;
    }

    for (const target of mapping.targets) {
      if (isSuspiciousPathString(target)) {
        throw new Error(`Suspicious shared references target path: ${target}`);
      }
      const relUnderSkills = target.startsWith("skills/") ? target.slice("skills/".length) : target;
      const destDir = path.resolve(resolvedSkillsRoot, relUnderSkills);
      copyCheckedDir(srcDir, destDir, resolvedSkillsRoot, "skills root");
    }
  }
}
