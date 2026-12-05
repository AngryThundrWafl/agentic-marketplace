import fs from "node:fs";
import path from "node:path";
import { materializeSharedReferences } from "../../emit/shared-references.ts";
import { loadEffectiveMcpConfig, loadPortableMcpConfig } from "../../mcp/config.ts";
import { emitTargetMcpArtifacts } from "../../mcp/emit.ts";
import { emitCanonicalForClaude } from "../../translate/canonical.ts";
import type { TranslationPlan } from "../../translate/plan.ts";
import { BaseHarnessAdapter } from "../base.ts";

export class CursorIdeAdapter extends BaseHarnessAdapter {
  override readonly id = "anysphere.cursor.ide";
  protected override readonly permissionsMdUrl = import.meta.url;
  protected override readonly containmentLabel = "cursor dist output";

  protected override customizePlan(plan: TranslationPlan): void {
    if (plan.target.packageFormat === "agent-plugins-1.0") {
      // Check for ${PLUGIN_ROOT} / ${PLUGIN_DATA} in portable mcp.json (Cursor does not expand them in portable mode)
      const hasMcp = plan.components.some(
        (c) => c.action === "emit" && c.component.type === "mcp-server",
      );
      if (hasMcp) {
        plan.securityWarnings.push(
          "Cursor agent-plugins-1.0 mode does not expand ${PLUGIN_ROOT} or ${PLUGIN_DATA} in mcp.json; use cursor-native if needed.",
        );
      }
    }
  }

  protected override emitTargetFiles(plan: TranslationPlan, pluginDir: string, outputDir: string): void {
    if (plan.target.packageFormat === "agent-plugins-1.0") {
      const portableMcp = loadPortableMcpConfig(pluginDir);
      if (portableMcp) {
        const serialized = JSON.stringify(portableMcp);
        if (serialized.includes("${PLUGIN_ROOT}") || serialized.includes("${PLUGIN_DATA}")) {
          throw new Error(
            `Cursor agent-plugins-1.0 does not expand \${PLUGIN_ROOT} or \${PLUGIN_DATA} in mcp.json for "${plan.plugin.name}"; use packageFormat "cursor-native".`,
          );
        }
      }
      const portableSrc = path.join(pluginDir, "agent-plugin");
      fs.cpSync(portableSrc, outputDir, { recursive: true });
      materializeSharedReferences(pluginDir, path.join(outputDir, "skills"));
      return;
    }

    fs.mkdirSync(path.join(outputDir, ".cursor-plugin"), { recursive: true });
    const sourceManifest = this.readSourcePluginManifest(pluginDir);
    const cursorManifest = {
      name: sourceManifest.name,
      ...(sourceManifest.version ? { version: sourceManifest.version } : {}),
      ...(sourceManifest.description ? { description: sourceManifest.description } : {}),
      ...(sourceManifest.author ? { author: sourceManifest.author } : {}),
      ...(sourceManifest.license ? { license: sourceManifest.license } : {}),
      ...(sourceManifest.keywords ? { keywords: sourceManifest.keywords } : {}),
    };
    fs.writeFileSync(
      path.join(outputDir, ".cursor-plugin/plugin.json"),
      `${JSON.stringify(cursorManifest, null, 2)}\n`,
    );

    this.copyDocs(pluginDir, outputDir, ["README.md", "LICENSE"]);
    this.copySkillsAndReferences(pluginDir, outputDir, "skills");
    emitCanonicalForClaude(pluginDir, outputDir);
    this.copyOverrides(pluginDir, outputDir);

    const mcpConfig = loadEffectiveMcpConfig(pluginDir);
    if (mcpConfig) {
      const serialized = JSON.stringify(mcpConfig);
      if (serialized.includes("${PLUGIN_ROOT}")) {
        plan.rewrittenFeatures.push({
          componentId: `${plan.plugin.name}:mcp-server:*`,
          feature: "pluginRootExpansion",
          from: "${PLUGIN_ROOT}",
          to: "${CURSOR_PLUGIN_ROOT}",
        });
      }
      emitTargetMcpArtifacts(this.id, mcpConfig, outputDir, plan);
    }
  }

  protected override verifyTargetFiles(outputDir: string, errors: string[]): void {
    const cursorManifestPath = path.join(outputDir, ".cursor-plugin/plugin.json");
    const portableManifestPath = path.join(outputDir, "plugin.json");

    if (fs.existsSync(cursorManifestPath)) {
      const prevErrors = errors.length;
      const parsed = this.readJsonSafe<{ name?: unknown }>(
        cursorManifestPath,
        ".cursor-plugin/plugin.json",
        errors,
      );
      if (
        errors.length === prevErrors &&
        (!parsed || typeof parsed !== "object" || typeof parsed.name !== "string" || parsed.name.length === 0)
      ) {
        errors.push(".cursor-plugin/plugin.json missing required name");
      }
      const mcpPath = path.join(outputDir, "mcp.json");
      if (fs.existsSync(mcpPath)) {
        const raw = fs.readFileSync(mcpPath, "utf8");
        if (raw.includes("${PLUGIN_ROOT}")) {
          errors.push("Cursor native mcp.json must rewrite ${PLUGIN_ROOT} to ${CURSOR_PLUGIN_ROOT}");
        }
        this.readJsonSafe<unknown>(mcpPath, "mcp.json", errors);
      }
      return;
    }

    if (!fs.existsSync(portableManifestPath)) {
      errors.push("Missing .cursor-plugin/plugin.json or portable plugin.json");
      return;
    }
    const prevErrors = errors.length;
    const pj = this.readJsonSafe<unknown>(portableManifestPath, "plugin.json", errors);
    if (errors.length === prevErrors && !this.validators.plugin(pj)) {
      errors.push("Emitted plugin.json failed schema validation");
    }
  }
}
