import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClaudeCodeCliAdapter } from "../adapters/anthropic.claude-code.cli/index.ts";
import { PiPackageAdapter } from "../adapters/earendil.pi.package/index.ts";
import { AntigravityAppAdapter } from "../adapters/google.antigravity.app/index.ts";
import { OpenCodeCliAdapter } from "../adapters/opencode.opencode.cli/index.ts";
import { normalizePlugin } from "../model/normalize.ts";
import type { TranslationPlan } from "../translate/plan.ts";
import {
  createTempDirTracker,
  createTempPluginFixture,
  getTestRegistry,
  getTestValidators,
} from "../../tests/helpers/test-utils.ts";
import {
  extractEnvPlaceholders,
  findDuplicateHeaderPair,
  findReservedEnvKeys,
  loadEffectiveMcpConfig,
  loadPortableMcpConfig,
  translateEnvPlaceholders,
  validateMcpEndpointUrl,
  type McpConfigDocument,
} from "./config.ts";
import {
  filterTools,
  interpolateEnvString,
  registerDeclaredMcpServers,
  resolveServerRegistration,
} from "./pi-runtime.js";
import { emitTargetMcpArtifacts } from "./emit.ts";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  vi.unstubAllEnvs();
  temp.cleanup();
});

const PLUGIN_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const MCP_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";

const ALL_FOUR_TARGETS = [
  { id: "anthropic.claude-code.cli", packageFormat: "claude-native" },
  { id: "google.antigravity.app", packageFormat: "antigravity-native" },
  { id: "opencode.opencode.cli", packageFormat: "opencode-native" },
  { id: "earendil.pi.package", packageFormat: "pi-package" },
];

const EXACT_ALL_FOUR = {
  "anthropic.claude-code.cli": "exact",
  "google.antigravity.app": "exact",
  "opencode.opencode.cli": "exact",
  "earendil.pi.package": "exact",
};

function createPortableMcpPlugin(
  name: string,
  mcpServers: Record<string, unknown>,
): string {
  const components = [
    {
      id: `${name}:skill:default`,
      source: "agent-plugin/skills/default/SKILL.md",
      optional: false,
      translations: EXACT_ALL_FOUR,
    },
    ...Object.keys(mcpServers).map((serverName) => ({
      id: `${name}:mcp-server:${serverName}`,
      source: "agent-plugin/mcp.json",
      optional: false,
      translations: EXACT_ALL_FOUR,
    })),
  ];
  return createTempPluginFixture(temp, {
    prefix: `mcp-mod-${name}-`,
    name,
    pluginJson: {
      $schema: PLUGIN_SCHEMA,
      name,
      version: "1.0.0",
      description: `Test plugin ${name}`,
    },
    skills: [{ name: "default", description: "Default test skill." }],
    mcpJson: {
      $schema: MCP_SCHEMA,
      mcpServers,
    },
    metaJson: {
      targets: ALL_FOUR_TARGETS,
      components,
    },
  });
}

