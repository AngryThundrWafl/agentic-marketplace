import fs from "node:fs";
import path from "node:path";
import { materializeSharedReferences } from "../../emit/shared-references.ts";
import { loadEffectiveMcpConfig } from "../../mcp/config.ts";
import { emitTargetMcpArtifacts } from "../../mcp/emit.ts";
import type { TranslationPlan } from "../../translate/plan.ts";
import { BaseHarnessAdapter } from "../base.ts";

export class CopilotCliAdapter extends BaseHarnessAdapter {
  override readonly id = "github.copilot.cli";
  protected override readonly permissionsMdUrl = import.meta.url;
  protected override readonly containmentLabel = "dist output";

  protected override emitTargetFiles(plan: TranslationPlan, pluginDir: string, outputDir: string): void {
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
    const pluginJsonPath = path.join(outputDir, "plugin.json");
    if (!fs.existsSync(pluginJsonPath)) {
      errors.push("Missing plugin.json in emitted output");
      return;
    }

    const prevErrors = errors.length;
    const pj = this.readJsonSafe<unknown>(pluginJsonPath, "plugin.json", errors);
    if (errors.length === prevErrors && !this.validators.plugin(pj)) {
      errors.push("Emitted plugin.json failed schema validation");
    }
  }
}
