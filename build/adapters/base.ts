import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CapabilityRegistry } from "../capabilities/registry.ts";
import { writeContentManifestWithData } from "../emit/manifest.ts";
import type { SourcePluginManifest } from "../emit/npm-package.ts";
import { materializeSharedReferences } from "../emit/shared-references.ts";
import { extractMarkdownLinkDestinations } from "../lib/markdown-links.ts";
import type { NormalizedPlugin, TargetConfig } from "../model/component.ts";
import { generateCompatibilityReport, renderCompatibilityMarkdown } from "../translate/compatibility.ts";
import { verifyPermissionMatrix } from "../translate/permissions.ts";
import { buildTranslationPlan, type TranslationPlan } from "../translate/plan.ts";
import {
  checkDirectoryContainment,
  loadPluginValidators,
  type PluginValidators,
  type ValidationIssue,
} from "../validate-plugins.ts";
import { isInsideRoot } from "../validation/common.ts";
import type { EmissionResult, EmitOptions, HarnessAdapter, VerificationResult, VerifyOptions } from "./types.ts";

export abstract class BaseHarnessAdapter implements HarnessAdapter {
  abstract readonly id: string;
  readonly version: string = "0.1.0";
  readonly capabilityRegistryVersion: string;
  protected readonly validators: PluginValidators;
  protected abstract readonly permissionsMdUrl: string;
  protected abstract readonly containmentLabel: string;

  constructor(
    capabilityRegistryVersion = "working-tree",
    validators = loadPluginValidators(),
  ) {
    this.capabilityRegistryVersion = capabilityRegistryVersion;
    this.validators = validators;
  }

  capabilities(registry: CapabilityRegistry): Record<string, unknown> {
    return (registry.features[this.id] ?? {}) as unknown as Record<string, unknown>;
  }

  plan(
    plugin: NormalizedPlugin,
    target: TargetConfig,
    registry: CapabilityRegistry,
    equivalenceTests: Record<string, string> = {},
  ): TranslationPlan {
    const plan = buildTranslationPlan(
      plugin,
      target,
      registry,
      this.version,
      {
        sourceCommit: "working-tree",
        adapterVersion: this.version,
        capabilityRegistryVersion: this.capabilityRegistryVersion,
        buildId: "deterministic",
      },
      equivalenceTests,
    );
    this.customizePlan(plan);
    return plan;
  }

  async dryRun(plan: TranslationPlan): Promise<TranslationPlan> {
    return plan;
  }

  async emit(
    plan: TranslationPlan,
    pluginDir: string,
    outputDir: string,
    options: EmitOptions = {},
  ): Promise<EmissionResult> {
    if (plan.blockingFailures.length > 0) {
      throw new Error(`Refusing to emit ${plan.plugin.name} for ${this.id}: ${plan.blockingFailures.join("; ")}`);
    }

    const permPath = fileURLToPath(new URL("./permissions.md", this.permissionsMdUrl));
    const permRes = verifyPermissionMatrix(permPath);
    if (!permRes.ok) {
      throw new Error(`Permission matrix check failed for ${this.id}: ${permRes.errors.join("; ")}`);
    }

    fs.rmSync(outputDir, { recursive: true, force: true });
    fs.mkdirSync(outputDir, { recursive: true });

    await this.emitTargetFiles(plan, pluginDir, outputDir);

    const report = generateCompatibilityReport(plan);
    const emitMetadata = options.emitReleaseMetadata ?? true;
    const compatibilityPath = path.join(outputDir, "compatibility.json");
    let manifestPath = path.join(outputDir, "manifest.json");
    let manifest = {
      plugin: plan.plugin.name,
      version: plan.plugin.version,
      target: this.id,
      adapterVersion: this.version,
      capabilityRegistryVersion: this.capabilityRegistryVersion,
      inputs: {},
      outputs: {},
    };

    if (emitMetadata) {
      fs.writeFileSync(compatibilityPath, `${JSON.stringify(report, null, 2)}\n`);
      fs.writeFileSync(path.join(outputDir, "COMPATIBILITY.md"), renderCompatibilityMarkdown(report));

      const written = writeContentManifestWithData(outputDir, pluginDir, {
        plugin: plan.plugin.name,
        version: plan.plugin.version,
        target: this.id,
        adapterVersion: this.version,
        capabilityRegistryVersion: this.capabilityRegistryVersion,
      });
      manifestPath = written.manifestPath;
      manifest = written.manifest;
    }

    return {
      ok: true,
      outputDir,
      filesWritten: fs.readdirSync(outputDir),
      manifestPath,
      compatibilityPath,
      manifest,
      report,
    };
  }

