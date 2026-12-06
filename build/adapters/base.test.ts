import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { CapabilityRegistry, TargetFeatureMatrix } from "../capabilities/registry.ts";
import { normalizePlugin } from "../model/normalize.ts";
import type { TranslationPlan } from "../translate/plan.ts";
import { BaseHarnessAdapter } from "./base.ts";
import {
  createTempDirTracker,
  createTempPluginFixture,
  getTestRegistry,
  getTestValidators,
} from "../../tests/helpers/test-utils.ts";

const PLUGIN_SCHEMA_URL = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const TEST_HARNESS_ID = "test.local.harness";

const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

function writeValidPermissionsMd(dir: string): string {
  const permPath = path.join(dir, "permissions.md");
  fs.writeFileSync(
    permPath,
    [
      "# Permission Matrix — `test.local.harness`",
      "",
      "| Canonical Permission | Privilege Level | Native Mapping | Enforcement Notes |",
      "|---|---|---|---|",
      "| `read-only` | 1 | Read-only hint | Advisory |",
      "| `restricted-shell` | 2 | Shell allowlist | Restricted |",
      "| `approval-required` | 2 | Prompt confirmation | Interactive |",
      "| `tool-exclusion` | 1 | **No equivalent — fail closed** | Server enforced |",
      "| `auth-required` | 2 | External env var | Never bundled |",
      "",
    ].join("\n"),
  );
  return permPath;
}

interface TestAdapterOptions {
  id?: string;
  permissionsMdUrl: string;
  skillsDestRel?: string;
  onEmit?: (plan: TranslationPlan, pluginDir: string, outputDir: string) => void;
  onVerify?: (outputDir: string, errors: string[]) => void;
}

class TestHarnessAdapter extends BaseHarnessAdapter {
  override readonly id: string;
  protected override readonly permissionsMdUrl: string;
  protected override readonly containmentLabel = "test dist output";
  private readonly skillsDestRel: string;
  private readonly onEmitHook: TestAdapterOptions["onEmit"];
  private readonly onVerifyHook: TestAdapterOptions["onVerify"];

  constructor(options: TestAdapterOptions) {
    super("working-tree", validators);
    this.id = options.id ?? TEST_HARNESS_ID;
    this.permissionsMdUrl = options.permissionsMdUrl;
    this.skillsDestRel = options.skillsDestRel ?? "skills";
    this.onEmitHook = options.onEmit;
    this.onVerifyHook = options.onVerify;
  }

  protected override emitTargetFiles(plan: TranslationPlan, pluginDir: string, outputDir: string): void {
    this.copySkillsAndReferences(pluginDir, outputDir, this.skillsDestRel);
    fs.copyFileSync(path.join(pluginDir, "agent-plugin/plugin.json"), path.join(outputDir, "plugin.json"));
    this.onEmitHook?.(plan, pluginDir, outputDir);
  }

  protected override verifyTargetFiles(outputDir: string, errors: string[]): void {
    this.onVerifyHook?.(outputDir, errors);
  }
}

function createTestAdapter(
  options: Omit<TestAdapterOptions, "permissionsMdUrl"> & { withValidPermissions?: boolean } = {},
): { adapter: TestHarnessAdapter; permDir: string } {
  const permDir = temp.makeTempDir("base-perm-");
  if (options.withValidPermissions ?? true) {
    writeValidPermissionsMd(permDir);
  }
  const permissionsMdUrl = pathToFileURL(path.join(permDir, "index.ts")).href;
  const adapter = new TestHarnessAdapter({ ...options, permissionsMdUrl });
  return { adapter, permDir };
}

function makeRegistryForTestHarness(withFeatures = false): CapabilityRegistry {
  const registry = getTestRegistry();
  registry.harnesses.push({
    id: TEST_HARNESS_ID,
    vendor: "Test",
    product: "Harness",
    surface: "cli",
    reverseDomainNamespace: null,
    documentationUrl: "https://example.invalid/docs",
    packageFormats: ["agent-plugins-1.0"],
  });
  if (withFeatures) {
    const sampleFeatures: TargetFeatureMatrix = {
      agentPlugins10: "standard",
      pluginRootExpansion: "native",
      agentSkills: "standard",
      mcpStdio: "native",
      mcpStreamableHttp: "native",
      mcpSse: "unsupported",
      agents: "unsupported",
      commands: "unsupported",
      rules: "unsupported",
      hooks: "unsupported",
      budgets: { skillDescriptionMaxChars: 1024 },
    };
    registry.features[TEST_HARNESS_ID] = sampleFeatures;
  }
  return registry;
}

