import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveNpmScope } from "../../emit/npm-package.ts";
import { normalizePlugin } from "../../model/normalize.ts";
import { OpenCodeCliAdapter } from "./index.ts";
import {
  assertDeterministicEmission,
  createTempDirTracker,
  createTempPluginFixture,
  getTestRegistry,
  getTestValidators,
} from "../../../tests/helpers/test-utils.ts";

const PLUGIN_SCHEMA_URL = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  vi.unstubAllEnvs();
  temp.cleanup();
});

describe("opencode.opencode.cli adapter", () => {
  it("emits reproducible, verified OpenCode plugin packages for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new OpenCodeCliAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("oc-dist1-");
    const outRoot2 = temp.makeTempDir("oc-dist2-");
    const expectedScope = resolveNpmScope();

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const { out1 } = await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);
      expect(fs.existsSync(path.join(out1, ".opencode/skills"))).toBe(true);
    }

    const dockhandDist = path.join(outRoot1, "dockhand-gitops/opencode.opencode.cli");
    const openCodeConfigPath = path.join(dockhandDist, "opencode.json");
    expect(fs.existsSync(openCodeConfigPath)).toBe(true);
    const openCodeConfig = JSON.parse(fs.readFileSync(openCodeConfigPath, "utf8")) as {
      skills?: string[];
      mcp?: { servers?: { dockhand?: { type?: string; url?: string } } };
    };
    expect(openCodeConfig.skills).toEqual(["./.opencode/skills"]);
    expect(openCodeConfig.mcp?.servers?.dockhand?.type).toBe("remote");
    expect(openCodeConfig.mcp?.servers?.dockhand?.url).toBe("{env:DOCKHAND_MCP_URL}");
    expect(fs.existsSync(path.join(dockhandDist, ".opencode/skills/dockhand-gitops/SKILL.md"))).toBe(true);

    const dockhandPkg = JSON.parse(fs.readFileSync(path.join(dockhandDist, "package.json"), "utf8")) as {
      name: string;
      main: string;
      files: string[];
    };
    expect(dockhandPkg.name).toBe(`${expectedScope}/dockhand-gitops-opencode`);
    expect(dockhandPkg.main).toBe("./index.js");
    expect(dockhandPkg.files).toContain("opencode.json");
    expect(dockhandPkg.files).toContain(".opencode/skills");
    expect(fs.existsSync(path.join(dockhandDist, "index.js"))).toBe(true);

    const dockhandPluginMod = (await import(path.join(dockhandDist, "index.js"))) as {
      default: {
        id: string;
        setup: (context: {
          skill: {
            transform: (
              cb: (draft: {
                get: (id: string) => unknown;
                add: (skill: {
                  id: string;
                  name: string;
                  description: string;
                  path: string;
                  content: string;
                }) => void;
              }) => void,
            ) => Promise<void>;
          };
        }) => Promise<void>;
      };
    };
    expect(dockhandPluginMod.default.id).toBe(`${expectedScope}/dockhand-gitops-opencode`);
    const registeredSkills: Array<{
      id: string;
      name: string;
      description: string;
      path: string;
      content: string;
    }> = [];
    await dockhandPluginMod.default.setup({
      skill: {
        transform: async (cb) => {
          cb({
            get: () => undefined,
            add: (skill) => registeredSkills.push(skill),
          });
        },
      },
    });
    expect(registeredSkills).toHaveLength(1);
    expect(registeredSkills[0]).toMatchObject({
      id: "dockhand-gitops",
      name: "dockhand-gitops",
      path: path.join(dockhandDist, ".opencode/skills/dockhand-gitops/SKILL.md"),
    });
    expect(registeredSkills[0]!.description.length).toBeGreaterThan(0);
    expect(registeredSkills[0]!.content).not.toMatch(/^---/);
    expect(registeredSkills[0]!.content).toContain("# Dockhand GitOps");

    // Existing skills already discovered from opencode.json must not be duplicated
    const skippedDuplicateAdds: unknown[] = [];
    await dockhandPluginMod.default.setup({
      skill: {
        transform: async (cb) => {
          cb({
            get: (id) => (id === "dockhand-gitops" ? { id } : undefined),
            add: (skill) => skippedDuplicateAdds.push(skill),
          });
        },
      },
    });
    expect(skippedDuplicateAdds).toEqual([]);

    const promptDist = path.join(outRoot1, "prompt-engineering/opencode.opencode.cli");
    const promptConfig = JSON.parse(fs.readFileSync(path.join(promptDist, "opencode.json"), "utf8")) as {
      skills?: string[];
    };
    expect(promptConfig.skills).toEqual(["./.opencode/skills"]);
    expect(fs.existsSync(path.join(promptDist, ".opencode/skills/prompt-creator/SKILL.md"))).toBe(true);
    expect(fs.existsSync(path.join(promptDist, ".opencode/skills/skill-creator/SKILL.md"))).toBe(true);
    expect(
      fs.existsSync(path.join(promptDist, ".opencode/skills/prompt-creator/references/pack/gemini/core.md")),
    ).toBe(true);
  });

  it("supports NPM_PACKAGE_SCOPE fallback to @angrythundrwafl and custom scope overrides", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "oc-scope-",
      name: "oc-scope-demo",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "oc-scope-demo",
        version: "1.0.0",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      metaJson: {
        targets: [{ id: "opencode.opencode.cli", packageFormat: "opencode-native" }],
        components: [
          {
            id: "oc-scope-demo:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "opencode.opencode.cli": "exact" },
          },
        ],
      },
    });
    const adapter = new OpenCodeCliAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);

    // Unset / whitespace falls back to @angrythundrwafl
    vi.stubEnv("NPM_PACKAGE_SCOPE", undefined);
    expect(resolveNpmScope()).toBe("@angrythundrwafl");
    vi.stubEnv("NPM_PACKAGE_SCOPE", "  \t ");
    expect(resolveNpmScope()).toBe("@angrythundrwafl");

    const outFallback = temp.makeTempDir("oc-scope-fallback-");
    await adapter.emit(plan, dir, outFallback);
    const fallbackVerify = await adapter.verify(outFallback);
    expect(fallbackVerify.errors).toEqual([]);
    expect(fallbackVerify.ok).toBe(true);
    const fallbackPkg = JSON.parse(fs.readFileSync(path.join(outFallback, "package.json"), "utf8")) as {
      name: string;
    };
    expect(fallbackPkg.name).toBe("@angrythundrwafl/oc-scope-demo-opencode");

    // Custom scope override updates both package.json name and index.js id
    vi.stubEnv("NPM_PACKAGE_SCOPE", "@custom-scope");
    expect(resolveNpmScope()).toBe("@custom-scope");
    const outCustom = temp.makeTempDir("oc-scope-custom-");
    await adapter.emit(plan, dir, outCustom);
    const customVerify = await adapter.verify(outCustom);
    expect(customVerify.errors).toEqual([]);
    expect(customVerify.ok).toBe(true);
    const customPkg = JSON.parse(fs.readFileSync(path.join(outCustom, "package.json"), "utf8")) as {
      name: string;
    };
    expect(customPkg.name).toBe("@custom-scope/oc-scope-demo-opencode");
    const customMod = (await import(path.join(outCustom, "index.js"))) as { default: { id: string } };
    expect(customMod.default.id).toBe("@custom-scope/oc-scope-demo-opencode");
  });

  it("emits canonical agents/commands, merges opencode.json override, and handles local stdio MCP", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "oc-canonical-override-",
      name: "oc-canon-demo",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "oc-canon-demo",
        version: "1.0.0",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      mcpSpecJson: {
        mcpServers: {
          local: {
            type: "stdio",
            command: "node",
            args: ["./server.js", "--token=${API_TOKEN}"],
            env: { LOG_LEVEL: "${LOG_LEVEL}" },
          },
        },
      },
      metaJson: {
        targets: [{ id: "opencode.opencode.cli", packageFormat: "opencode-native" }],
        components: [
          {
            id: "oc-canon-demo:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "opencode.opencode.cli": "exact" },
          },
          {
            id: "oc-canon-demo:agent:reviewer",
            source: "canonical/agents/reviewer.md",
            optional: false,
            translations: { "opencode.opencode.cli": "equivalent" },
          },
          {
            id: "oc-canon-demo:command:deploy",
            source: "canonical/commands/deploy.md",
            optional: false,
            translations: { "opencode.opencode.cli": "equivalent" },
          },
          {
            id: "oc-canon-demo:mcp-server:local",
            source: "mcp.spec.json",
            optional: false,
            translations: { "opencode.opencode.cli": "exact" },
          },
          {
            id: "oc-canon-demo:native-override:oc-config",
            source: "overrides/opencode.opencode.cli/opencode.json",
            optional: false,
            translations: { "opencode.opencode.cli": "exact" },
          },
        ],
      },
      extraFiles: {
        "canonical/agents/reviewer.md": "# Reviewer\n",
        "canonical/commands/deploy.md": "# Deploy\n",
        "overrides/opencode.opencode.cli/opencode.json": JSON.stringify({ model: "custom-model" }, null, 2),
      },
    });
    const outDir = temp.makeTempDir("oc-canonical-override-out-");

    const adapter = new OpenCodeCliAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry, {
      "oc-canon-demo:agent:reviewer": "build/adapters/opencode.opencode.cli/index.test.ts",
      "oc-canon-demo:command:deploy": "build/adapters/opencode.opencode.cli/index.test.ts",
    });
    await adapter.emit(plan, dir, outDir);

    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);

    expect(fs.readFileSync(path.join(outDir, ".opencode/agents/reviewer.md"), "utf8")).toBe("# Reviewer\n");
    expect(fs.readFileSync(path.join(outDir, ".opencode/commands/deploy.md"), "utf8")).toBe("# Deploy\n");

    const openCodeConfig = JSON.parse(fs.readFileSync(path.join(outDir, "opencode.json"), "utf8")) as {
      $schema: string;
      model: string;
      skills: string[];
      mcp: { servers: { local: { type: string; command: string[]; environment: Record<string, string> } } };
    };
    expect(openCodeConfig.$schema).toBe("https://opencode.ai/config.json");
    expect(openCodeConfig.model).toBe("custom-model");
    expect(openCodeConfig.skills).toEqual(["./.opencode/skills"]);
    expect(openCodeConfig.mcp.servers.local).toEqual({
      type: "local",
      command: ["node", "./server.js", "--token={env:API_TOKEN}"],
      environment: { LOG_LEVEL: "{env:LOG_LEVEL}" },
    });

    const pkg = JSON.parse(fs.readFileSync(path.join(outDir, "package.json"), "utf8")) as { files: string[] };
    expect(pkg.files).toEqual(expect.arrayContaining([".opencode/skills", ".opencode/agents", ".opencode/commands"]));
  });

  it("fails loudly when override-injected skill directories declare duplicate frontmatter skill ids", async () => {
    // Portable skills are validated upstream (SKILL_NAME_MISMATCH pins frontmatter
    // name to directory), so exercise the guard through an override-injected skill
    // directory that resolves to an already-registered frontmatter id.
    const dir = createTempPluginFixture(temp, {
      prefix: "oc-dup-skill-",
      name: "oc-dup-skill",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "oc-dup-skill",
        version: "1.0.0",
      },
      skills: [{ name: "alpha", frontmatterLines: ["name: alpha", "description: Alpha skill."] }],
      extraFiles: {
        "overrides/opencode.opencode.cli/.opencode/skills/beta/SKILL.md":
          "---\nname: alpha\ndescription: Beta copy of alpha.\n---\n# Beta\n",
      },
      metaJson: {
        targets: [{ id: "opencode.opencode.cli", packageFormat: "opencode-native" }],
        components: [
          {
            id: "oc-dup-skill:skill:alpha",
            source: "agent-plugin/skills/alpha/SKILL.md",
            optional: false,
            translations: { "opencode.opencode.cli": "exact" },
          },
          {
            id: "oc-dup-skill:native-override:dup-skill",
            source: "overrides/opencode.opencode.cli/.opencode/skills/beta/SKILL.md",
            optional: false,
            translations: { "opencode.opencode.cli": "exact" },
          },
        ],
      },
    });
    const adapter = new OpenCodeCliAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
    const outDir = temp.makeTempDir("oc-dup-skill-out-");

    await expect(adapter.emit(plan, dir, outDir)).rejects.toThrow(
      /Duplicate OpenCode skill id "alpha" declared by skill directories "alpha" and "beta"/,
    );
  });

  it("handles hasSkills === false without emitting skills config or registering skills in index.js", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "oc-no-skills-",
      name: "oc-no-skills",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "oc-no-skills",
        version: "1.0.0",
      },
      metaJson: {
        targets: [{ id: "opencode.opencode.cli", packageFormat: "opencode-native" }],
        components: [
          {
            id: "oc-no-skills:command:ping",
            source: "canonical/commands/ping.md",
            optional: false,
            translations: { "opencode.opencode.cli": "equivalent" },
          },
        ],
      },
      extraFiles: {
        "canonical/commands/ping.md": "# Ping\n",
      },
    });
    const outDir = temp.makeTempDir("oc-no-skills-out-");

    const adapter = new OpenCodeCliAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry, {
      "oc-no-skills:command:ping": "build/adapters/opencode.opencode.cli/index.test.ts",
    });
    await adapter.emit(plan, dir, outDir);

    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);

    const openCodeConfig = JSON.parse(fs.readFileSync(path.join(outDir, "opencode.json"), "utf8")) as {
      skills?: unknown;
    };
    expect(openCodeConfig.skills).toBeUndefined();

    const pkg = JSON.parse(fs.readFileSync(path.join(outDir, "package.json"), "utf8")) as { files: string[] };
    expect(pkg.files).not.toContain(".opencode/skills");
    expect(pkg.files).toContain(".opencode/commands");

    const mod = (await import(path.join(outDir, "index.js"))) as {
      default: {
        setup: (context: {
          skill: { transform: (cb: () => void) => Promise<void> };
        }) => Promise<void>;
      };
    };
    let transformCalled = false;
    await mod.default.setup({
      skill: {
        transform: async () => {
          transformCalled = true;
        },
      },
    });
    expect(transformCalled).toBe(false);
  });

  it("rejects post-normalize canonical symlink escapes and stdio servers with explicit cwd on emit()", async () => {
    const adapter = new OpenCodeCliAdapter("working-tree", validators);

    // 1. Post-normalize symlink escape in canonical/agents before emit()
    const dirEscape = createTempPluginFixture(temp, {
      prefix: "oc-symlink-escape-",
      name: "oc-escape",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "oc-escape",
        version: "1.0.0",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      metaJson: {
        targets: [{ id: "opencode.opencode.cli", packageFormat: "opencode-native" }],
        components: [
          {
            id: "oc-escape:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "opencode.opencode.cli": "exact" },
          },
        ],
      },
    });
    const escapePlugin = normalizePlugin(dirEscape, validators);
    const escapePlan = adapter.plan(escapePlugin, escapePlugin.targets[0]!, registry);

    const outsideAgentsDir = temp.makeTempDir("oc-outside-agents-");
    fs.writeFileSync(path.join(outsideAgentsDir, "evil.md"), "# Evil\n");
    fs.mkdirSync(path.join(dirEscape, "canonical"), { recursive: true });
    fs.symlinkSync(outsideAgentsDir, path.join(dirEscape, "canonical/agents"));

    const outEscape = temp.makeTempDir("oc-escape-out-");
    await expect(adapter.emit(escapePlan, dirEscape, outEscape)).rejects.toThrow(
      /Canonical source path escapes plugin root: canonical\/agents/,
    );

    // 2. stdio MCP server with explicit cwd fails closed on emit()
    const dirCwd = createTempPluginFixture(temp, {
      prefix: "oc-stdio-cwd-",
      name: "oc-stdio-cwd",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "oc-stdio-cwd",
        version: "1.0.0",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      mcpSpecJson: {
        mcpServers: {
          local: {
            type: "stdio",
            command: "node",
            args: ["./srv.js"],
            cwd: "${PLUGIN_ROOT}",
          },
        },
      },
      metaJson: {
        targets: [{ id: "opencode.opencode.cli", packageFormat: "opencode-native" }],
        components: [
          {
            id: "oc-stdio-cwd:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "opencode.opencode.cli": "exact" },
          },
          {
            id: "oc-stdio-cwd:mcp-server:local",
            source: "mcp.spec.json",
            optional: false,
            translations: { "opencode.opencode.cli": "exact" },
          },
        ],
      },
    });
    const cwdPlugin = normalizePlugin(dirCwd, validators);
    const cwdPlan = adapter.plan(cwdPlugin, cwdPlugin.targets[0]!, registry);
    const outCwd = temp.makeTempDir("oc-cwd-out-");
    await expect(adapter.emit(cwdPlan, dirCwd, outCwd)).rejects.toThrow(
      /OpenCode MCP server "local" does not support explicit stdio cwd/,
    );
  });

  it("reports verifyTargetFiles errors for opencode.json, package.json, and index.js", async () => {
    const adapter = new OpenCodeCliAdapter("working-tree", validators);

    // 1. All required files missing
    const missingDir = temp.makeTempDir("oc-missing-all-");
    const missingRes = await adapter.verify(missingDir, { requireReleaseMetadata: false });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.errors).toEqual(
      expect.arrayContaining([
        "Missing opencode.json",
        "Missing package.json for OpenCode npm plugin",
        "Missing index.js for OpenCode npm plugin",
      ]),
    );

    // 2. Malformed opencode.json and package.json
    const malformedDir = temp.makeTempDir("oc-malformed-");
    fs.writeFileSync(path.join(malformedDir, "opencode.json"), "{bad");
    fs.writeFileSync(path.join(malformedDir, "package.json"), "{bad");
    fs.writeFileSync(path.join(malformedDir, "index.js"), "export default {};\n");
    const malformedRes = await adapter.verify(malformedDir, { requireReleaseMetadata: false });
    expect(malformedRes.ok).toBe(false);
    expect(malformedRes.errors.some((e) => e.includes("Invalid opencode.json"))).toBe(true);
    expect(malformedRes.errors.some((e) => e.includes("Invalid package.json"))).toBe(true);

    // 3. Array JSON for opencode.json and package.json
    const arrayDir = temp.makeTempDir("oc-array-");
    fs.writeFileSync(path.join(arrayDir, "opencode.json"), "[]");
    fs.writeFileSync(path.join(arrayDir, "package.json"), "[]");
    fs.writeFileSync(path.join(arrayDir, "index.js"), "export default {};\n");
    const arrayRes = await adapter.verify(arrayDir, { requireReleaseMetadata: false });
    expect(arrayRes.ok).toBe(false);
    expect(arrayRes.errors).toEqual(
      expect.arrayContaining(["opencode.json must be a JSON object", "package.json must be a JSON object"]),
    );

    // 4. Invalid fields in opencode.json and package.json
    const badFieldsDir = temp.makeTempDir("oc-bad-fields-");
    fs.mkdirSync(path.join(badFieldsDir, ".opencode/skills"), { recursive: true });
    fs.writeFileSync(
      path.join(badFieldsDir, "opencode.json"),
      JSON.stringify({ $schema: "https://wrong.example.com", mcp: {} }),
    );
    fs.writeFileSync(path.join(badFieldsDir, "package.json"), JSON.stringify({ name: "", main: "./other.js" }));
    fs.writeFileSync(path.join(badFieldsDir, "index.js"), "export default {};\n");
    const badFieldsRes = await adapter.verify(badFieldsDir, { requireReleaseMetadata: false });
    expect(badFieldsRes.ok).toBe(false);
    expect(badFieldsRes.errors).toEqual(
      expect.arrayContaining([
        "opencode.json must declare $schema: https://opencode.ai/config.json",
        "opencode.json must declare skills paths when .opencode/skills exists",
        "opencode.json mcp must declare a servers object for OpenCode v2",
        "package.json missing required name",
        "package.json main must point to ./index.js",
      ]),
    );
  });
});
