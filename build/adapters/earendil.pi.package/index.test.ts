import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveNpmScope } from "../../emit/npm-package.ts";
import { loadEffectiveMcpConfig } from "../../mcp/config.ts";
import { normalizePlugin } from "../../model/normalize.ts";
import { PiPackageAdapter } from "./index.ts";
import {
  assertDeterministicEmission,
  createTempDirTracker,
  createTempPluginFixture,
  getTestRegistry,
  getTestValidators,
  REPO_ROOT,
} from "../../../tests/helpers/test-utils.ts";

const PLUGIN_SCHEMA_URL = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  vi.unstubAllEnvs();
  temp.cleanup();
});

describe("earendil.pi.package adapter", () => {
  it("emits reproducible, verified Pi packages for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new PiPackageAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("pi-dist1-");
    const outRoot2 = temp.makeTempDir("pi-dist2-");
    const expectedScope = resolveNpmScope();

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const { out1, plan } = await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);

      if (pluginName === "dockhand-gitops") {
        expect(plan.securityWarnings.some((w) => w.includes("DOCKHAND_MCP_URL"))).toBe(true);
      }

      const pkg = JSON.parse(fs.readFileSync(path.join(out1, "package.json"), "utf8")) as {
        name: string;
        keywords: string[];
        files: string[];
        pi: { skills: string[]; extensions?: string[] };
      };
      expect(pkg.name).toBe(`${expectedScope}/${pluginName}`);
      expect(pkg.keywords).toContain("pi-package");
      expect(pkg.pi.skills).toEqual(["./skills"]);

      if (pluginName === "prompt-engineering") {
        expect(pkg.files).toContain("skills");
        expect(fs.existsSync(path.join(out1, "skills/prompt-creator/references/pack/gemini/core.md"))).toBe(true);
      }

      if (pluginName === "dockhand-gitops") {
        expect(pkg.pi.extensions).toEqual(["./extensions"]);
        const extIndexPath = path.join(out1, "extensions/index.js");
        expect(fs.existsSync(extIndexPath)).toBe(true);

        const dockhandEffectiveMcp = loadEffectiveMcpConfig(path.join(REPO_ROOT, "plugins/dockhand-gitops"));
        const expectedTools = dockhandEffectiveMcp?.mcpServers.dockhand?.enabledTools ?? [];
        expect(expectedTools.length).toBeGreaterThan(0);

        const piServers = JSON.parse(
          fs.readFileSync(path.join(out1, "extensions/mcp-servers.json"), "utf8"),
        ) as { mcpServers: { dockhand: { enabledTools: string[]; timeoutSeconds: number } } };
        expect(piServers.mcpServers.dockhand.enabledTools).toEqual(expectedTools);
        expect(piServers.mcpServers.dockhand.timeoutSeconds).toBe(60);

        // Smoke-test dynamic import and execution of emitted extensions/index.js with stub ExtensionAPI
        const extMod = (await import(extIndexPath)) as {
          default: (pi: { registerMcpServer: (name: string, config: Record<string, unknown>) => void }) => void;
        };

        // Fail-closed when required env vars are absent
        vi.stubEnv("DOCKHAND_MCP_URL", "");
        vi.stubEnv("DOCKHAND_MCP_AUTH_TOKEN", "");
        const skippedRegistrations: Array<{ name: string; config: Record<string, unknown> }> = [];
        extMod.default({
          registerMcpServer: (name, config) => skippedRegistrations.push({ name, config }),
        });
        expect(skippedRegistrations).toEqual([]);

        // Registers dockhand server when env vars are provided
        vi.stubEnv("DOCKHAND_MCP_URL", "https://dockhand.example.com/mcp");
        vi.stubEnv("DOCKHAND_MCP_AUTH_TOKEN", "test-token-123");
        const registrations: Array<{ name: string; config: Record<string, unknown> }> = [];
        extMod.default({
          registerMcpServer: (name, config) => registrations.push({ name, config }),
        });
        expect(registrations).toEqual([
          {
            name: "dockhand",
            config: expect.objectContaining({
              url: "https://dockhand.example.com/mcp",
              headers: { Authorization: "Bearer test-token-123" },
              enabledTools: expectedTools,
              timeoutSeconds: 60,
            }),
          },
        ]);
      }
    }
  });

  it("supports NPM_PACKAGE_SCOPE fallback to @angrythundrwafl and custom scope overrides", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "pi-scope-",
      name: "scope-demo",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "scope-demo",
        version: "1.0.0",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      metaJson: {
        targets: [{ id: "earendil.pi.package", packageFormat: "pi-package" }],
        components: [
          {
            id: "scope-demo:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "earendil.pi.package": "exact" },
          },
        ],
      },
    });
    const adapter = new PiPackageAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);

    // Unset / whitespace falls back to @angrythundrwafl
    vi.stubEnv("NPM_PACKAGE_SCOPE", undefined);
    expect(resolveNpmScope()).toBe("@angrythundrwafl");
    vi.stubEnv("NPM_PACKAGE_SCOPE", "   ");
    expect(resolveNpmScope()).toBe("@angrythundrwafl");

    const outFallback = temp.makeTempDir("pi-scope-fallback-");
    await adapter.emit(plan, dir, outFallback);
    const fallbackVerify = await adapter.verify(outFallback);
    expect(fallbackVerify.errors).toEqual([]);
    expect(fallbackVerify.ok).toBe(true);
    const fallbackPkg = JSON.parse(fs.readFileSync(path.join(outFallback, "package.json"), "utf8")) as {
      name: string;
    };
    expect(fallbackPkg.name).toBe("@angrythundrwafl/scope-demo");

    // Custom scope override
    vi.stubEnv("NPM_PACKAGE_SCOPE", "@custom-scope");
    expect(resolveNpmScope()).toBe("@custom-scope");
    const outCustom = temp.makeTempDir("pi-scope-custom-");
    await adapter.emit(plan, dir, outCustom);
    const customVerify = await adapter.verify(outCustom);
    expect(customVerify.errors).toEqual([]);
    expect(customVerify.ok).toBe(true);
    const customPkg = JSON.parse(fs.readFileSync(path.join(outCustom, "package.json"), "utf8")) as {
      name: string;
    };
    expect(customPkg.name).toBe("@custom-scope/scope-demo");
  });

  it("supports extension overrides without mcp.spec.json and includes sharedDir references in files", async () => {
    const customExt = "export default function customExtension() {}\n";
    const dir = createTempPluginFixture(temp, {
      prefix: "pi-ext-shared-",
      name: "pi-ext-demo",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "pi-ext-demo",
        version: "1.0.0",
      },
      skills: [
        {
          name: "alpha",
          frontmatterLines: ["name: alpha", "description: Alpha skill."],
          body: "\nSee [Guide](references/pack/guide.md).\n",
        },
      ],
      metaJson: {
        targets: [{ id: "earendil.pi.package", packageFormat: "pi-package" }],
        components: [
          {
            id: "pi-ext-demo:skill:alpha",
            source: "agent-plugin/skills/alpha/SKILL.md",
            optional: false,
            translations: { "earendil.pi.package": "exact" },
          },
          {
            id: "pi-ext-demo:native-override:pi-ext",
            source: "overrides/earendil.pi.package/extensions/index.js",
            optional: false,
            translations: { "earendil.pi.package": "exact" },
          },
        ],
        sharedReferences: [
          {
            source: "references",
            targets: ["skills/alpha/references/pack"],
            sharedDir: "references/pack",
          },
        ],
      },
      extraFiles: {
        "references/guide.md": "# Shared Guide\n",
        "overrides/earendil.pi.package/extensions/index.js": customExt,
      },
    });
    const outDir = temp.makeTempDir("pi-ext-shared-out-");

    const adapter = new PiPackageAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
    await adapter.emit(plan, dir, outDir);

    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);

    expect(fs.readFileSync(path.join(outDir, "extensions/index.js"), "utf8")).toBe(customExt);
    expect(fs.existsSync(path.join(outDir, "extensions/mcp-runtime.js"))).toBe(true);
    expect(fs.readFileSync(path.join(outDir, "references/pack/guide.md"), "utf8")).toBe("# Shared Guide\n");

    const pkg = JSON.parse(fs.readFileSync(path.join(outDir, "package.json"), "utf8")) as {
      files: string[];
      pi: { skills: string[]; extensions: string[] };
    };
    expect(pkg.files).toEqual(expect.arrayContaining(["skills", "references", "extensions"]));
    expect(pkg.pi.skills).toEqual(["./skills"]);
    expect(pkg.pi.extensions).toEqual(["./extensions"]);
  });

  it("reports verifyTargetFiles errors for missing, malformed, and invalid package.json", async () => {
    const adapter = new PiPackageAdapter("working-tree", validators);

    const missingDir = temp.makeTempDir("pi-missing-pkg-");
    const missingRes = await adapter.verify(missingDir, { requireReleaseMetadata: false });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.errors).toContain("Missing package.json");

    const malformedDir = temp.makeTempDir("pi-malformed-pkg-");
    fs.writeFileSync(path.join(malformedDir, "package.json"), "{bad");
    const malformedRes = await adapter.verify(malformedDir, { requireReleaseMetadata: false });
    expect(malformedRes.ok).toBe(false);
    expect(malformedRes.errors.some((e) => e.includes("Invalid package.json"))).toBe(true);

    const arrayDir = temp.makeTempDir("pi-array-pkg-");
    fs.writeFileSync(path.join(arrayDir, "package.json"), "[]");
    const arrayRes = await adapter.verify(arrayDir, { requireReleaseMetadata: false });
    expect(arrayRes.ok).toBe(false);
    expect(arrayRes.errors).toContain("package.json must be a JSON object");

    const invalidFieldsDir = temp.makeTempDir("pi-invalid-fields-pkg-");
    fs.mkdirSync(path.join(invalidFieldsDir, "skills"), { recursive: true });
    fs.writeFileSync(
      path.join(invalidFieldsDir, "package.json"),
      JSON.stringify({
        name: "",
        keywords: ["other"],
        pi: { skills: [], extensions: "not-an-array" },
      }),
    );
    const invalidFieldsRes = await adapter.verify(invalidFieldsDir, { requireReleaseMetadata: false });
    expect(invalidFieldsRes.ok).toBe(false);
    expect(invalidFieldsRes.errors).toEqual(
      expect.arrayContaining([
        "package.json missing required name",
        'package.json keywords must include "pi-package"',
        "package.json pi.skills must declare at least one skill directory",
        "package.json pi.extensions must be an array",
      ]),
    );

    const missingTargetsDir = temp.makeTempDir("pi-missing-targets-pkg-");
    fs.writeFileSync(
      path.join(missingTargetsDir, "package.json"),
      JSON.stringify({
        name: "@scope/demo",
        keywords: ["pi-package"],
        pi: { skills: ["./missing-skills"], extensions: ["./missing-ext"] },
      }),
    );
    const missingTargetsRes = await adapter.verify(missingTargetsDir, { requireReleaseMetadata: false });
    expect(missingTargetsRes.ok).toBe(false);
    expect(missingTargetsRes.errors).toEqual(
      expect.arrayContaining([
        "package.json pi.skills path does not exist: ./missing-skills",
        "package.json pi.extensions path does not exist: ./missing-ext",
      ]),
    );
  });
});
