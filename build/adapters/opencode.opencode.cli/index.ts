import fs from "node:fs";
import path from "node:path";
import { buildNpmPackageJson, resolveNpmScope } from "../../emit/npm-package.ts";
import { loadEffectiveMcpConfig } from "../../mcp/config.ts";
import { emitTargetMcpArtifacts } from "../../mcp/emit.ts";
import type { TranslationPlan } from "../../translate/plan.ts";
import { isInsideRoot } from "../../validation/common.ts";
import { BaseHarnessAdapter } from "../base.ts";

export class OpenCodeCliAdapter extends BaseHarnessAdapter {
  override readonly id = "opencode.opencode.cli";
  protected override readonly permissionsMdUrl = import.meta.url;
  protected override readonly containmentLabel = "opencode dist output";

  protected override emitTargetFiles(plan: TranslationPlan, pluginDir: string, outputDir: string): void {
    fs.mkdirSync(path.join(outputDir, ".opencode"), { recursive: true });

    this.copyDocs(pluginDir, outputDir, ["README.md", "LICENSE", "CHANGELOG.md"]);
    this.copySkillsAndReferences(pluginDir, outputDir, ".opencode/skills");

    const resolvedPluginDir = fs.realpathSync(pluginDir);
    const resolvedOutputDir = fs.realpathSync(outputDir);
    const canonicalMappings: Array<{ src: string; dest: string }> = [
      { src: "canonical/agents", dest: ".opencode/agents" },
      { src: "canonical/commands", dest: ".opencode/commands" },
    ];
    for (const m of canonicalMappings) {
      const srcPath = path.resolve(pluginDir, m.src);
      if (!fs.existsSync(srcPath)) continue;
      const realSrcPath = fs.realpathSync(srcPath);
      if (!isInsideRoot(realSrcPath, resolvedPluginDir)) {
        throw new Error(`Canonical source path escapes plugin root: ${m.src}`);
      }
      const destPath = path.resolve(outputDir, m.dest);
      if (!isInsideRoot(destPath, resolvedOutputDir)) {
        throw new Error(`Canonical destination path escapes output root: ${m.dest}`);
      }
      fs.cpSync(realSrcPath, destPath, { recursive: true });
    }

    this.copyOverrides(pluginDir, outputDir);

    const openCodeConfigPath = path.join(outputDir, "opencode.json");
    const hasSkills = fs.existsSync(path.join(outputDir, ".opencode/skills"));
    const hasSharedRefs = fs.existsSync(path.join(outputDir, ".opencode/references"));
    const hasAgents = fs.existsSync(path.join(outputDir, ".opencode/agents"));
    const hasCommands = fs.existsSync(path.join(outputDir, ".opencode/commands"));

    let openCodeConfig: Record<string, unknown> = {};
    if (fs.existsSync(openCodeConfigPath)) {
      openCodeConfig = JSON.parse(fs.readFileSync(openCodeConfigPath, "utf8")) as Record<string, unknown>;
    }
    if (!openCodeConfig.$schema) {
      openCodeConfig.$schema = "https://opencode.ai/config.json";
    }
    if (hasSkills && !openCodeConfig.skills) {
      openCodeConfig.skills = ["./.opencode/skills"];
    }
    fs.writeFileSync(openCodeConfigPath, `${JSON.stringify(openCodeConfig, null, 2)}\n`);

    const mcpConfig = loadEffectiveMcpConfig(pluginDir);
    if (mcpConfig) {
      emitTargetMcpArtifacts(this.id, mcpConfig, outputDir, plan);
    }

    const sourceManifest = this.readSourcePluginManifest(pluginDir);
    const pluginId = `${resolveNpmScope()}/${sourceManifest.name}-opencode`;
    const pluginEntrySource = `import path from "node:path";
import { fileURLToPath } from "node:url";

const PKG_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = path.join(PKG_DIR, ".opencode/skills");

/**
 * OpenCode v2 plugin entrypoint registering bundled skills.
 */
export default {
  id: ${JSON.stringify(pluginId)},
  async setup(context) {
    if (${String(hasSkills)} && context?.skill?.transform) {
      await context.skill.transform((draft) => {
        draft.source({ type: "directory", path: SKILLS_DIR });
      });
    }
  },
};
`;
    fs.writeFileSync(path.join(outputDir, "index.js"), pluginEntrySource);

    const publishFiles = [
      "index.js",
      "opencode.json",
      ...(hasSkills ? [".opencode/skills"] : []),
      ...(hasSharedRefs ? [".opencode/references"] : []),
      ...(hasAgents ? [".opencode/agents"] : []),
      ...(hasCommands ? [".opencode/commands"] : []),
      ...["README.md", "LICENSE", "CHANGELOG.md"].filter((docFile) => fs.existsSync(path.join(outputDir, docFile))),
    ];
    const openCodePkgJson = buildNpmPackageJson({
      sourceManifest,
      packageName: pluginId,
      keywords: ["opencode", "opencode-plugin"],
      files: publishFiles,
      extraFields: {
        type: "module",
        main: "./index.js",
        exports: {
          ".": "./index.js",
        },
      },
    });
    fs.writeFileSync(
      path.join(outputDir, "package.json"),
      `${JSON.stringify(openCodePkgJson, null, 2)}\n`,
    );
  }

  protected override verifyTargetFiles(outputDir: string, errors: string[]): void {
    const skillsDir = path.join(outputDir, ".opencode/skills");

    const openCodeConfigPath = path.join(outputDir, "opencode.json");
    if (!fs.existsSync(openCodeConfigPath)) {
      errors.push("Missing opencode.json");
    } else {
      const prevErrors = errors.length;
      const parsed = this.readJsonSafe<Record<string, unknown>>(openCodeConfigPath, "opencode.json", errors);
      if (errors.length === prevErrors) {
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          errors.push("opencode.json must be a JSON object");
        } else {
          if (parsed.$schema !== "https://opencode.ai/config.json") {
            errors.push("opencode.json must declare $schema: https://opencode.ai/config.json");
          }
          if (fs.existsSync(skillsDir) && (!Array.isArray(parsed.skills) || parsed.skills.length === 0)) {
            errors.push("opencode.json must declare skills paths when .opencode/skills exists");
          }
          if (parsed.mcp !== undefined) {
            const mcp = parsed.mcp as Record<string, unknown> | null;
            if (!mcp || typeof mcp !== "object" || !mcp.servers || typeof mcp.servers !== "object") {
              errors.push("opencode.json mcp must declare a servers object for OpenCode v2");
            }
          }
        }
      }
    }

    const pkgPath = path.join(outputDir, "package.json");
    if (!fs.existsSync(pkgPath)) {
      errors.push("Missing package.json for OpenCode npm plugin");
    } else {
      const prevErrors = errors.length;
      const parsedPkg = this.readJsonSafe<{ name?: unknown; main?: unknown }>(pkgPath, "package.json", errors);
      if (errors.length === prevErrors) {
        if (!parsedPkg || typeof parsedPkg !== "object" || Array.isArray(parsedPkg)) {
          errors.push("package.json must be a JSON object");
        } else {
          if (typeof parsedPkg.name !== "string" || parsedPkg.name.length === 0) {
            errors.push("package.json missing required name");
          }
          if (parsedPkg.main !== "./index.js") {
            errors.push("package.json main must point to ./index.js");
          }
        }
      }
    }

    if (!fs.existsSync(path.join(outputDir, "index.js"))) {
      errors.push("Missing index.js for OpenCode npm plugin");
    }
  }
}
