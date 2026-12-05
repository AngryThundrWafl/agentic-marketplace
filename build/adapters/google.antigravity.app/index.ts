import fs from "node:fs";
import path from "node:path";
import { loadEffectiveMcpConfig } from "../../mcp/config.ts";
import { emitTargetMcpArtifacts } from "../../mcp/emit.ts";
import type { TranslationPlan } from "../../translate/plan.ts";
import { BaseHarnessAdapter } from "../base.ts";

export class AntigravityAppAdapter extends BaseHarnessAdapter {
  override readonly id = "google.antigravity.app";
  override readonly version = "0.2.0";
  protected override readonly permissionsMdUrl = import.meta.url;
  protected override readonly containmentLabel = "antigravity dist output";

  protected override emitTargetFiles(plan: TranslationPlan, pluginDir: string, outputDir: string): void {
    this.copyDocs(pluginDir, outputDir, ["README.md", "LICENSE"]);
    this.copySkillsAndReferences(pluginDir, outputDir, "skills");

    const assetsSrc = path.join(pluginDir, "assets");
    if (fs.existsSync(assetsSrc) && fs.statSync(assetsSrc).isDirectory()) {
      fs.cpSync(assetsSrc, path.join(outputDir, "assets"), { recursive: true });
    }

    this.copyOverrides(pluginDir, outputDir);

    const agManifestPath = path.join(outputDir, ".antigravity-plugin/plugin.json");
    if (!fs.existsSync(agManifestPath)) {
      const sourceManifest = this.readSourcePluginManifest(pluginDir);
      const agMeta = plan.plugin.antigravity;
      const agManifest = {
        $schema: "https://antigravity.google/schemas/v1/plugin.json",
        name: sourceManifest.name,
        ...(agMeta?.displayName ? { displayName: agMeta.displayName } : {}),
        ...(sourceManifest.version ? { version: sourceManifest.version } : {}),
        ...(sourceManifest.description ? { description: sourceManifest.description } : {}),
        ...(agMeta?.logo ? { logo: agMeta.logo } : {}),
        ...(sourceManifest.author ? { author: sourceManifest.author } : {}),
        ...(sourceManifest.license ? { license: sourceManifest.license } : {}),
        ...(sourceManifest.keywords ? { keywords: sourceManifest.keywords } : {}),
        ...(agMeta?.suggestedPrompts?.length ? { suggestedPrompts: agMeta.suggestedPrompts } : {}),
      };
      fs.mkdirSync(path.dirname(agManifestPath), { recursive: true });
      fs.writeFileSync(agManifestPath, `${JSON.stringify(agManifest, null, 2)}\n`);
    }

    const mcpConfig = loadEffectiveMcpConfig(pluginDir);
    if (mcpConfig) {
      emitTargetMcpArtifacts(this.id, mcpConfig, outputDir, plan);
    }
  }

  protected override verifyTargetFiles(outputDir: string, errors: string[]): void {
    const agManifestPath = path.join(outputDir, ".antigravity-plugin/plugin.json");
    if (!fs.existsSync(agManifestPath)) {
      errors.push("Missing .antigravity-plugin/plugin.json");
      return;
    }

    const prevErrors = errors.length;
    const parsed = this.readJsonSafe<{ name?: unknown }>(
      agManifestPath,
      ".antigravity-plugin/plugin.json",
      errors,
    );
    if (
      errors.length === prevErrors &&
      (!parsed || typeof parsed !== "object" || typeof parsed.name !== "string" || parsed.name.length === 0)
    ) {
      errors.push(".antigravity-plugin/plugin.json missing required name");
    }
  }
}