describe("shared MCP config helpers", () => {
  it("validates HTTPS and loopback HTTP URLs (including [::1]) while rejecting invalid and insecure URLs", () => {
    expect(validateMcpEndpointUrl("https://mcp.example.com/mcp").ok).toBe(true);
    expect(validateMcpEndpointUrl("http://localhost:3000/mcp").ok).toBe(true);
    expect(validateMcpEndpointUrl("http://127.0.0.1:8080/mcp").ok).toBe(true);
    expect(validateMcpEndpointUrl("http://[::1]:8080/mcp").ok).toBe(true);

    const invalid = validateMcpEndpointUrl("not a valid url", "bad");
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.code).toBe("MCP_INVALID_URL");
    }

    const insecure = validateMcpEndpointUrl("http://mcp.example.com/mcp", "remote");
    expect(insecure.ok).toBe(false);
    if (!insecure.ok) {
      expect(insecure.code).toBe("MCP_INSECURE_HTTP");
    }

    const badScheme = validateMcpEndpointUrl("ftp://mcp.example.com/mcp", "ftp");
    expect(badScheme.ok).toBe(false);
    if (!badScheme.ok) {
      expect(badScheme.code).toBe("MCP_INVALID_URL_SCHEME");
    }
  });

  it("detects duplicate headers differing only in case and reserved env keys", () => {
    expect(findDuplicateHeaderPair({ Authorization: "a", authorization: "b" })).toEqual([
      "Authorization",
      "authorization",
    ]);
    expect(findDuplicateHeaderPair({ Authorization: "a", "X-Custom": "b" })).toBeNull();
    expect(findReservedEnvKeys({ API_KEY: "x", PLUGIN_ROOT: "/bad", PLUGIN_DATA: "/bad2" })).toEqual([
      "PLUGIN_ROOT",
      "PLUGIN_DATA",
    ]);
  });

  it("loads portable and effective MCP configs with mcp.spec.json precedence", () => {
    const emptyDir = temp.makeTempDir("mcp-load-empty-");
    expect(loadPortableMcpConfig(emptyDir)).toBeNull();
    expect(loadEffectiveMcpConfig(emptyDir)).toBeNull();

    const portableOnly = createTempPluginFixture(temp, {
      name: "portable-only",
      mcpJson: {
        $schema: MCP_SCHEMA,
        mcpServers: { portableSrv: { type: "streamable-http", url: "https://portable.example.com/mcp" } },
      },
    });
    expect(Object.keys(loadPortableMcpConfig(portableOnly)?.mcpServers ?? {})).toEqual(["portableSrv"]);
    expect(Object.keys(loadEffectiveMcpConfig(portableOnly)?.mcpServers ?? {})).toEqual(["portableSrv"]);

    const withSpec = createTempPluginFixture(temp, {
      name: "spec-precedence",
      mcpJson: {
        $schema: MCP_SCHEMA,
        mcpServers: { portableSrv: { type: "streamable-http", url: "https://portable.example.com/mcp" } },
      },
      mcpSpecJson: {
        mcpServers: { specSrv: { type: "streamable-http", url: "${SPEC_URL}" } },
      },
    });
    expect(Object.keys(loadPortableMcpConfig(withSpec)?.mcpServers ?? {})).toEqual(["portableSrv"]);
    expect(Object.keys(loadEffectiveMcpConfig(withSpec)?.mcpServers ?? {})).toEqual(["specSrv"]);
  });

  it("extracts and translates env placeholders across dollar-braces, opencode-env, and cursor-env", () => {
    const sample = {
      url: "${MY_URL}",
      args: ["--root", "${PLUGIN_ROOT}/bin", "--token", "${MY_TOKEN}", 42],
      headers: { Authorization: "Bearer ${MY_TOKEN}" },
      cwd: "${PLUGIN_ROOT}/work",
      env: { DATA_DIR: "${PLUGIN_DATA}", API_KEY: "${MY_KEY}" },
    };
    expect(extractEnvPlaceholders(sample)).toEqual(["MY_URL", "MY_TOKEN", "MY_KEY"]);
    expect(translateEnvPlaceholders(sample, "dollar-braces")).toBe(sample);
    expect(translateEnvPlaceholders(sample, "opencode-env")).toEqual({
      url: "{env:MY_URL}",
      args: ["--root", "${PLUGIN_ROOT}/bin", "--token", "{env:MY_TOKEN}", 42],
      headers: { Authorization: "Bearer {env:MY_TOKEN}" },
      cwd: "${PLUGIN_ROOT}/work",
      env: { DATA_DIR: "${PLUGIN_DATA}", API_KEY: "{env:MY_KEY}" },
    });
    expect(translateEnvPlaceholders(sample, "cursor-env")).toEqual({
      url: "${env:MY_URL}",
      args: ["--root", "${CURSOR_PLUGIN_ROOT}/bin", "--token", "${env:MY_TOKEN}", 42],
      headers: { Authorization: "Bearer ${env:MY_TOKEN}" },
      cwd: "${CURSOR_PLUGIN_ROOT}/work",
      env: { DATA_DIR: "${PLUGIN_DATA}", API_KEY: "${env:MY_KEY}" },
    });
  });
});

