import type { CapabilityRegistry } from "../capabilities/registry.ts";
import type { ContentHashManifest } from "../emit/manifest.ts";
import type { NormalizedPlugin, TargetConfig } from "../model/component.ts";
import type { CompatibilityReport } from "../translate/compatibility.ts";
import type { TranslationPlan } from "../translate/plan.ts";

export interface EmissionResult {
  ok: boolean;
  outputDir: string;
  filesWritten: string[];
  manifestPath: string;
  compatibilityPath: string;
  manifest: ContentHashManifest;
  report: CompatibilityReport;
}

export interface VerificationResult {
  ok: boolean;
  errors: string[];
}

export interface EmitOptions {
  /**
   * When false, emits only runtime plugin files without manifest.json / compatibility.json / COMPATIBILITY.md.
   * Defaults to true for adapter tests and CI releases.
   */
  emitReleaseMetadata?: boolean;
}

export interface VerifyOptions {
  /**
   * When false, skips checking for compatibility.json / COMPATIBILITY.md / manifest.json.
   * Defaults to true.
   */
  requireReleaseMetadata?: boolean;
}

export interface HarnessAdapter {
  readonly id: string;
  readonly version: string;
  readonly capabilityRegistryVersion: string;

  capabilities(registry: CapabilityRegistry): Record<string, unknown>;

  plan(
    plugin: NormalizedPlugin,
    target: TargetConfig,
    registry: CapabilityRegistry,
    equivalenceTests?: Record<string, string>,
  ): TranslationPlan;

  emit(
    plan: TranslationPlan,
    pluginDir: string,
    outputDir: string,
    options?: EmitOptions,
  ): Promise<EmissionResult>;

  verify(outputDir: string, options?: VerifyOptions): Promise<VerificationResult>;

  dryRun(plan: TranslationPlan): Promise<TranslationPlan>;
}