function createDemoPluginFixture(skillBody: string, extraFiles?: Record<string, string>): string {
  return createTempPluginFixture(temp, {
    prefix: "base-adapter-src-",
    name: "link-demo",
    version: "1.0.0",
    pluginJson: {
      $schema: PLUGIN_SCHEMA_URL,
      name: "link-demo",
      version: "1.0.0",
    },
    skills: [
      {
        name: "demo",
        frontmatterLines: ["name: demo", "description: Demo skill for BaseHarnessAdapter."],
        body: skillBody,
      },
    ],
    metaJson: {
      targets: [{ id: TEST_HARNESS_ID, packageFormat: "agent-plugins-1.0" }],
      components: [
        {
          id: "link-demo:skill:demo",
          source: "agent-plugin/skills/demo/SKILL.md",
          optional: false,
          translations: { [TEST_HARNESS_ID]: "exact" },
        },
      ],
    },
    ...(extraFiles ? { extraFiles } : {}),
  });
}

describe("BaseHarnessAdapter", () => {
  it("returns target capabilities when registered and falls back to {} when absent", () => {
    const { adapter } = createTestAdapter();
    const withoutFeatures = makeRegistryForTestHarness(false);
    expect(adapter.capabilities(withoutFeatures)).toEqual({});

    const withFeatures = makeRegistryForTestHarness(true);
    expect(adapter.capabilities(withFeatures)).toEqual(withFeatures.features[TEST_HARNESS_ID]);
  });

  it("returns the translation plan from dryRun() without writing output", async () => {
    const { adapter } = createTestAdapter();
    const registry = makeRegistryForTestHarness();
    const pluginDir = createDemoPluginFixture("\n# Demo\n");
    const plugin = normalizePlugin(pluginDir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);

    const dry = await adapter.dryRun(plan);
    expect(dry).toBe(plan);
  });

  it("refuses to emit when plan has blockingFailures", async () => {
    const { adapter } = createTestAdapter();
    const registry = makeRegistryForTestHarness();
    const pluginDir = createDemoPluginFixture("\n# Demo\n");
    const plugin = normalizePlugin(pluginDir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
    plan.blockingFailures.push("simulated blocking failure");

    const outDir = temp.makeTempDir("base-blocked-out-");
    await expect(adapter.emit(plan, pluginDir, outDir)).rejects.toThrow(
      /Refusing to emit link-demo for test\.local\.harness: simulated blocking failure/,
    );
  });

  it("fails emit() when permissions.md is missing or invalid", async () => {
    const registry = makeRegistryForTestHarness();
    const pluginDir = createDemoPluginFixture("\n# Demo\n");
    const plugin = normalizePlugin(pluginDir, validators);

    const { adapter: missingPermAdapter } = createTestAdapter({ withValidPermissions: false });
    const plan = missingPermAdapter.plan(plugin, plugin.targets[0]!, registry);
    const out1 = temp.makeTempDir("base-missing-perm-");
    await expect(missingPermAdapter.emit(plan, pluginDir, out1)).rejects.toThrow(
      /Permission matrix check failed for test\.local\.harness: Missing permissions\.md/,
    );

    const { adapter: badPermAdapter, permDir } = createTestAdapter({ withValidPermissions: false });
    fs.writeFileSync(
      path.join(permDir, "permissions.md"),
      "| Canonical Permission | Privilege Level | Native Mapping | Enforcement Notes |\n|---|---|---|---|\n| `read-only` | 0 | Bad | Invalid level |\n",
    );
    const out2 = temp.makeTempDir("base-bad-perm-");
    await expect(badPermAdapter.emit(plan, pluginDir, out2)).rejects.toThrow(
      /Permission matrix check failed for test\.local\.harness/,
    );
  });

  it("wipes stale files in outputDir before emitting new output", async () => {
    const { adapter } = createTestAdapter();
    const registry = makeRegistryForTestHarness();
    const pluginDir = createDemoPluginFixture("\n# Demo\n");
    const plugin = normalizePlugin(pluginDir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);

    const outDir = temp.makeTempDir("base-stale-out-");
    const staleFile = path.join(outDir, "stale-artifact.txt");
    fs.writeFileSync(staleFile, "old content");

    await adapter.emit(plan, pluginDir, outDir);
    expect(fs.existsSync(staleFile)).toBe(false);
    expect(fs.existsSync(path.join(outDir, "plugin.json"))).toBe(true);
  });

  it("supports emitReleaseMetadata: false and verify(..., { requireReleaseMetadata: false })", async () => {
    const { adapter } = createTestAdapter();
    const registry = makeRegistryForTestHarness();
    const pluginDir = createDemoPluginFixture("\n# Demo\n");
    const plugin = normalizePlugin(pluginDir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
    const outDir = temp.makeTempDir("base-no-meta-");

    await adapter.emit(plan, pluginDir, outDir, { emitReleaseMetadata: false });
    expect(fs.existsSync(path.join(outDir, "compatibility.json"))).toBe(false);
    expect(fs.existsSync(path.join(outDir, "COMPATIBILITY.md"))).toBe(false);
    expect(fs.existsSync(path.join(outDir, "manifest.json"))).toBe(false);

    const strictVerify = await adapter.verify(outDir);
    expect(strictVerify.ok).toBe(false);
    expect(strictVerify.errors).toEqual(
      expect.arrayContaining(["Missing compatibility.json", "Missing COMPATIBILITY.md", "Missing manifest.json"]),
    );

    const relaxedVerify = await adapter.verify(outDir, { requireReleaseMetadata: false });
    expect(relaxedVerify.errors).toEqual([]);
    expect(relaxedVerify.ok).toBe(true);
  });

  it("reports containment, malformed compatibility.json, and schema-invalid compatibility.json errors in verify()", async () => {
    const { adapter } = createTestAdapter();
    const registry = makeRegistryForTestHarness();
    const pluginDir = createDemoPluginFixture("\n# Demo\n");
    const plugin = normalizePlugin(pluginDir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);

    // 1. Escaping symlink triggers containment error
    const outEscape = temp.makeTempDir("base-escape-out-");
    const outsideFile = path.join(temp.makeTempDir("base-outside-"), "secret.txt");
    fs.writeFileSync(outsideFile, "secret");
    await adapter.emit(plan, pluginDir, outEscape);
    fs.symlinkSync(outsideFile, path.join(outEscape, "escape-link"));

    const escapeRes = await adapter.verify(outEscape);
    expect(escapeRes.ok).toBe(false);
    expect(escapeRes.errors.some((e) => e.includes("CONTAINMENT_ESCAPE"))).toBe(true);

    // 2. Malformed compatibility.json
    const outMalformed = temp.makeTempDir("base-malformed-compat-");
    await adapter.emit(plan, pluginDir, outMalformed);
    fs.writeFileSync(path.join(outMalformed, "compatibility.json"), "{not-json");
    const malformedRes = await adapter.verify(outMalformed);
    expect(malformedRes.ok).toBe(false);
    expect(malformedRes.errors.some((e) => e.includes("Invalid compatibility.json"))).toBe(true);

    // 3. Schema-invalid compatibility.json
    const outSchemaInvalid = temp.makeTempDir("base-invalid-compat-");
    await adapter.emit(plan, pluginDir, outSchemaInvalid);
    fs.writeFileSync(path.join(outSchemaInvalid, "compatibility.json"), JSON.stringify({ unexpected: true }));
    const invalidRes = await adapter.verify(outSchemaInvalid);
    expect(invalidRes.ok).toBe(false);
    expect(invalidRes.errors).toContain("Emitted compatibility.json failed schema validation");
  });

  it("verifies emitted skill links including ?/# stripping, URI skips, ../ traversal, and .opencode/skills", async () => {
    const validBody = [
      "",
      'Read [Guide](references/guide.md "Guide Title"), [Angle](<references/guide.md>), and [Query](references/guide.md?tab=1#top).',
      "Skip [Section](#local-heading), [Web](https://example.com/docs), [Mail](mailto:test@example.com), and [Data](data:text/plain,hi).",
      "Inline `[Example](references/does-not-exist.md)`.",
      "",
      "```markdown",
      "[FencedExample](references/also-missing.md)",
      "```",
      "",
    ].join("\n");

    const pluginDir = createDemoPluginFixture(validBody, {
      "agent-plugin/skills/demo/references/guide.md": "# Guide\n",
    });
    const registry = makeRegistryForTestHarness();
    const plugin = normalizePlugin(pluginDir, validators);

    for (const skillsDestRel of ["skills", ".opencode/skills"]) {
      const { adapter } = createTestAdapter({ skillsDestRel });
      const outDir = temp.makeTempDir("base-links-out-");
      const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
      await adapter.emit(plan, pluginDir, outDir);

      const okRes = await adapter.verify(outDir);
      expect(okRes.errors).toEqual([]);
      expect(okRes.ok).toBe(true);

      const emittedSkillMd = path.join(outDir, skillsDestRel, "demo/SKILL.md");

      // Broken relative link with query/fragment still fails after stripping ? and #
      fs.appendFileSync(emittedSkillMd, "\nBroken [Missing](references/missing.md?v=2#sec).\n");
      const brokenRes = await adapter.verify(outDir);
      expect(brokenRes.ok).toBe(false);
      expect(brokenRes.errors.some((e) => e.includes("references/missing.md?v=2#sec"))).toBe(true);

      // ../ traversal escaping emitted output root fails with escape error
      const escapeRel = skillsDestRel === ".opencode/skills" ? "../../../../outside.md" : "../../../outside.md";
      fs.appendFileSync(emittedSkillMd, `\nEscape [Out](${escapeRel}).\n`);
      const escapeRes = await adapter.verify(outDir);
      expect(escapeRes.ok).toBe(false);
      expect(escapeRes.errors.some((e) => e.includes("Skill link escapes emitted output root (demo)"))).toBe(true);
    }
  });
});