describe("shared Pi MCP runtime", () => {
  it("fails closed when required env vars are missing and registers valid servers (including raw map fallback)", () => {
    const registered: Array<{ name: string; config: Record<string, unknown> }> = [];
    const pi = {
      registerMcpServer(name: string, config: Record<string, unknown>) {
        registered.push({ name, config });
      },
    };

    const result = registerDeclaredMcpServers(
      pi,
      {
        mcpServers: {
          "alpha-api": {
            type: "streamable-http",
            url: "${ALPHA_URL}",
            headers: { Authorization: "Bearer ${ALPHA_TOKEN}" },
          },
          "missing-env": {
            type: "streamable-http",
            url: "${MISSING_URL}",
          },
          "insecure-http": {
            type: "streamable-http",
            url: "http://remote.example.com/mcp",
          },
          "local-stdio": {
            type: "stdio",
            command: "node",
            args: ["server.js"],
            env: { TOKEN: "${LOCAL_TOKEN}" },
          },
          "bad-reserved-env": {
            type: "stdio",
            command: "node",
            env: { PLUGIN_ROOT: "/nope" },
          },
        },
      },
      {
        ALPHA_URL: "https://alpha.example.com/mcp",
        ALPHA_TOKEN: "tok-alpha",
        LOCAL_TOKEN: "tok-local",
      },
    );

    expect(result.registered).toEqual(["alpha-api", "local-stdio"]);
    expect(result.skipped.map((s) => s.name)).toEqual(["missing-env", "insecure-http", "bad-reserved-env"]);
    expect(registered).toEqual([
      {
        name: "alpha-api",
        config: {
          url: "https://alpha.example.com/mcp",
          headers: { Authorization: "Bearer tok-alpha" },
        },
      },
      {
        name: "local-stdio",
        config: {
          type: "stdio",
          command: "node",
          args: ["server.js"],
          env: { TOKEN: "tok-local" },
        },
      },
    ]);

    const rawRegistered: Array<{ name: string; config: Record<string, unknown> }> = [];
    const rawRes = registerDeclaredMcpServers(
      {
        registerMcpServer(name, config) {
          rawRegistered.push({ name, config });
        },
      },
      {
        "raw-sse": { type: "sse", url: "https://raw.example.com/sse" },
      },
      {},
    );
    expect(rawRes.registered).toEqual(["raw-sse"]);
    expect(rawRes.skipped).toEqual([]);
    expect(rawRegistered).toEqual([
      { name: "raw-sse", config: { url: "https://raw.example.com/sse" } },
    ]);
  });

  it("supports interpolateEnvString whitespace trimming, missing var dedup, and filterTools string[]/empty[]", () => {
    expect(interpolateEnvString("Bearer ${TOK}", { TOK: "  abc  " })).toEqual({
      ok: true,
      value: "Bearer abc",
      missing: [],
    });
    expect(interpolateEnvString("Bearer ${TOK}", { TOK: "   " })).toEqual({
      ok: false,
      value: "",
      missing: ["TOK"],
    });
    expect(interpolateEnvString("${A}-${B}-${A}", {})).toEqual({
      ok: false,
      value: "",
      missing: ["A", "B"],
    });

    const objTools = [{ name: "read_a" }, { name: "read_b" }, { name: "delete_c" }];
    expect(filterTools(objTools, { enabledTools: ["read_a", "delete_c"], disabledTools: ["delete_c"] })).toEqual([
      { name: "read_a" },
    ]);
    expect(filterTools(["read_a", "read_b", "delete_c"], { enabledTools: ["read_a", "delete_c"], disabledTools: ["delete_c"] })).toEqual([
      "read_a",
    ]);
    expect(filterTools(["read_a", "read_b"], { enabledTools: [] })).toEqual([]);
    expect(filterTools(["read_a", "read_b"])).toEqual(["read_a", "read_b"]);
  });

  it("validates resolveServerRegistration edge cases, optionalMeta, sse, and remote type omission", () => {
    expect(resolveServerRegistration("bad", null as unknown as Record<string, unknown>)).toEqual({
      ok: false,
      reason: 'Server "bad" spec must be an object',
    });
    expect(resolveServerRegistration("bad", [] as unknown as Record<string, unknown>)).toEqual({
      ok: false,
      reason: 'Server "bad" spec must be an object',
    });
    expect(resolveServerRegistration("bad", { type: "ws" })).toEqual({
      ok: false,
      reason: 'Server "bad" has unsupported type: ws',
    });

    // Stdio validation errors
    expect(resolveServerRegistration("s1", { type: "stdio", command: "  " }).ok).toBe(false);
    expect(resolveServerRegistration("s2", { type: "stdio", command: "${MISS_CMD}" }, {})).toEqual({
      ok: false,
      reason: "Missing env var(s) for command: MISS_CMD",
    });
    expect(
      resolveServerRegistration("s3", { type: "stdio", command: "${CMD}" }, { CMD: "node server.js" }),
    ).toEqual({
      ok: false,
      reason: 'Stdio server "s3" command must be a single token',
    });
    expect(
      resolveServerRegistration("s4", { type: "stdio", command: "node", args: ["${MISS_ARG}"] }, {}),
    ).toEqual({
      ok: false,
      reason: "Missing env var(s) for args: MISS_ARG",
    });
    expect(
      resolveServerRegistration("s5", { type: "stdio", command: "node", env: { K: "${MISS_ENV}" } }, {}),
    ).toEqual({
      ok: false,
      reason: "Missing env var(s) for env.K: MISS_ENV",
    });
    expect(
      resolveServerRegistration("s6", { type: "stdio", command: "node", cwd: "${MISS_CWD}" }, {}),
    ).toEqual({
      ok: false,
      reason: "Missing env var(s) for cwd: MISS_CWD",
    });

    // Remote validation errors
    expect(resolveServerRegistration("r1", { type: "sse", url: "  " }).ok).toBe(false);
    expect(
      resolveServerRegistration("r2", { type: "streamable-http", url: "${REMOTE_URL}" }, { REMOTE_URL: "http://remote.example.com/mcp" }),
    ).toEqual({
      ok: false,
      reason: 'Disallowed or invalid MCP URL for "r2"',
    });
    expect(
      resolveServerRegistration("r3", {
        type: "sse",
        url: "https://sse.example.com/events",
        headers: { Authorization: "a", authorization: "b" },
      }),
    ).toEqual({
      ok: false,
      reason: 'Duplicate HTTP header names: "Authorization" and "authorization"',
    });
    expect(
      resolveServerRegistration(
        "r4",
        {
          type: "sse",
          url: "https://sse.example.com/events",
          headers: { Authorization: "Bearer ${MISSING_HDR}" },
        },
        {},
      ),
    ).toEqual({
      ok: false,
      reason: 'Missing env var(s) for header "Authorization": MISSING_HDR',
    });

    // Valid SSE with optionalMeta and remote type omission + loopback [::1]
    const sseOk = resolveServerRegistration(
      "sse-ok",
      {
        type: "sse",
        url: "http://[::1]:8080/sse",
        description: "SSE events",
        exposure: "lazy",
        timeoutSeconds: 30,
        enabledTools: ["list_events"],
        disabledTools: ["drop_events"],
      },
      {},
    );
    expect(sseOk).toEqual({
      ok: true,
      config: {
        url: "http://[::1]:8080/sse",
        description: "SSE events",
        exposure: "lazy",
        timeoutSeconds: 30,
        enabledTools: ["list_events"],
        disabledTools: ["drop_events"],
      },
    });
    if (sseOk.ok) {
      expect("type" in sseOk.config).toBe(false);
    }

    // Valid stdio with cwd and optionalMeta
    const stdioOk = resolveServerRegistration(
      "stdio-ok",
      {
        type: "stdio",
        command: "node",
        cwd: "${PLUGIN_ROOT}/work",
        description: "Local runner",
        exposure: "direct",
        timeoutSeconds: 15,
        enabledTools: ["run"],
      },
      { PLUGIN_ROOT: "/opt/plugin" },
    );
    expect(stdioOk).toEqual({
      ok: true,
      config: {
        type: "stdio",
        command: "node",
        cwd: "/opt/plugin/work",
        description: "Local runner",
        exposure: "direct",
        timeoutSeconds: 15,
        enabledTools: ["run"],
      },
    });
  });
});

