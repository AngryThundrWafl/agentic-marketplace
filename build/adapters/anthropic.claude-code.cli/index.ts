import fs from "node:fs";
import path from "node:path";
import { loadEffectiveMcpConfig } from "../../mcp/config.ts";
import { emitTargetMcpArtifacts } from "../../mcp/emit.ts";
import { emitCanonicalForClaude } from "../../translate/canonical.ts";
import type { TranslationPlan } from "../../translate/plan.ts";
import { BaseHarnessAdapter } from "../base.ts";

export class ClaudeCodeCliAdapter extends BaseHarnessAdapter {
  override readonly id = "anthropic.claude-code.cli";
  protected override readonly permissionsMdUrl = import.meta.url;
  protected override readonly containmentLabel = "claude dist output";

  protected override emitTargetFiles(plan: TranslationPlan, pluginDir: string, outputDir: string): void {
    fs.mkdirSync(path.join(outputDir, ".claude-plugin"), { recursive: true });

    const sourceManifest = this.readSourcePluginManifest(pluginDir);
    const claudeManifest = {
      name: sourceManifest.name,
      ...(sourceManifest.version ? { version: sourceManifest.version } : {}),
      ...(sourceManifest.description ? { description: sourceManifest.description } : {}),
      ...(sourceManifest.author ? { author: sourceManifest.author } : {}),
      ...(sourceManifest.license ? { license: sourceManifest.license } : {}),
    };
    fs.writeFileSync(
      path.join(outputDir, ".claude-plugin/plugin.json"),
      `${JSON.stringify(claudeManifest, null, 2)}\n`,
    );

    this.copyDocs(pluginDir, outputDir, ["README.md", "LICENSE"]);
    this.copySkillsAndReferences(pluginDir, outputDir, "skills");
    emitCanonicalForClaude(pluginDir, outputDir);
    this.copyOverrides(pluginDir, outputDir);

    const mcpConfig = loadEffectiveMcpConfig(pluginDir);
    if (mcpConfig) {
      emitTargetMcpArtifacts(this.id, mcpConfig, outputDir, plan);
    }
  }

  protected override verifyTargetFiles(outputDir: string, errors: string[]): void {
    const claudeManifestPath = path.join(outputDir, ".claude-plugin/plugin.json");
    if (!fs.existsSync(claudeManifestPath)) {
      errors.push("Missing .claude-plugin/plugin.json");
    } else {
      const prevErrors = errors.length;
      const parsed = this.readJsonSafe<{ name?: unknown }>(
        claudeManifestPath,
        ".claude-plugin/plugin.json",
        errors,
      );
      if (
        errors.length === prevErrors &&
        (!parsed || typeof parsed !== "object" || typeof parsed.name !== "string" || parsed.name.length === 0)
      ) {
        errors.push(".claude-plugin/plugin.json missing required name");
      }
    }

    // Claude Code ignores skills/commands/agents if placed inside .claude-plugin/
    for (const forbidden of ["skills", "commands", "agents", "hooks"]) {
      if (fs.existsSync(path.join(outputDir, ".claude-plugin", forbidden))) {
        errors.push(`Component directory "${forbidden}/" must be at emitted root, not inside .claude-plugin/`);
      }
    }
  }
}
