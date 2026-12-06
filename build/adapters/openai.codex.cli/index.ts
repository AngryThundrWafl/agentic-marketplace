import fs from "node:fs";
import path from "node:path";
import { materializeSharedReferences } from "../../emit/shared-references.ts";
import { loadEffectiveMcpConfig } from "../../mcp/config.ts";
import { emitTargetMcpArtifacts } from "../../mcp/emit.ts";
import type { TranslationPlan } from "../../translate/plan.ts";
import { BaseHarnessAdapter } from "../base.ts";

export class CodexCliAdapter extends BaseHarnessAdapter {
  override readonly id = "openai.codex.cli";
  protected override readonly permissionsMdUrl = import.meta.url;
  protected override readonly containmentLabel = "codex dist output";

  protected override emitTargetFiles(plan: TranslationPlan, pluginDir: string, outputDir: string): void {
    if (plan.target.packageFormat === "codex-native") {
      fs.mkdirSync(path.join(outputDir, ".codex-plugin"), { recursive: true });
      const sourceManifest = this.readSourcePluginManifest(pluginDir);
      const codexManifest = {
        name: sourceManifest.name,
        ...(sourceManifest.version ? { version: sourceManifest.version } : {}),
        ...(sourceManifest.description ? { description: sourceManifest.description } : {}),
        ...(sourceManifest.author ? { author: sourceManifest.author } : {}),
        ...(sourceManifest.license ? { license: sourceManifest.license } : {}),
      };
      fs.writeFileSync(
        path.join(outputDir, ".codex-plugin/plugin.json"),
        `${JSON.stringify(codexManifest, null, 2)}\n`,
      );
      this.copyDocs(pluginDir, outputDir, ["README.md", "LICENSE"]);
      this.copySkillsAndReferences(pluginDir, outputDir, "skills");
      this.copyOverrides(pluginDir, outputDir);

      const mcpConfig = loadEffectiveMcpConfig(pluginDir);
      if (mcpConfig) {
        emitTargetMcpArtifacts("openai.codex.cli:codex-native", mcpConfig, outputDir, plan);
      }
      return;
    }

    const portableSrc = path.join(pluginDir, "agent-plugin");
    fs.cpSync(portableSrc, outputDir, { recursive: true });
    materializeSharedReferences(pluginDir, path.join(outputDir, "skills"));

    const mcpConfig = loadEffectiveMcpConfig(pluginDir);
    if (mcpConfig) {
      // mcp.spec.json takes precedence over a copied agent-plugin/mcp.json: drop the
      // portable copy so the spec-derived (plan-filtered) artifact is emitted instead.
      if (fs.existsSync(path.join(pluginDir, "mcp.spec.json"))) {
        fs.rmSync(path.join(outputDir, "mcp.json"), { force: true });
      }
      emitTargetMcpArtifacts(this.id, mcpConfig, outputDir, plan);
    }
  }

  protected override verifyTargetFiles(outputDir: string, errors: string[]): void {
    const codexManifestPath = path.join(outputDir, ".codex-plugin/plugin.json");
    if (fs.existsSync(codexManifestPath)) {
      const prevErrors = errors.length;
      const parsed = this.readJsonSafe<{ name?: unknown }>(
        codexManifestPath,
        ".codex-plugin/plugin.json",
        errors,
      );
      if (
        errors.length === prevErrors &&
        (!parsed || typeof parsed !== "object" || typeof parsed.name !== "string" || parsed.name.length === 0)
      ) {
        errors.push(".codex-plugin/plugin.json missing required name");
      }
      return;
    }

    const pluginJsonPath = path.join(outputDir, "plugin.json");
    if (!fs.existsSync(pluginJsonPath)) {
      errors.push("Missing plugin.json in emitted Codex output");
      return;
    }
    const prevErrors = errors.length;
    const pj = this.readJsonSafe<unknown>(pluginJsonPath, "plugin.json", errors);
    if (errors.length === prevErrors && !this.validators.plugin(pj)) {
      errors.push("Emitted plugin.json failed schema validation");
    }
  }
}
