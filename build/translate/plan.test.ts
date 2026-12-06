import path from "node:path";
import { describe, expect, it } from "vitest";
import type {
  DependencyDeclaration,
  NormalizedComponent,
  NormalizedPlugin,
  SecretDeclaration,
  TargetConfig,
  TranslationStatus,
} from "../model/component.ts";
import { normalizePlugin } from "../model/normalize.ts";
import { generateCompatibilityReport, renderCompatibilityMarkdown } from "./compatibility.ts";
import { buildTranslationPlan } from "./plan.ts";
import {
  getTestRegistry,
  getTestValidators,
  readPluginVersion,
  REPO_ROOT,
} from "../../tests/helpers/test-utils.ts";

const validators = getTestValidators();
const registry = getTestRegistry();

function makeComponent(overrides: Partial<NormalizedComponent> & { id: string }): NormalizedComponent {
  return {
    type: "skill",
    source: "agent-plugin/skills/main/SKILL.md",
    sourceFormat: "agent-plugins-1.0",
    sourceVersion: "1.0.0",
    dependencies: [],
    optional: false,
    translations: { "github.copilot.cli": "exact" },
    omittedFeatures: {},
    security: {
      approvalRequired: false,
      networkRequired: false,
      filesystemAccess: "read",
      secretsRequired: [],
    },
    metadata: {
      kind: "skill",
      name: "main",
      description: "Main skill",
      bodyLines: 10,
    },
    provenance: {
      sourceCommit: "working-tree",
      adapterVersion: "0.1.0",
      capabilityRegistryVersion: "working-tree",
      buildId: "test",
    },
    ...overrides,
  };
}