  async verify(outputDir: string, options: VerifyOptions = {}): Promise<VerificationResult> {
    const errors: string[] = [];
    const containmentIssues: ValidationIssue[] = [];
    checkDirectoryContainment(outputDir, containmentIssues, this.containmentLabel);
    for (const issue of containmentIssues) {
      errors.push(`${issue.code}: ${issue.message}`);
    }

    await this.verifyTargetFiles(outputDir, errors);

    if (options.requireReleaseMetadata ?? true) {
      const compatPath = path.join(outputDir, "compatibility.json");
      if (!fs.existsSync(compatPath)) {
        errors.push("Missing compatibility.json");
      } else {
        const prevErrors = errors.length;
        const parsedCompat = this.readJsonSafe<unknown>(compatPath, "compatibility.json", errors);
        if (errors.length === prevErrors && !this.validators.compatibility(parsedCompat)) {
          errors.push("Emitted compatibility.json failed schema validation");
        }
      }

      if (!fs.existsSync(path.join(outputDir, "COMPATIBILITY.md"))) {
        errors.push("Missing COMPATIBILITY.md");
      }
      if (!fs.existsSync(path.join(outputDir, "manifest.json"))) {
        errors.push("Missing manifest.json");
      }
    }

    this.verifyEmittedSkillLinks(outputDir, errors);

    return { ok: errors.length === 0, errors };
  }

  private verifyEmittedSkillLinks(outputDir: string, errors: string[]): void {
    const resolvedOutput = path.resolve(outputDir);
    for (const relSkillsRoot of ["skills", ".opencode/skills"]) {
      const skillsRoot = path.join(resolvedOutput, relSkillsRoot);
      if (!fs.existsSync(skillsRoot) || !fs.statSync(skillsRoot).isDirectory()) continue;

      for (const entry of fs.readdirSync(skillsRoot, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const skillDir = path.join(skillsRoot, entry.name);
        const skillMdPath = path.join(skillDir, "SKILL.md");
        if (!fs.existsSync(skillMdPath)) continue;

        const content = fs.readFileSync(skillMdPath, "utf8");
        for (const rawTarget of extractMarkdownLinkDestinations(content)) {
          if (
            rawTarget.length === 0 ||
            rawTarget.startsWith("#") ||
            /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawTarget)
          ) {
            continue;
          }
          const cleanTarget = (rawTarget.split("#")[0] ?? "").split("?")[0] ?? "";
          if (!cleanTarget) continue;
          const resolvedTarget = path.resolve(skillDir, cleanTarget);
          if (!isInsideRoot(resolvedTarget, resolvedOutput)) {
            errors.push(`Skill link escapes emitted output root (${entry.name}): ${rawTarget}`);
          } else if (!fs.existsSync(resolvedTarget)) {
            errors.push(`Broken relative link in emitted ${relSkillsRoot}/${entry.name}/SKILL.md: ${rawTarget}`);
          }
        }
      }
    }
  }

  protected customizePlan(_plan: TranslationPlan): void {
    // Subclasses can override to add target-specific plan metadata or warnings.
  }

  protected abstract emitTargetFiles(
    plan: TranslationPlan,
    pluginDir: string,
    outputDir: string,
  ): Promise<void> | void;

  protected abstract verifyTargetFiles(outputDir: string, errors: string[]): Promise<void> | void;

  protected copyDocs(pluginDir: string, outputDir: string, docFiles: readonly string[]): string[] {
    const copied: string[] = [];
    for (const docFile of docFiles) {
      const srcDoc = path.join(pluginDir, docFile);
      if (fs.existsSync(srcDoc)) {
        fs.copyFileSync(srcDoc, path.join(outputDir, docFile));
        copied.push(docFile);
      }
    }
    return copied;
  }

  protected copySkillsAndReferences(pluginDir: string, outputDir: string, destRel: string): boolean {
    const skillsSrc = path.join(pluginDir, "agent-plugin/skills");
    if (!fs.existsSync(skillsSrc)) return false;
    const skillsDest = path.join(outputDir, destRel);
    fs.cpSync(skillsSrc, skillsDest, { recursive: true });
    materializeSharedReferences(pluginDir, skillsDest);
    return true;
  }

  protected copyOverrides(pluginDir: string, outputDir: string): boolean {
    const overrideDir = path.join(pluginDir, "overrides", this.id);
    if (!fs.existsSync(overrideDir)) return false;
    fs.cpSync(overrideDir, outputDir, { recursive: true });
    return true;
  }

  protected readSourcePluginManifest(pluginDir: string): SourcePluginManifest {
    return JSON.parse(
      fs.readFileSync(path.join(pluginDir, "agent-plugin/plugin.json"), "utf8"),
    ) as SourcePluginManifest;
  }

  protected readJsonSafe<T>(filePath: string, label: string, errors: string[]): T | null {
    try {
      return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
    } catch (err) {
      errors.push(`Invalid ${label}: ${String(err)}`);
      return null;
    }
  }
}