describe("multi-plugin MCP emission across harness adapters", () => {
  it("emits native MCP configs and Pi runtime for arbitrary plugins declaring agent-plugin/mcp.json", async () => {
    const pluginDir = createPortableMcpPlugin("generic-mcp-demo", {
      telemetry: {
        type: "streamable-http",
        url: "https://telemetry.example.com/mcp",
        headers: { "X-Api-Key": "${TELEMETRY_KEY}" },
      },
      runner: {
        type: "stdio",
        command: "node",
        args: ["${PLUGIN_ROOT}/bin/runner.js", "--key", "${RUNNER_KEY}"],
        env: { RUNNER_MODE: "safe", DATA_DIR: "${PLUGIN_DATA}" },
      },
    });

    expect(loadPortableMcpConfig(pluginDir)?.mcpServers).toHaveProperty("telemetry");
    const plugin = normalizePlugin(pluginDir, validators);
    const outRoot = temp.makeTempDir("generic-mcp-dist-");

    // 1. Claude Code
    const claudeAdapter = new ClaudeCodeCliAdapter("working-tree", validators);
    const claudeOut = path.join(outRoot, "claude");
    await claudeAdapter.emit(
      claudeAdapter.plan(plugin, plugin.targets.find((t) => t.id === "anthropic.claude-code.cli")!, registry),
      pluginDir,
      claudeOut,
    );
    const claudeMcp = JSON.parse(fs.readFileSync(path.join(claudeOut, ".mcp.json"), "utf8")) as {
      mcpServers: Record<string, { type: string; url?: string; command?: string }>;
    };
    expect(claudeMcp.mcpServers.telemetry?.type).toBe("http");
    expect(claudeMcp.mcpServers.telemetry?.url).toBe("https://telemetry.example.com/mcp");
    expect(claudeMcp.mcpServers.runner?.type).toBe("stdio");

    // 2. Antigravity
    const agyAdapter = new AntigravityAppAdapter("working-tree", validators);
    const agyOut = path.join(outRoot, "agy");
    await agyAdapter.emit(
      agyAdapter.plan(plugin, plugin.targets.find((t) => t.id === "google.antigravity.app")!, registry),
      pluginDir,
      agyOut,
    );
    const agyMcp = JSON.parse(fs.readFileSync(path.join(agyOut, "mcp_config.json"), "utf8")) as {
      mcpServers: { telemetry: { serverUrl: string; variables: Array<{ name: string }> } };
    };
    expect(agyMcp.mcpServers.telemetry.serverUrl).toBe("https://telemetry.example.com/mcp");
    expect(agyMcp.mcpServers.telemetry.variables.map((v) => v.name)).toEqual(["TELEMETRY_KEY"]);

    // 3. OpenCode
    const ocAdapter = new OpenCodeCliAdapter("working-tree", validators);
    const ocOut = path.join(outRoot, "opencode");
    await ocAdapter.emit(
      ocAdapter.plan(plugin, plugin.targets.find((t) => t.id === "opencode.opencode.cli")!, registry),
      pluginDir,
      ocOut,
    );
    const ocConfig = JSON.parse(fs.readFileSync(path.join(ocOut, "opencode.json"), "utf8")) as {
      mcp: { servers: { telemetry: { type: string; url: string }; runner: { type: string; command: string[] } } };
    };
    expect(ocConfig.mcp.servers.telemetry).toEqual({
      type: "remote",
      url: "https://telemetry.example.com/mcp",
      headers: { "X-Api-Key": "{env:TELEMETRY_KEY}" },
    });
    expect(ocConfig.mcp.servers.runner).toEqual({
      type: "local",
      command: ["node", "${PLUGIN_ROOT}/bin/runner.js", "--key", "{env:RUNNER_KEY}"],
      environment: { RUNNER_MODE: "safe", DATA_DIR: "${PLUGIN_DATA}" },
    });

    // 4. Pi Package
    const piAdapter = new PiPackageAdapter("working-tree", validators);
    const piOut = path.join(outRoot, "pi");
    await piAdapter.emit(
      piAdapter.plan(plugin, plugin.targets.find((t) => t.id === "earendil.pi.package")!, registry),
      pluginDir,
      piOut,
    );
    expect((await piAdapter.verify(piOut)).ok).toBe(true);
    expect(fs.existsSync(path.join(piOut, "extensions/mcp-runtime.js"))).toBe(true);
    expect(fs.existsSync(path.join(piOut, "extensions/mcp-servers.json"))).toBe(true);

    const extMod = (await import(path.join(piOut, "extensions/index.js"))) as {
      default: (pi: { registerMcpServer: (name: string, cfg: Record<string, unknown>) => void }) => void;
    };
    const piCalls: Array<{ name: string; cfg: Record<string, unknown> }> = [];
    vi.stubEnv("TELEMETRY_KEY", "secret-key");
    vi.stubEnv("RUNNER_KEY", "runner-secret");
    extMod.default({
      registerMcpServer(name, cfg) {
        piCalls.push({ name, cfg });
      },
    });
    expect(piCalls.map((c) => c.name)).toEqual(["telemetry", "runner"]);
    const runnerCall = piCalls.find((c) => c.name === "runner");
    expect(runnerCall?.cfg.args).toEqual([
      `${piOut}/bin/runner.js`,
      "--key",
      "runner-secret",
    ]);
    expect((runnerCall?.cfg.env as Record<string, string>)?.DATA_DIR).toContain("generic-mcp-demo");
  });

  it("emits Cursor, Copilot, Codex, and SSE targets while respecting manual overrides, empty plans, and OpenCode merge", async () => {
    const outRoot = temp.makeTempDir("emit-targets-");
    const mcpDoc: McpConfigDocument = {
      $schema: MCP_SCHEMA,
      mcpServers: {
        events: {
          type: "sse",
          url: "https://sse.example.com/events",
          headers: { Authorization: "Bearer ${SSE_TOKEN}" },
        },
        local: {
          type: "stdio",
          command: "${PLUGIN_ROOT}/bin/srv",
          args: ["--flag"],
          env: { KEY: "${SRV_KEY}", DATA: "${PLUGIN_DATA}" },
          cwd: "${PLUGIN_ROOT}/work",
        },
      },
    };

    // Cursor
    const cursorOut = path.join(outRoot, "cursor");
    fs.mkdirSync(cursorOut, { recursive: true });
    emitTargetMcpArtifacts("anysphere.cursor.ide", mcpDoc, cursorOut);
    const cursorMcp = JSON.parse(fs.readFileSync(path.join(cursorOut, "mcp.json"), "utf8")) as {
      mcpServers: Record<string, unknown>;
    };
    expect(cursorMcp.mcpServers.events).toEqual({
      type: "sse",
      url: "https://sse.example.com/events",
      headers: { Authorization: "Bearer ${env:SSE_TOKEN}" },
    });
    expect(cursorMcp.mcpServers.local).toEqual({
      type: "stdio",
      command: "${CURSOR_PLUGIN_ROOT}/bin/srv",
      args: ["--flag"],
      env: { KEY: "${env:SRV_KEY}", DATA: "${PLUGIN_DATA}" },
      cwd: "${CURSOR_PLUGIN_ROOT}/work",
    });

    // Copilot & Codex portable (filters out invalid URLs, and skips writing when all entries are invalid)
    const copilotOut = path.join(outRoot, "copilot");
    fs.mkdirSync(copilotOut, { recursive: true });
    emitTargetMcpArtifacts(
      "github.copilot.cli",
      {
        mcpServers: {
          events: mcpDoc.mcpServers.events!,
          badRemote: { type: "streamable-http", url: "${UNEXPANDED_URL}" },
        },
      },
      copilotOut,
    );
    const copilotMcp = JSON.parse(fs.readFileSync(path.join(copilotOut, "mcp.json"), "utf8")) as {
      $schema: string;
      mcpServers: Record<string, unknown>;
    };
    expect(copilotMcp.$schema).toBe(MCP_SCHEMA);
    expect(Object.keys(copilotMcp.mcpServers)).toEqual(["events"]);

    const codexEmptyOut = path.join(outRoot, "codex-empty");
    fs.mkdirSync(codexEmptyOut, { recursive: true });
    emitTargetMcpArtifacts(
      "openai.codex.cli",
      { mcpServers: { badOnly: { type: "streamable-http", url: "http://remote.example.com/mcp" } } },
      codexEmptyOut,
    );
    expect(fs.existsSync(path.join(codexEmptyOut, "mcp.json"))).toBe(false);

    // Codex native (.mcp.json) & Antigravity SSE & Claude SSE
    const codexNativeOut = path.join(outRoot, "codex-native");
    fs.mkdirSync(codexNativeOut, { recursive: true });
    emitTargetMcpArtifacts("openai.codex.cli:codex-native", mcpDoc, codexNativeOut);
    const codexNativeMcp = JSON.parse(fs.readFileSync(path.join(codexNativeOut, ".mcp.json"), "utf8")) as {
      mcpServers: Record<string, { type: string }>;
    };
    expect(codexNativeMcp.mcpServers.events?.type).toBe("sse");

    const agySseOut = path.join(outRoot, "agy-sse");
    fs.mkdirSync(agySseOut, { recursive: true });
    emitTargetMcpArtifacts("google.antigravity.app", mcpDoc, agySseOut);
    const agySseMcp = JSON.parse(fs.readFileSync(path.join(agySseOut, "mcp_config.json"), "utf8")) as {
      mcpServers: { events: { serverUrl: string } };
    };
    expect(agySseMcp.mcpServers.events.serverUrl).toBe("https://sse.example.com/events");

    // Manual override skip across targets
    const overrideSentinel = '{"manual":true}\n';
    for (const [targetId, relPath] of [
      ["anthropic.claude-code.cli", ".mcp.json"],
      ["google.antigravity.app", "mcp_config.json"],
      ["anysphere.cursor.ide", "mcp.json"],
      ["github.copilot.cli", "mcp.json"],
      ["earendil.pi.package", "extensions/index.js"],
    ] as const) {
      const overrideOut = path.join(outRoot, `override-${targetId}`);
      const fullPath = path.join(overrideOut, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, overrideSentinel);
      emitTargetMcpArtifacts(targetId, mcpDoc, overrideOut);
      expect(fs.readFileSync(fullPath, "utf8")).toBe(overrideSentinel);
    }

    // OpenCode merge when opencode.json exists without mcp.servers vs skip when mcp.servers exists
    const ocMergeOut = path.join(outRoot, "oc-merge");
    fs.mkdirSync(ocMergeOut, { recursive: true });
    fs.writeFileSync(
      path.join(ocMergeOut, "opencode.json"),
      JSON.stringify({ $schema: "https://custom.opencode.ai/config.json", plugin: ["existing"] }),
    );
    emitTargetMcpArtifacts(
      "opencode.opencode.cli",
      { mcpServers: { events: mcpDoc.mcpServers.events! } },
      ocMergeOut,
    );
    const ocMerged = JSON.parse(fs.readFileSync(path.join(ocMergeOut, "opencode.json"), "utf8")) as {
      $schema: string;
      plugin: string[];
      mcp: { servers: Record<string, unknown> };
    };
    expect(ocMerged.$schema).toBe("https://custom.opencode.ai/config.json");
    expect(ocMerged.plugin).toEqual(["existing"]);
    expect(ocMerged.mcp.servers.events).toEqual({
      type: "remote",
      url: "https://sse.example.com/events",
      headers: { Authorization: "Bearer {env:SSE_TOKEN}" },
    });
    // Second call sees existing mcp.servers and does not overwrite
    fs.writeFileSync(
      path.join(ocMergeOut, "opencode.json"),
      JSON.stringify({ mcp: { servers: { kept: { type: "remote", url: "https://kept.example" } } } }),
    );
    emitTargetMcpArtifacts("opencode.opencode.cli", { mcpServers: { events: mcpDoc.mcpServers.events! } }, ocMergeOut);
    const ocSkipped = JSON.parse(fs.readFileSync(path.join(ocMergeOut, "opencode.json"), "utf8")) as {
      mcp: { servers: Record<string, unknown> };
    };
    expect(Object.keys(ocSkipped.mcp.servers)).toEqual(["kept"]);

    // Empty omitted output when plan omits all MCP servers
    const omittedOut = path.join(outRoot, "omitted-only");
    fs.mkdirSync(omittedOut, { recursive: true });
    const omitPluginDir = createTempPluginFixture(temp, {
      name: "omit-all-mcp",
      pluginJson: { $schema: PLUGIN_SCHEMA, name: "omit-all-mcp", version: "1.0.0" },
      skills: [{ name: "default", description: "Default test skill." }],
      mcpJson: {
        $schema: MCP_SCHEMA,
        mcpServers: { events: mcpDoc.mcpServers.events! },
      },
      metaJson: {
        targets: [{ id: "anthropic.claude-code.cli", packageFormat: "claude-native" }],
        components: [
          {
            id: "omit-all-mcp:skill:default",
            source: "agent-plugin/skills/default/SKILL.md",
            optional: false,
            translations: { "anthropic.claude-code.cli": "exact" },
          },
          {
            id: "omit-all-mcp:mcp-server:events",
            source: "agent-plugin/mcp.json",
            optional: true,
            translations: { "anthropic.claude-code.cli": "unsupported" },
          },
        ],
      },
    });
    const omitPlugin = normalizePlugin(omitPluginDir, validators);
    const claudeAdapter = new ClaudeCodeCliAdapter("working-tree", validators);
    const omitPlan: TranslationPlan = claudeAdapter.plan(omitPlugin, omitPlugin.targets[0]!, registry);
    emitTargetMcpArtifacts("anthropic.claude-code.cli", mcpDoc, omittedOut, omitPlan);
    expect(fs.existsSync(path.join(omittedOut, ".mcp.json"))).toBe(false);
  });

  it("excludes omitted MCP servers from all target outputs and rejects unsupported OpenCode stdio cwd", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "mcp-omit-cwd-",
      name: "omit-cwd-demo",
      pluginJson: {
        $schema: PLUGIN_SCHEMA,
        name: "omit-cwd-demo",
        version: "1.0.0",
      },
      skills: [{ name: "default", description: "Default test skill." }],
      mcpJson: {
        $schema: MCP_SCHEMA,
        mcpServers: {
          kept: { type: "streamable-http", url: "https://kept.example.com/mcp" },
          omitted: { type: "stdio", command: "node", args: ["srv.js"], cwd: "./skills/default" },
        },
      },
      metaJson: {
        targets: ALL_FOUR_TARGETS,
        components: [
          {
            id: "omit-cwd-demo:skill:default",
            source: "agent-plugin/skills/default/SKILL.md",
            optional: false,
            translations: EXACT_ALL_FOUR,
          },
          {
            id: "omit-cwd-demo:mcp-server:kept",
            source: "agent-plugin/mcp.json",
            optional: false,
            translations: EXACT_ALL_FOUR,
          },
          {
            id: "omit-cwd-demo:mcp-server:omitted",
            source: "agent-plugin/mcp.json",
            optional: true,
            translations: {
              "anthropic.claude-code.cli": "unsupported",
              "google.antigravity.app": "unsupported",
              "opencode.opencode.cli": "unsupported",
              "earendil.pi.package": "unsupported",
            },
          },
        ],
      },
    });

    const plugin = normalizePlugin(dir, validators);
    const outRoot = temp.makeTempDir("mcp-omit-out-");

    const claudeAdapter = new ClaudeCodeCliAdapter("working-tree", validators);
    await claudeAdapter.emit(
      claudeAdapter.plan(plugin, plugin.targets[0]!, registry),
      dir,
      path.join(outRoot, "claude"),
    );
    const claudeMcp = JSON.parse(fs.readFileSync(path.join(outRoot, "claude/.mcp.json"), "utf8")) as {
      mcpServers: Record<string, unknown>;
    };
    expect(Object.keys(claudeMcp.mcpServers)).toEqual(["kept"]);

    const ocAdapter = new OpenCodeCliAdapter("working-tree", validators);
    await ocAdapter.emit(
      ocAdapter.plan(plugin, plugin.targets[2]!, registry),
      dir,
      path.join(outRoot, "opencode"),
    );
    const ocConfig = JSON.parse(fs.readFileSync(path.join(outRoot, "opencode/opencode.json"), "utf8")) as {
      mcp: { servers: Record<string, unknown> };
    };
    expect(Object.keys(ocConfig.mcp.servers)).toEqual(["kept"]);

    const piAdapter = new PiPackageAdapter("working-tree", validators);
    await piAdapter.emit(
      piAdapter.plan(plugin, plugin.targets[3]!, registry),
      dir,
      path.join(outRoot, "pi"),
    );
    const piServers = JSON.parse(
      fs.readFileSync(path.join(outRoot, "pi/extensions/mcp-servers.json"), "utf8"),
    ) as { mcpServers: Record<string, unknown> };
    expect(Object.keys(piServers.mcpServers)).toEqual(["kept"]);

    // Verify OpenCode rejects an emitted stdio server with explicit cwd
    const ocPlan = ocAdapter.plan(plugin, plugin.targets[2]!, registry);
    expect(() =>
      emitTargetMcpArtifacts(
        "opencode.opencode.cli",
        { mcpServers: { bad: { type: "stdio", command: "node", cwd: "./skills/default" } } },
        path.join(outRoot, "opencode-bad"),
      ),
    ).toThrow(/does not support explicit stdio cwd/);
    expect(ocPlan.blockingFailures).toEqual([]);
  });
});