function makePlugin(overrides: {
  name?: string;
  version?: string;
  targets?: TargetConfig[];
  secrets?: SecretDeclaration[];
  components?: NormalizedComponent[];
} = {}): NormalizedPlugin {
  return {
    name: overrides.name ?? "demo-plugin",
    version: overrides.version ?? "1.0.0",
    description: "Demo plugin",
    specSchema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
    developmentOnly: false,
    targets: overrides.targets ?? [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
    secrets: overrides.secrets ?? [],
    components: overrides.components ?? [makeComponent({ id: "demo-plugin:skill:main" })],
  };
}

describe("translation planning and compatibility report generation", () => {
  it("smoke-tests dockhand-gitops planning and schema-valid compatibility report generation", () => {
    const plugin = normalizePlugin(path.join(REPO_ROOT, "plugins/dockhand-gitops"), validators);
    const target = plugin.targets.find((t) => t.id === "github.copilot.cli");
    expect(target).toBeDefined();
    const plan = buildTranslationPlan(plugin, target!, registry, "0.1.0");

    expect(plan.blockingFailures).toEqual([]);
    const report = generateCompatibilityReport(plan);
    expect(validators.compatibility(report)).toBe(true);
    expect(report.emitted).toHaveLength(1);
    expect(report.omitted).toHaveLength(1);

    const md = renderCompatibilityMarkdown(report);
    expect(md).toContain(`dockhand-gitops (${readPluginVersion("dockhand-gitops")})`);
    expect(md).toContain("github.copilot.cli");
    expect(md).toContain("DOCKHAND_MCP_URL");
  });

  it("handles equivalent status with and without equivalenceTests", () => {
    const target: TargetConfig = { id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" };
    const compId = "demo-plugin:skill:main";
    const plugin = makePlugin({
      targets: [target],
      components: [
        makeComponent({
          id: compId,
          translations: { "github.copilot.cli": "equivalent" },
        }),
      ],
    });

    const missingTestPlan = buildTranslationPlan(plugin, target, registry, "0.1.0");
    expect(missingTestPlan.blockingFailures).toContain(
      `Component "${compId}" is "equivalent" on "github.copilot.cli" but no named equivalence test was provided`,
    );

    const passingPlan = buildTranslationPlan(plugin, target, registry, "0.1.0", undefined, {
      [compId]: "tests/equivalence/main.test.ts",
    });
    expect(passingPlan.blockingFailures).toEqual([]);
    const report = generateCompatibilityReport(passingPlan);
    expect(validators.compatibility(report)).toBe(true);
    expect(report.emitted).toEqual([
      {
        id: compId,
        status: "equivalent",
        adapterVersion: "0.1.0",
        equivalenceTest: "tests/equivalence/main.test.ts",
      },
    ]);
  });

  it("handles valid partial status with omittedFeatures and fails closed when omittedFeatures is empty", () => {
    const target: TargetConfig = { id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" };
    const compId = "demo-plugin:mcp-server:srv";

    const invalidPartialPlugin = makePlugin({
      targets: [target],
      components: [
        makeComponent({
          id: compId,
          type: "mcp-server",
          translations: { "github.copilot.cli": "partial" },
          omittedFeatures: {},
        }),
      ],
    });
    const invalidPlan = buildTranslationPlan(invalidPartialPlugin, target, registry, "0.1.0");
    expect(invalidPlan.blockingFailures.some((f) => f.includes("omittedFeatures"))).toBe(true);

    const validPartialPlugin = makePlugin({
      targets: [target],
      components: [
        makeComponent({
          id: compId,
          type: "mcp-server",
          translations: { "github.copilot.cli": "partial" },
          omittedFeatures: { "github.copilot.cli": ["enabledTools", "timeoutSeconds"] },
        }),
      ],
    });
    const validPlan = buildTranslationPlan(validPartialPlugin, target, registry, "0.1.0");
    expect(validPlan.blockingFailures).toEqual([]);
    const report = generateCompatibilityReport(validPlan);
    expect(validators.compatibility(report)).toBe(true);
    expect(report.emitted).toEqual([
      {
        id: compId,
        status: "partial",
        adapterVersion: "0.1.0",
        omittedFeatures: ["enabledTools", "timeoutSeconds"],
      },
    ]);
    expect(report.unsupportedFunctionality).toEqual([
      `${compId}: enabledTools`,
      `${compId}: timeoutSeconds`,
    ]);
  });

  it("fails closed on unregistered target, unsupported packageFormat, missing target status, unsafe status, and required unsupported", () => {
    const unregisteredTarget: TargetConfig = { id: "acme.unknown.cli", packageFormat: "agent-plugins-1.0" };
    const unregisteredPlan = buildTranslationPlan(
      makePlugin({
        components: [
          makeComponent({
            id: "demo-plugin:skill:main",
            translations: { "acme.unknown.cli": "exact" },
          }),
        ],
      }),
      unregisteredTarget,
      registry,
      "0.1.0",
    );
    expect(unregisteredPlan.blockingFailures).toContain(
      'Target "acme.unknown.cli" is not registered in capabilities/harnesses.yaml',
    );

    const badFormatTarget: TargetConfig = { id: "github.copilot.cli", packageFormat: "claude-native" };
    const badFormatPlan = buildTranslationPlan(makePlugin(), badFormatTarget, registry, "0.1.0");
    expect(badFormatPlan.blockingFailures).toContain(
      'Target "github.copilot.cli" does not support packageFormat "claude-native"',
    );

    const copilotTarget: TargetConfig = { id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" };
    const missingStatusPlan = buildTranslationPlan(
      makePlugin({
        components: [makeComponent({ id: "demo-plugin:skill:missing", translations: {} })],
      }),
      copilotTarget,
      registry,
      "0.1.0",
    );
    expect(missingStatusPlan.blockingFailures).toContain(
      'Component "demo-plugin:skill:missing" has no declared translation status for target "github.copilot.cli" in meta.json',
    );

    for (const status of ["unsafe", "unsupported"] as TranslationStatus[]) {
      const failPlan = buildTranslationPlan(
        makePlugin({
          components: [
            makeComponent({
              id: "demo-plugin:skill:req",
              optional: false,
              translations: { "github.copilot.cli": status },
            }),
          ],
        }),
        copilotTarget,
        registry,
        "0.1.0",
      );
      expect(failPlan.blockingFailures).toHaveLength(1);
      expect(() => generateCompatibilityReport(failPlan)).toThrow(/blocking failures/);
    }
  });

  it("emits Claude MCP sandbox warning only for Claude Code with MCP components and omits secret warnings when secrets are empty", () => {
    const claudeTarget: TargetConfig = { id: "anthropic.claude-code.cli", packageFormat: "claude-native" };
    const copilotTarget: TargetConfig = { id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" };

    const cleanClaudePlugin = makePlugin({
      targets: [claudeTarget],
      secrets: [],
      components: [
        makeComponent({
          id: "demo-plugin:skill:main",
          translations: { "anthropic.claude-code.cli": "exact" },
        }),
      ],
    });
    expect(buildTranslationPlan(cleanClaudePlugin, claudeTarget, registry, "0.1.0").securityWarnings).toEqual([]);

    const mcpByTypePlugin = makePlugin({
      targets: [claudeTarget, copilotTarget],
      secrets: [],
      components: [
        makeComponent({
          id: "demo-plugin:mcp-server:srv",
          type: "mcp-server",
          source: "mcp.spec.json",
          translations: {
            "anthropic.claude-code.cli": "exact",
            "github.copilot.cli": "exact",
          },
          metadata: { kind: "mcp-server", serverName: "srv", transport: "streamable-http" },
        }),
      ],
    });
    expect(buildTranslationPlan(mcpByTypePlugin, claudeTarget, registry, "0.1.0").securityWarnings).toEqual([
      "Claude Code MCP servers and hooks execute outside the sandbox.",
    ]);
    expect(buildTranslationPlan(mcpByTypePlugin, copilotTarget, registry, "0.1.0").securityWarnings).toEqual([]);

    // Also matches `.mcp.json` source even if component type is native-override
    const mcpByDotfilePlugin = makePlugin({
      targets: [claudeTarget],
      secrets: [{ name: "API_KEY", required: true, provisioning: "env" }],
      components: [
        makeComponent({
          id: "demo-plugin:native-override:mcp",
          type: "native-override",
          source: "overrides/anthropic.claude-code.cli/.mcp.json",
          translations: { "anthropic.claude-code.cli": "exact" },
          metadata: {
            kind: "native-override",
            targetId: "anthropic.claude-code.cli",
            relativePath: "overrides/anthropic.claude-code.cli/.mcp.json",
          },
        }),
      ],
    });
    expect(buildTranslationPlan(mcpByDotfilePlugin, claudeTarget, registry, "0.1.0").securityWarnings).toEqual([
      "Plugin requires external secrets/config: API_KEY (env)",
      "Claude Code MCP servers and hooks execute outside the sandbox.",
    ]);
  });

  it("populates nativeExtensions, dependencies, rewrittenFeatures, unsupportedFunctionality, and renders markdown sections", () => {
    const target: TargetConfig = { id: "anthropic.claude-code.cli", packageFormat: "claude-native" };
    const deps: DependencyDeclaration[] = [
      { type: "runtime", name: "node", versionConstraint: ">=20" },
      { type: "mcp-server", name: "dockhand" },
    ];
    const plugin = makePlugin({
      version: "2.3.4",
      targets: [target],
      secrets: [{ name: "TOKEN", required: true, provisioning: "target-secret-store" }],
      components: [
        makeComponent({
          id: "demo-plugin:skill:main",
          optional: false,
          dependencies: [deps[0]!],
          translations: { "anthropic.claude-code.cli": "equivalent" },
        }),
        makeComponent({
          id: "demo-plugin:native-override:hooks",
          type: "native-override",
          source: "overrides/anthropic.claude-code.cli/hooks.json",
          sourceVersion: "2.3.4",
          optional: true,
          dependencies: [deps[1]!],
          translations: { "anthropic.claude-code.cli": "partial" },
          omittedFeatures: { "anthropic.claude-code.cli": ["auto-approve"] },
          metadata: {
            kind: "native-override",
            targetId: "anthropic.claude-code.cli",
            relativePath: "overrides/anthropic.claude-code.cli/hooks.json",
          },
        }),
        makeComponent({
          id: "demo-plugin:command:opt",
          type: "command",
          source: "canonical/commands/opt.md",
          optional: true,
          translations: { "anthropic.claude-code.cli": "unsupported" },
          metadata: { kind: "command", relativePath: "canonical/commands/opt.md" },
        }),
      ],
    });

    const plan = buildTranslationPlan(plugin, target, registry, "0.2.0", undefined, {
      "demo-plugin:skill:main": "tests/eq.test.ts",
    });
    plan.rewrittenFeatures.push({
      componentId: "demo-plugin:skill:main",
      feature: "mcp-env",
      from: "${VAR}",
      to: "${env:VAR}",
    });

    const report = generateCompatibilityReport(plan);
    expect(validators.compatibility(report)).toBe(true);
    expect(report.nativeExtensions).toEqual([
      { source: "overrides/anthropic.claude-code.cli/hooks.json", version: "2.3.4" },
    ]);
    expect(report.dependencies).toEqual([
      { name: "node", type: "runtime", required: true, resolved: true },
      { name: "dockhand", type: "mcp-server", required: false, resolved: true },
    ]);
    expect(report.rewrittenFeatures).toEqual([
      { componentId: "demo-plugin:skill:main", feature: "mcp-env", from: "${VAR}", to: "${env:VAR}" },
    ]);
    expect(report.omitted).toEqual([
      {
        id: "demo-plugin:command:opt",
        reason: "Unsupported on anthropic.claude-code.cli (optional component omitted)",
        optional: true,
      },
    ]);
    expect(report.unsupportedFunctionality).toEqual([
      "demo-plugin:native-override:hooks: auto-approve",
      "demo-plugin:command:opt: Unsupported on anthropic.claude-code.cli (optional component omitted)",
    ]);

    const md = renderCompatibilityMarkdown(report);
    expect(md).toContain("test: `tests/eq.test.ts`");
    expect(md).toContain("omitted: auto-approve");
    expect(md).toContain("## Omitted Components");
    expect(md).toContain("`demo-plugin:command:opt` (optional: true)");
    expect(md).toContain("## Security Warnings");
    expect(md).toContain("TOKEN (target-secret-store)");

    // Minimal clean report omits Omitted Components & Security Warnings headings
    const minimalPlan = buildTranslationPlan(
      makePlugin({
        targets: [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
      }),
      { id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" },
      registry,
      "0.2.0",
    );
    const minimalReport = generateCompatibilityReport(minimalPlan);
    expect(validators.compatibility(minimalReport)).toBe(true);
    const minimalMd = renderCompatibilityMarkdown(minimalReport);
    expect(minimalMd).not.toContain("## Omitted Components");
    expect(minimalMd).not.toContain("## Security Warnings");
  });
});
