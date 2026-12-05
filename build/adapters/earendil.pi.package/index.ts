import fs from "node:fs";
import path from "node:path";
import { buildNpmPackageJson, resolveNpmScope } from "../../emit/npm-package.ts";
import { loadEffectiveMcpConfig } from "../../mcp/config.ts";
import { copyPiMcpRuntime, emitTargetMcpArtifacts } from "../../mcp/emit.ts";
import type { TranslationPlan } from "../../translate/plan.ts";
import { BaseHarnessAdapter } from "../base.ts";

export class PiPackageAdapter extends BaseHarnessAdapter {
  override readonly id = "earendil.pi.package";
  protected override readonly permissionsMdUrl = import.meta.url;
  protected override readonly containmentLabel = "pi dist output";

  protected override customizePlan(plan: TranslationPlan): void {
    if (plan.plugin.secrets.length > 0) {
      const secretNames = plan.plugin.secrets.map((s) => s.name).join(", ");
      plan.securityWarnings.push(
        `Requires environment variables (${secretNames}) for the bundled Pi MCP extension.`,
      );
    }
  }

  protected override emitTargetFiles(plan: TranslationPlan, pluginDir: string, outputDir: string): void {
    this.copyDocs(pluginDir, outputDir, ["README.md", "LICENSE", "CHANGELOG.md"]);

    const piResources: Record<string, string[]> = {};
    if (this.copySkillsAndReferences(pluginDir, outputDir, "skills")) {
      piResources.skills = ["./skills"];
    }

    this.copyOverrides(pluginDir, outputDir);

    const mcpConfig = loadEffectiveMcpConfig(pluginDir);
    if (mcpConfig) {
      emitTargetMcpArtifacts(this.id, mcpConfig, outputDir, plan);
    } else if (fs.existsSync(path.join(outputDir, "extensions"))) {
      copyPiMcpRuntime(outputDir);
    }

    if (fs.existsSync(path.join(outputDir, "extensions"))) {
      piResources.extensions = ["./extensions"];
    }

    const sourceManifest = this.readSourcePluginManifest(pluginDir);
    const hasSharedRefs = fs.existsSync(path.join(outputDir, "references"));
    const publishFiles = [
      ...(piResources.skills ? ["skills"] : []),
      ...(hasSharedRefs ? ["references"] : []),
      ...(piResources.extensions ? ["extensions"] : []),
      ...["README.md", "LICENSE", "CHANGELOG.md"].filter((docFile) => fs.existsSync(path.join(outputDir, docFile))),
    ];
    const piPackageJson = buildNpmPackageJson({
      sourceManifest,
      packageName: `${resolveNpmScope()}/${sourceManifest.name}`,
      keywords: ["pi-package"],
      files: publishFiles,
      extraFields: {
        pi: piResources,
      },
    });

    fs.writeFileSync(
      path.join(outputDir, "package.json"),
      `${JSON.stringify(piPackageJson, null, 2)}\n`,
    );
  }

  protected override verifyTargetFiles(outputDir: string, errors: string[]): void {
    const pkgPath = path.join(outputDir, "package.json");
    if (!fs.existsSync(pkgPath)) {
      errors.push("Missing package.json");
      return;
    }

    const prevErrors = errors.length;
    const parsed = this.readJsonSafe<{
      name?: unknown;
      keywords?: unknown;
      pi?: { skills?: unknown; extensions?: unknown };
    }>(pkgPath, "package.json", errors);
    if (errors.length > prevErrors) {
      return;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      errors.push("package.json must be a JSON object");
      return;
    }

    if (typeof parsed.name !== "string" || parsed.name.length === 0) {
      errors.push("package.json missing required name");
    }
    if (!Array.isArray(parsed.keywords) || !parsed.keywords.includes("pi-package")) {
      errors.push('package.json keywords must include "pi-package"');
    }

    const hasSkillsDir = fs.existsSync(path.join(outputDir, "skills"));
    if (hasSkillsDir || parsed.pi?.skills !== undefined) {
      if (!parsed.pi || !Array.isArray(parsed.pi.skills) || parsed.pi.skills.length === 0) {
        errors.push("package.json pi.skills must declare at least one skill directory");
      } else {
        for (const rel of parsed.pi.skills) {
          if (typeof rel !== "string" || !fs.existsSync(path.resolve(outputDir, rel))) {
            errors.push(`package.json pi.skills path does not exist: ${String(rel)}`);
          }
        }
      }
    }

    if (parsed.pi?.extensions !== undefined) {
      if (!Array.isArray(parsed.pi.extensions)) {
        errors.push("package.json pi.extensions must be an array");
      } else {
        for (const rel of parsed.pi.extensions) {
          if (typeof rel !== "string" || !fs.existsSync(path.resolve(outputDir, rel))) {
            errors.push(`package.json pi.extensions path does not exist: ${String(rel)}`);
          }
        }
      }
    }
  }
}
