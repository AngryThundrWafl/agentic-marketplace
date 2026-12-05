import fs from "node:fs";
import path from "node:path";
import { loadPortableMcpConfig } from "../../mcp/config.ts";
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
    this.copyOverrides(pluginDir, outputDir);

    const mcpConfig = loadPortableMcpConfig(pluginDir);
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
