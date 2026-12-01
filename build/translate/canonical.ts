import fs from "node:fs";
import path from "node:path";
import { isInsideRoot } from "../validation/common.ts";

export function emitCanonicalForClaude(pluginDir: string, outputDir: string): string[] {
  const emitted: string[] = [];
  const mappings: Array<{ src: string; dest: string }> = [
    { src: "canonical/agents", dest: "agents" },
    { src: "canonical/commands", dest: "commands" },
    { src: "canonical/rules", dest: "rules" },
    { src: "canonical/hooks", dest: "hooks" },
  ];

  const resolvedPluginDir = path.resolve(pluginDir);
  const realPluginDir = fs.existsSync(resolvedPluginDir) ? fs.realpathSync(resolvedPluginDir) : resolvedPluginDir;
  const resolvedOutputDir = path.resolve(outputDir);
  const realOutputDir = fs.existsSync(resolvedOutputDir) ? fs.realpathSync(resolvedOutputDir) : resolvedOutputDir;

  for (const m of mappings) {
    const srcPath = path.resolve(resolvedPluginDir, m.src);
    if (!isInsideRoot(srcPath, resolvedPluginDir)) {
      throw new Error(`Canonical source path escapes plugin root: ${srcPath}`);
    }
    if (!fs.existsSync(srcPath)) continue;
    const realSrcPath = fs.realpathSync(srcPath);
    if (!isInsideRoot(realSrcPath, realPluginDir)) {
      throw new Error(`Canonical source path resolves outside plugin root: ${srcPath}`);
    }

    const destPath = path.resolve(resolvedOutputDir, m.dest);
    if (!isInsideRoot(destPath, resolvedOutputDir)) {
      throw new Error(`Canonical destination path escapes output root: ${destPath}`);
    }
    if (fs.existsSync(destPath)) {
      const realDestPath = fs.realpathSync(destPath);
      if (!isInsideRoot(realDestPath, realOutputDir)) {
        throw new Error(`Canonical destination path resolves outside output root: ${destPath}`);
      }
    }

    fs.cpSync(srcPath, destPath, { recursive: true });
    emitted.push(m.dest);
  }
  return emitted;
}
