import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isSuspiciousPathString, validatePluginDir } from "./validate-plugins.ts";
import {
  createTempDirTracker,
  createTempPluginFixture,
  getTestValidators,
  REPO_ROOT,
  type TempPluginFixtureOptions,
} from "../tests/helpers/test-utils.ts";

const FIXTURES = path.join(REPO_ROOT, "tests/fixtures/validation");
const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

const PLUGIN_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const MCP_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";

function createValidBasePlugin(
  name: string,
  overrides: Omit<TempPluginFixtureOptions, "name"> = {},
): string {
  const skills = overrides.skills ?? [{ name: "default", description: "Default valid skill." }];
  const components = overrides.components ?? [
    {
      id: `${name}:skill:default`,
      source: "agent-plugin/skills/default/SKILL.md",
      optional: false,
      translations: { "github.copilot.cli": "exact" },
    },
  ];
  const metaJson =
    overrides.metaJson !== undefined
      ? overrides.metaJson
      : {
          targets: overrides.targets ?? [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
          components,
          ...(overrides.sharedReferences ? { sharedReferences: overrides.sharedReferences } : {}),
        };
  return createTempPluginFixture(temp, {
    prefix: `phase2-${name}-`,
    name,
    ...overrides,
    pluginJson:
      overrides.pluginJson === undefined
        ? { $schema: PLUGIN_SCHEMA, name, version: "1.0.0" }
        : overrides.pluginJson,
    skills,
    metaJson,
  });
}

describe("schemas, containment, secrets scan, and component isolation", () => {
  it("accepts a valid minimal plugin fixture", () => {
    const res = validatePluginDir(path.join(FIXTURES, "valid-minimal"), validators);
    expect(res.ok).toBe(true);
    expect(res.issues).toEqual([]);
  });

  it("fails closed on an empty plugin fixture and missing plugin directory", () => {
    const emptyRes = validatePluginDir(path.join(FIXTURES, "invalid-empty"), validators);
    expect(emptyRes.ok).toBe(false);
    expect(emptyRes.issues.some((i) => i.code === "PORTABLE_ROOT_MISSING")).toBe(true);
    expect(emptyRes.issues.some((i) => i.code === "META_MANIFEST_MISSING")).toBe(true);

    const missingRes = validatePluginDir(path.join(FIXTURES, "does-not-exist-plugin"), validators);
    expect(missingRes.ok).toBe(false);
    expect(missingRes.fatalIssues?.some((i) => i.code === "PLUGIN_DIR_MISSING")).toBe(true);
  });

  it("rejects unknown top-level keys in plugin.json, missing manifest, parse errors, and non-SemVer versions", () => {
    const unknownKeyRes = validatePluginDir(path.join(FIXTURES, "invalid-plugin-unknown-key"), validators);
    expect(unknownKeyRes.ok).toBe(false);
    expect(unknownKeyRes.issues.some((i) => i.code === "PLUGIN_SCHEMA_INVALID")).toBe(true);

    const missingManifestDir = createValidBasePlugin("missing-manifest", { pluginJson: null });
    const missingManifestRes = validatePluginDir(missingManifestDir, validators);
    expect(missingManifestRes.ok).toBe(false);
    expect(missingManifestRes.fatalIssues?.some((i) => i.code === "PLUGIN_MANIFEST_MISSING")).toBe(true);

    const badJsonDir = createValidBasePlugin("bad-plugin-json", {
      pluginJson: null,
      extraFiles: { "agent-plugin/plugin.json": "{ bad json" },
    });
    const badJsonRes = validatePluginDir(badJsonDir, validators);
    expect(badJsonRes.ok).toBe(false);
    expect(badJsonRes.fatalIssues?.some((i) => i.code === "PLUGIN_JSON_PARSE_ERROR")).toBe(true);

    const badSemverDir = createValidBasePlugin("bad-semver", {
      pluginJson: { $schema: PLUGIN_SCHEMA, name: "bad-semver", version: "v1.0" },
    });
    const badSemverRes = validatePluginDir(badSemverDir, validators);
    expect(badSemverRes.ok).toBe(false);
    expect(badSemverRes.fatalIssues?.some((i) => i.code === "PLUGIN_VERSION_NOT_SEMVER")).toBe(true);
  });

  it("rejects PLUGIN_ROOT and PLUGIN_DATA inside mcp.json env", () => {
    const res = validatePluginDir(path.join(FIXTURES, "invalid-mcp-reserved-env"), validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "MCP_SCHEMA_INVALID")).toBe(true);
  });

  it("rejects un-namespaced top-level directories inside agent-plugin/ while allowing reverse-domain directories", () => {
    const disallowedRes = validatePluginDir(path.join(FIXTURES, "invalid-disallowed-entry"), validators);
    expect(disallowedRes.ok).toBe(false);
    expect(disallowedRes.issues.some((i) => i.code === "PORTABLE_ROOT_DISALLOWED_ENTRY")).toBe(true);

    const reverseDomainDir = createValidBasePlugin("reverse-domain-ok", {
      extraFiles: {
        "agent-plugin/com.example.tool/config.json": '{"enabled":true}\n',
      },
    });
    const reverseRes = validatePluginDir(reverseDomainDir, validators);
    expect(reverseRes.ok).toBe(true);
    expect(reverseRes.issues).toEqual([]);
  });

  it("rejects path traversal in meta.json and mcp.json", () => {
    const res = validatePluginDir(path.join(FIXTURES, "invalid-path-escape"), validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "META_SOURCE_PATH_ESCAPE")).toBe(true);
    expect(res.issues.some((i) => i.code === "MCP_PATH_ESCAPE")).toBe(true);
  });

  it("rejects symlinks escaping package root and broken symlinks with CONTAINMENT_UNRESOLVABLE", () => {
    const outsideDir = temp.makeTempDir("phase0-outside-");
    const outsideFile = path.join(outsideDir, "secret.txt");
    fs.writeFileSync(outsideFile, "secret");

    const escapeDir = temp.makeTempDir("phase0-plugin-");
    fs.cpSync(path.join(FIXTURES, "valid-minimal"), escapeDir, { recursive: true });
    fs.symlinkSync(outsideFile, path.join(escapeDir, "agent-plugin/skills/escape-link"));

    const escapeRes = validatePluginDir(escapeDir, validators);
    expect(escapeRes.ok).toBe(false);
    expect(escapeRes.issues.some((i) => i.code === "CONTAINMENT_ESCAPE")).toBe(true);

    const brokenDir = createValidBasePlugin("broken-symlink");
    fs.symlinkSync(
      path.join(brokenDir, "does-not-exist"),
      path.join(brokenDir, "agent-plugin/skills/broken-link"),
    );
    const brokenRes = validatePluginDir(brokenDir, validators);
    expect(brokenRes.ok).toBe(false);
    expect(brokenRes.fatalIssues?.some((i) => i.code === "CONTAINMENT_UNRESOLVABLE")).toBe(true);
  });

  it("enforces skill budgets (missing SKILL.md, name/description/compatibility rules, and exact 499 vs 500 body lines)", () => {
    const longName = "a".repeat(65);
    const dir = createValidBasePlugin("skill-budgets", {
      skills: [
        { name: "missing-md", omitSkillMd: true },
        { name: "bad-name", frontmatterLines: ["name: Bad--Name", "description: Valid desc."] },
        { name: "mismatch-dir", frontmatterLines: ["name: other-name", "description: Valid desc."] },
        { name: "long-name", frontmatterLines: [`name: ${longName}`, "description: Valid desc."] },
        { name: "empty-desc", frontmatterLines: ["name: empty-desc", "description: \"   \""] },
        { name: "long-desc", frontmatterLines: ["name: long-desc", `description: ${"x".repeat(1025)}`] },
        {
          name: "long-compat",
          frontmatterLines: ["name: long-compat", "description: Ok.", `compatibility: ${"c".repeat(501)}`],
        },
        {
          name: "exact-499",
          description: "Exactly 499 body lines.",
          compatibility: "c".repeat(500),
          body: Array.from({ length: 499 }, (_, i) => `line ${i + 1}`).join("\n"),
        },
        {
          name: "exact-500",
          description: "Exactly 500 body lines.",
          body: Array.from({ length: 500 }, (_, i) => `line ${i + 1}`).join("\n"),
        },
      ],
    });

    const res = validatePluginDir(dir, validators);
    const byId = new Map((res.components ?? []).map((c) => [c.componentId, c]));

    expect(byId.get("skill-budgets:skill:missing-md")?.issues.some((i) => i.code === "SKILL_MD_MISSING")).toBe(true);
    expect(byId.get("skill-budgets:skill:bad-name")?.issues.some((i) => i.code === "SKILL_NAME_INVALID")).toBe(true);
    expect(byId.get("skill-budgets:skill:long-name")?.issues.some((i) => i.code === "SKILL_NAME_INVALID")).toBe(true);
    expect(byId.get("skill-budgets:skill:mismatch-dir")?.issues.some((i) => i.code === "SKILL_NAME_MISMATCH")).toBe(true);
    expect(byId.get("skill-budgets:skill:empty-desc")?.issues.some((i) => i.code === "SKILL_DESCRIPTION_INVALID")).toBe(true);
    expect(byId.get("skill-budgets:skill:long-desc")?.issues.some((i) => i.code === "SKILL_DESCRIPTION_INVALID")).toBe(true);
    expect(byId.get("skill-budgets:skill:long-compat")?.issues.some((i) => i.code === "SKILL_COMPATIBILITY_TOO_LONG")).toBe(true);
    expect(byId.get("skill-budgets:skill:exact-499")?.ok).toBe(true);
    expect(byId.get("skill-budgets:skill:exact-500")?.issues.some((i) => i.code === "SKILL_BODY_TOO_LONG")).toBe(true);
  });

  it("validates meta.json parse, schema, and sharedReferences constraints", () => {
    const parseErrDir = createValidBasePlugin("meta-parse-err", { metaJson: "{ bad json" });
    const parseErrRes = validatePluginDir(parseErrDir, validators);
    expect(parseErrRes.fatalIssues?.some((i) => i.code === "META_JSON_PARSE_ERROR")).toBe(true);

    const schemaErrDir = createValidBasePlugin("meta-schema-err", {
      metaJson: { targets: [], components: [] },
    });
    const schemaErrRes = validatePluginDir(schemaErrDir, validators);
    expect(schemaErrRes.fatalIssues?.some((i) => i.code === "META_SCHEMA_INVALID")).toBe(true);

    const outsideDir = temp.makeTempDir("meta-ref-outside-");
    const refEscapeDir = createValidBasePlugin("meta-ref-escape", {
      sharedReferences: [
        { source: "../outside", targets: ["skills/default/references/pack"] },
        { source: "references/missing", targets: ["skills/default/references/pack"] },
        { source: "linked-ref", targets: ["skills/default/references/pack"] },
        {
          source: "references",
          targets: ["skills/default/references/../../escape"],
          sharedDir: "../bad-shared",
        },
        { source: "references", targets: ["skills/default/references/dup"] },
      ],
      extraFiles: {
        "references/guide.md": "# Guide\n",
        "agent-plugin/skills/default/references/dup/guide.md": "# Dup\n",
      },
    });
    fs.symlinkSync(outsideDir, path.join(refEscapeDir, "linked-ref"));

    const refRes = validatePluginDir(refEscapeDir, validators);
    const fatalCodes = new Set((refRes.fatalIssues ?? []).map((i) => i.code));
    expect(fatalCodes.has("META_SHARED_REF_PATH_ESCAPE")).toBe(true);
    expect(fatalCodes.has("META_SHARED_REF_MISSING")).toBe(true);
    expect(refRes.issues.some((i) => i.code === "META_SHARED_REF_TARGET_ESCAPE")).toBe(true);
    expect(fatalCodes.has("META_SHARED_REF_DUPLICATE")).toBe(true);
  });

  it("validates mcp.spec.json using pluginJson.name rather than directory basename", () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "dir-basename-differs-",
      name: "actual-plugin-name",
      pluginJson: { $schema: PLUGIN_SCHEMA, name: "actual-plugin-name", version: "1.0.0" },
      skills: [{ name: "default", description: "Default valid skill." }],
      metaJson: {
        targets: [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
        components: [
          {
            id: "actual-plugin-name:skill:default",
            source: "agent-plugin/skills/default/SKILL.md",
            optional: false,
            translations: { "github.copilot.cli": "exact" },
          },
        ],
      },
      mcpSpecJson: {
        mcpServers: {
          validSpec: { type: "streamable-http", url: "${SERVICE_URL}" },
          badSpec: { type: "streamable-http", url: "http://remote.example.com/${PATH}" },
        },
      },
    });

    const res = validatePluginDir(dir, validators);
    expect(res.ok).toBe(false);
    expect(res.components?.find((c) => c.componentId === "actual-plugin-name:mcp-server:validSpec")?.ok).toBe(true);
    const badSpec = res.components?.find((c) => c.componentId === "actual-plugin-name:mcp-server:badSpec");
    expect(badSpec?.ok).toBe(false);
    expect(badSpec?.issues.some((i) => i.code === "MCP_INSECURE_HTTP")).toBe(true);

    const invalidSpecDir = createValidBasePlugin("spec-file-error", {
      mcpSpecJson: "{ bad spec json",
    });
    const invalidSpecRes = validatePluginDir(invalidSpecDir, validators);
    expect(invalidSpecRes.ok).toBe(false);
    expect(
      invalidSpecRes.components?.some(
        (c) =>
          c.componentId === "spec-file-error:mcp-server:*" &&
          c.issues.some((i) => i.code === "MCP_JSON_PARSE_ERROR"),
      ),
    ).toBe(true);
  });

  it("detects suspicious path strings including URL-encoded traversal, Windows paths, and malformed URIs", () => {
    expect(isSuspiciousPathString("%2e%2e/secret")).toBe(true);
    expect(isSuspiciousPathString("skills/%2e%2e%2fescape")).toBe(true);
    expect(isSuspiciousPathString("C:\\Users\\evil")).toBe(true);
    expect(isSuspiciousPathString("D:/work")).toBe(true);
    expect(isSuspiciousPathString("\\\\server\\share")).toBe(true);
    expect(isSuspiciousPathString("%E0%A4%A")).toBe(false);
    expect(isSuspiciousPathString("%E0%A4%A/../evil")).toBe(true);
    expect(isSuspiciousPathString("skills/default/SKILL.md")).toBe(false);
  });

  it("detects all 6 secret rules while honoring Bearer placeholder allowlist, SKIP_DIRS, and BINARY_EXTENSIONS", () => {
    const fakeSecrets = [
      ["-----BEGIN ", "RSA ", "PRIVATE KEY-----"].join(""),
      ["ghp", "ABCDEFGHIJKLMNOPQRSTUVWXYZ123456"].join("_"),
      ["AKIA", "0123456789ABCDEF"].join(""),
      ["sk", "ant", "ABCDEFGHIJKLMNOPQRSTUVWXYZ01"].join("-"),
      ["xoxb", "1234567890", "abcdefghij"].join("-"),
      ["Bearer ", "tok_", "ABCDEFGHIJKLMNOPQRSTUVWXYZ123456"].join(""),
    ];

    for (const [idx, secret] of fakeSecrets.entries()) {
      const dir = createValidBasePlugin(`secret-rule-${idx}`, {
        extraFiles: {
          "agent-plugin/skills/default/notes.md": `Leak ${secret}\n`,
        },
      });
      const res = validatePluginDir(dir, validators);
      expect(res.ok).toBe(false);
      expect(res.issues.some((i) => i.code === "SECRET_DETECTED")).toBe(true);
    }

    const benignBearerAndExcluded = createValidBasePlugin("secret-allowlist", {
      extraFiles: {
        "agent-plugin/skills/default/auth.md": [
          "Authorization: Bearer ${API_TOKEN_123456789012345}",
          "Authorization: Bearer <your-token-here-1234567890>",
          "Authorization: Bearer EXAMPLE_TOKEN_1234567890123",
          "Authorization: Bearer PLACEHOLDER_TOKEN_12345678",
          "Authorization: Bearer REDACTED_TOKEN_12345678901",
        ].join("\n"),
        "agent-plugin/skills/default/icon.png": `binary ${fakeSecrets[1]}`,
        "node_modules/pkg/index.js": `const tok = "${fakeSecrets[1]}";\n`,
        ".git/config": `# ${fakeSecrets[1]}\n`,
        "dist/out.js": `const tok = "${fakeSecrets[1]}";\n`,
      },
    });
    const allowRes = validatePluginDir(benignBearerAndExcluded, validators);
    expect(allowRes.ok).toBe(true);
    expect(allowRes.issues).toEqual([]);
  });

  it("isolates component failures so a bad skill or MCP server does not invalidate valid skills", () => {
    const dir = createValidBasePlugin("isolation-test", {
      skills: [
        { name: "good-skill", description: "Valid skill." },
        { name: "bad-skill", frontmatterLines: [], body: "# Missing frontmatter\n" },
      ],
      mcpJson: {
        $schema: MCP_SCHEMA,
        mcpServers: {
          "good-mcp": { type: "streamable-http", url: "https://mcp.example.com/mcp" },
          "bad-mcp": { type: "streamable-http", url: "http://mcp.example.com/mcp" },
        },
      },
      components: [
        {
          id: "isolation-test:skill:good-skill",
          source: "agent-plugin/skills/good-skill/SKILL.md",
          optional: false,
          translations: { "github.copilot.cli": "exact" },
        },
        {
          id: "isolation-test:skill:bad-skill",
          source: "agent-plugin/skills/bad-skill/SKILL.md",
          optional: false,
          translations: { "github.copilot.cli": "exact" },
        },
      ],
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
