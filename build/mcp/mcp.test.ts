import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ClaudeCodeCliAdapter } from "../adapters/anthropic.claude-code.cli/index.ts";
import { PiPackageAdapter } from "../adapters/earendil.pi.package/index.ts";
import { AntigravityAppAdapter } from "../adapters/google.antigravity.app/index.ts";
import { OpenCodeCliAdapter } from "../adapters/opencode.opencode.cli/index.ts";
import { normalizePlugin } from "../model/normalize.ts";
import { createTempDirTracker, getTestRegistry, getTestValidators } from "../../tests/helpers/test-utils.ts";
import {
  extractEnvPlaceholders,
  findDuplicateHeaderPair,
  findReservedEnvKeys,
  loadPortableMcpConfig,
  translateEnvPlaceholders,
  validateMcpEndpointUrl,
} from "./config.ts";
import { filterTools, interpolateEnvString, registerDeclaredMcpServers } from "./pi-runtime.js";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

function createPortableMcpPlugin(
  name: string,
  mcpServers: Record<string, unknown>,
): string {
  const dir = temp.makeTempDir(`mcp-mod-${name}-`);
  fs.mkdirSync(path.join(dir, "agent-plugin/skills/default"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "agent-plugin/plugin.json"),
    JSON.stringify({
      $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
      name,
      version: "1.0.0",
      description: `Test plugin ${name}`,
    }),
  );
  fs.writeFileSync(
    path.join(dir, "agent-plugin/skills/default/SKILL.md"),
    "---\nname: default\ndescription: Default test skill.\n---\n\n# Default\n",
  );
  fs.writeFileSync(
    path.join(dir, "agent-plugin/mcp.json"),
    JSON.stringify({
      $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
      mcpServers,
    }),
  );

  const serverComponents = Object.keys(mcpServers).map((serverName) => ({
    id: `${name}:mcp-server:${serverName}`,
    source: "agent-plugin/mcp.json",
    optional: false,
    translations: {
      "anthropic.claude-code.cli": "exact",
      "google.antigravity.app": "exact",
      "opencode.opencode.cli": "exact",
      "earendil.pi.package": "exact",
    },
  }));

  fs.writeFileSync(
    path.join(dir, "meta.json"),
    JSON.stringify({
      targets: [
        { id: "anthropic.claude-code.cli", packageFormat: "claude-native" },
        { id: "google.antigravity.app", packageFormat: "antigravity-native" },
        { id: "opencode.opencode.cli", packageFormat: "opencode-native" },
        { id: "earendil.pi.package", packageFormat: "pi-package" },
      ],
      components: [
        {
          id: `${name}:skill:default`,
          source: "agent-plugin/skills/default/SKILL.md",
          optional: false,
          translations: {
            "anthropic.claude-code.cli": "exact",
            "google.antigravity.app": "exact",
            "opencode.opencode.cli": "exact",
            "earendil.pi.package": "exact",
          },
        },
        ...serverComponents,
      ],
    }),
  );

  return dir;
}

describe("shared MCP config helpers", () => {
  it("validates HTTPS and loopback HTTP URLs while rejecting insecure remote HTTP", () => {
    expect(validateMcpEndpointUrl("https://mcp.example.com/mcp").ok).toBe(true);
    expect(validateMcpEndpointUrl("http://localhost:3000/mcp").ok).toBe(true);
    expect(validateMcpEndpointUrl("http://127.0.0.1:8080/mcp").ok).toBe(true);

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

  it("extracts and translates env placeholders without expanding PLUGIN_ROOT or PLUGIN_DATA", () => {
    const sample = {
      url: "${MY_URL}",
      headers: { Authorization: "Bearer ${MY_TOKEN}" },
      cwd: "${PLUGIN_ROOT}/work",
      env: { DATA_DIR: "${PLUGIN_DATA}", API_KEY: "${MY_KEY}" },
    };
    expect(extractEnvPlaceholders(sample)).toEqual(["MY_URL", "MY_TOKEN", "MY_KEY"]);
    expect(translateEnvPlaceholders(sample, "opencode-env")).toEqual({
      url: "{env:MY_URL}",
      headers: { Authorization: "Bearer {env:MY_TOKEN}" },
      cwd: "${PLUGIN_ROOT}/work",
      env: { DATA_DIR: "${PLUGIN_DATA}", API_KEY: "{env:MY_KEY}" },
    });
  });
});

describe("shared Pi MCP runtime", () => {
  it("fails closed when required env vars are missing and registers valid servers", () => {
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
  });

  it("supports interpolateEnvString and tool allowlist/denylist filtering", () => {
    expect(interpolateEnvString("Bearer ${TOK}", { TOK: "abc" })).toEqual({
      ok: true,
      value: "Bearer abc",
      missing: [],
    });
    expect(interpolateEnvString("Bearer ${TOK}", {})).toEqual({
      ok: false,
      value: "",
      missing: ["TOK"],
    });

    const tools = [{ name: "read_a" }, { name: "read_b" }, { name: "delete_c" }];
    expect(filterTools(tools, { enabledTools: ["read_a", "delete_c"], disabledTools: ["delete_c"] })).toEqual([
      { name: "read_a" },
    ]);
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
        args: ["./bin/runner.js"],
        env: { RUNNER_MODE: "safe" },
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
      command: ["node", "./bin/runner.js"],
      environment: { RUNNER_MODE: "safe" },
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
    const prevKey = process.env.TELEMETRY_KEY;
    process.env.TELEMETRY_KEY = "secret-key";
    try {
      extMod.default({
        registerMcpServer(name, cfg) {
          piCalls.push({ name, cfg });
        },
      });
    } finally {
      if (prevKey === undefined) delete process.env.TELEMETRY_KEY;
      else process.env.TELEMETRY_KEY = prevKey;
    }
    expect(piCalls.map((c) => c.name)).toEqual(["telemetry", "runner"]);
  });
});
