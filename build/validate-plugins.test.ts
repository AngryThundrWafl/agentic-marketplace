import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { validatePluginDir } from "./validate-plugins.ts";
import { createTempDirTracker, getTestValidators, REPO_ROOT } from "../tests/helpers/test-utils.ts";

const FIXTURES = path.join(REPO_ROOT, "tests/fixtures/validation");
const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

function createTempPlugin(
  name: string,
  opts: {
    mcpJson?: Record<string, unknown>;
    skills?: Record<string, string>;
    extraFile?: { relPath: string; content: string };
  },
): string {
  const dir = temp.makeTempDir(`phase2-${name}-`);

  fs.mkdirSync(path.join(dir, "agent-plugin/skills"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "agent-plugin/plugin.json"),
    JSON.stringify({
      $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
      name,
      version: "1.0.0",
    }),
  );
  fs.writeFileSync(
    path.join(dir, "meta.json"),
    JSON.stringify({
      targets: [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
      components: [
        {
          id: `${name}:skill:default`,
          source: "agent-plugin/skills/default/SKILL.md",
          optional: false,
          translations: { "github.copilot.cli": "exact" },
        },
      ],
    }),
  );

  const skills = opts.skills ?? {
    default: "---\nname: default\ndescription: Default valid skill.\n---\n\n# Default\n",
  };
  for (const [skillName, content] of Object.entries(skills)) {
    const skillDir = path.join(dir, "agent-plugin/skills", skillName);
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(path.join(skillDir, "SKILL.md"), content);
  }

  if (opts.mcpJson) {
    fs.writeFileSync(path.join(dir, "agent-plugin/mcp.json"), JSON.stringify(opts.mcpJson));
  }

  if (opts.extraFile) {
    const target = path.join(dir, opts.extraFile.relPath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, opts.extraFile.content);
  }

  return dir;
}

describe("schemas, containment, secrets scan, and component isolation", () => {
  it("accepts a valid minimal plugin fixture", () => {
    const res = validatePluginDir(path.join(FIXTURES, "valid-minimal"), validators);
    expect(res.ok).toBe(true);
    expect(res.issues).toEqual([]);
  });

  it("fails closed on an empty plugin fixture", () => {
    const res = validatePluginDir(path.join(FIXTURES, "invalid-empty"), validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "PORTABLE_ROOT_MISSING")).toBe(true);
    expect(res.issues.some((i) => i.code === "META_MANIFEST_MISSING")).toBe(true);
  });

  it("rejects unknown top-level keys in plugin.json", () => {
    const res = validatePluginDir(path.join(FIXTURES, "invalid-plugin-unknown-key"), validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "PLUGIN_SCHEMA_INVALID")).toBe(true);
  });

  it("rejects PLUGIN_ROOT and PLUGIN_DATA inside mcp.json env", () => {
    const res = validatePluginDir(path.join(FIXTURES, "invalid-mcp-reserved-env"), validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "MCP_SCHEMA_INVALID")).toBe(true);
  });

  it("rejects un-namespaced top-level directories inside agent-plugin/", () => {
    const res = validatePluginDir(path.join(FIXTURES, "invalid-disallowed-entry"), validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "PORTABLE_ROOT_DISALLOWED_ENTRY")).toBe(true);
  });

  it("rejects path traversal in meta.json and mcp.json", () => {
    const res = validatePluginDir(path.join(FIXTURES, "invalid-path-escape"), validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "META_SOURCE_PATH_ESCAPE")).toBe(true);
  });

  it("rejects symlink escaping the package root via realpathSync", () => {
    const outsideDir = temp.makeTempDir("phase0-outside-");
    const outsideFile = path.join(outsideDir, "secret.txt");
    fs.writeFileSync(outsideFile, "secret");

    const pluginDir = temp.makeTempDir("phase0-plugin-");

    fs.cpSync(path.join(FIXTURES, "valid-minimal"), pluginDir, { recursive: true });
    fs.symlinkSync(outsideFile, path.join(pluginDir, "agent-plugin/skills/escape-link"));

    const res = validatePluginDir(pluginDir, validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "CONTAINMENT_ESCAPE")).toBe(true);
  });

  it("validates compatibility.json and capability evidence schemas", () => {
    expect(
      validators.compatibility({
        plugin: { name: "example", version: "1.0.0" },
        target: "github.copilot.cli",
        packageFormat: "agent-plugins-1.0",
        adapterVersion: "0.1.0",
        capabilityRegistryVersion: "0000000",
        provenance: { sourceCommit: "0000000", buildId: "test" },
        emitted: [{ id: "example:skill:hello", status: "exact", adapterVersion: "0.1.0" }],
        omitted: [],
        rewrittenFeatures: [],
        dependencies: [],
        nativeExtensions: [],
        unsupportedFunctionality: [],
        securityWarnings: [],
      }),
    ).toBe(true);

    expect(
      validators.capability({
        targetId: "github.copilot.cli",
        featureId: "agent-plugins-1.0",
        status: "unknown",
        mechanism: "unverified",
        documentationUrl: "https://docs.github.com/en/copilot/reference/plugin-and-marketplace-reference",
        lastVerifiedDate: "2026-11-25",
        testedRuntimeVersion: "0.0.0-unverified",
      }),
    ).toBe(true);
  });

  it("fails closed when a secret is detected in plugin files", () => {
    const fakeToken = ["ghp", "ABCDEFGHIJKLMNOPQRSTUVWXYZ123456"].join("_");
    const dir = createTempPlugin("secret-leak", {
      extraFile: {
        relPath: "agent-plugin/skills/default/notes.md",
        content: `Do not commit ${fakeToken}\n`,
      },
    });
    const res = validatePluginDir(dir, validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "SECRET_DETECTED")).toBe(true);
  });

  it("isolates component failures so a bad skill or MCP server does not invalidate valid skills", () => {
    const dir = createTempPlugin("isolation-test", {
      skills: {
        "good-skill": "---\nname: good-skill\ndescription: Valid skill.\n---\n\n# Good\n",
        "bad-skill": "# Missing frontmatter\n",
      },
      mcpJson: {
        $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
        mcpServers: {
          "good-mcp": { type: "streamable-http", url: "https://mcp.example.com/mcp" },
          "bad-mcp": { type: "streamable-http", url: "http://mcp.example.com/mcp" },
        },
      },
    });

    const res = validatePluginDir(dir, validators);
    expect(res.ok).toBe(false);
    expect(res.fatalIssues).toEqual([]);

    const goodSkill = res.components?.find((c) => c.componentId === "isolation-test:skill:good-skill");
    const badSkill = res.components?.find((c) => c.componentId === "isolation-test:skill:bad-skill");
    const goodMcp = res.components?.find((c) => c.componentId === "isolation-test:mcp-server:good-mcp");
    const badMcp = res.components?.find((c) => c.componentId === "isolation-test:mcp-server:bad-mcp");

    expect(goodSkill?.ok).toBe(true);
    expect(badSkill?.ok).toBe(false);
    expect(goodMcp?.ok).toBe(true);
    expect(badMcp?.ok).toBe(false);
  });
});
