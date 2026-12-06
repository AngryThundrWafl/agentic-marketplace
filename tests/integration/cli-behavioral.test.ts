import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { PiPackageAdapter } from "../../build/adapters/earendil.pi.package/index.ts";
import { CopilotCliAdapter } from "../../build/adapters/github.copilot.cli/index.ts";
import { OpenCodeCliAdapter } from "../../build/adapters/opencode.opencode.cli/index.ts";
import type { HarnessAdapter } from "../../build/adapters/types.ts";
import { resolveNpmScope } from "../../build/emit/npm-package.ts";
import { normalizePlugin } from "../../build/model/normalize.ts";
import {
  createIsolatedCliEnv,
  createTempDirTracker,
  getTestRegistry,
  getTestValidators,
  readPluginVersion,
  REPO_ROOT,
} from "../helpers/test-utils.ts";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

async function emitAndVerifySlim(
  adapter: HarnessAdapter,
  pluginName: string,
  distRoot: string,
): Promise<string> {
  const pluginDir = path.join(REPO_ROOT, "plugins", pluginName);
  const plugin = normalizePlugin(pluginDir, validators);
  const target = plugin.targets.find((t) => t.id === adapter.id);
  expect(target, `Missing target ${adapter.id} in ${pluginName}`).toBeDefined();

  const plan = adapter.plan(plugin, target!, registry);
  expect(plan.blockingFailures).toEqual([]);

  const outDir = path.join(distRoot, pluginName, adapter.id);
  await adapter.emit(plan, pluginDir, outDir, { emitReleaseMetadata: false });
  const verifyRes = await adapter.verify(outDir, { requireReleaseMetadata: false });
  expect(verifyRes.errors).toEqual([]);
  expect(verifyRes.ok).toBe(true);
  return outDir;
}

function parseCliJson<T>(raw: string): T {
  const trimmed = raw.trim();
  const jsonStart = trimmed.search(/^[[{]/m);
  expect(jsonStart, `Expected JSON output, got:\n${raw}`).toBeGreaterThanOrEqual(0);
  return JSON.parse(trimmed.slice(jsonStart)) as T;
}

interface OpenCodeConfigEntry {
  type: string;
  path: string;
  info?: {
    skills?: string[];
    mcp?: {
      servers?: Record<
        string,
        {
          type?: string;
          url?: string;
          headers?: Record<string, string>;
        }
      >;
    };
  };
}

function findOpenCodeConfigDoc(
  entries: OpenCodeConfigEntry[],
  configFilePath: string,
): OpenCodeConfigEntry | undefined {
  const resolvedTarget = fs.realpathSync(configFilePath);
  return entries.find((entry) => {
    if (entry.type !== "document" || typeof entry.path !== "string") return false;
    try {
      return fs.realpathSync(entry.path) === resolvedTarget;
    } catch {
      return path.resolve(entry.path) === resolvedTarget;
    }
  });
}

async function startOpenCodeServer(env: NodeJS.ProcessEnv): Promise<{
  baseUrl: string;
  password: string;
  stop: () => void;
}> {
  const child = spawn("opencode", ["serve", "--port", "0", "--print-logs", "--log-level", "warn"], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let logs = "";
  const appendLog = (chunk: Buffer): void => {
    logs += chunk.toString("utf8");
  };
  child.stdout?.on("data", appendLog);
  child.stderr?.on("data", appendLog);

  const deadline = Date.now() + 10_000;
  try {
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new Error(`opencode serve exited early (${child.exitCode}):\n${logs}`);
      }
      const urlMatch = /server listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(logs);
      const passMatch = /server password (\S+)/.exec(logs);
      if (urlMatch?.[1] && passMatch?.[1]) {
        return {
          baseUrl: urlMatch[1],
          password: passMatch[1],
          stop: () => {
            if (child.exitCode === null) {
              child.kill("SIGTERM");
            }
          },
        };
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`Timed out waiting for opencode serve:\n${logs}`);
  } catch (err) {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
    }
    throw err;
  }
}

async function pollUntil<T>(
  fn: () => Promise<T>,
  predicate: (value: T) => boolean,
  timeoutMs = 8_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let lastValue = await fn();
  while (!predicate(lastValue) && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 200));
    lastValue = await fn();
  }
  return lastValue;
}

describe("harness CLI behavioral integration", () => {
  it("installs emitted dist artifacts into GitHub Copilot CLI", async () => {
    const adapter = new CopilotCliAdapter("working-tree", validators);
    const distRoot = temp.makeTempDir("phase5-dist-");
    const env = createIsolatedCliEnv(temp.makeTempDir("phase5-copilot-home-"));

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const outDir = await emitAndVerifySlim(adapter, pluginName, distRoot);
      execFileSync("copilot", ["plugin", "install", outDir], { env, encoding: "utf8" });
    }

    const listOut = execFileSync("copilot", ["plugin", "list"], { env, encoding: "utf8" });
    expect(listOut).toContain(`dockhand-gitops (v${readPluginVersion("dockhand-gitops")})`);
    expect(listOut).toContain(`prompt-engineering (v${readPluginVersion("prompt-engineering")})`);
  }, 30_000);

  it("runs behavioral OpenCode CLI checks for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new OpenCodeCliAdapter("working-tree", validators);
    const distRoot = temp.makeTempDir("oc-cli-dist-");

    const dockhandDist = await emitAndVerifySlim(adapter, "dockhand-gitops", distRoot);
    const promptDist = await emitAndVerifySlim(adapter, "prompt-engineering", distRoot);
    const env = createIsolatedCliEnv(temp.makeTempDir("oc-cli-env-"), {
      DOCKHAND_MCP_URL: "https://example.invalid/mcp",
      DOCKHAND_MCP_AUTH_TOKEN: "test-token",
    });

    const openCodeVersion = execFileSync("opencode", ["--version"], { env, encoding: "utf8" }).trim();
    const isOpenCodeV2 = /\bv?2\./.test(openCodeVersion);
    const debugConfigArgs = isOpenCodeV2 ? ["--standalone", "debug", "config"] : ["debug", "config"];

    const dockhandDebugRaw = execFileSync("opencode", debugConfigArgs, {
      cwd: dockhandDist,
      env,
      encoding: "utf8",
    });
    const dockhandDebugEntries = parseCliJson<OpenCodeConfigEntry[]>(dockhandDebugRaw);
    const dockhandDebugDoc = findOpenCodeConfigDoc(
      dockhandDebugEntries,
      path.join(dockhandDist, "opencode.json"),
    );
    expect(dockhandDebugDoc?.info?.skills).toEqual(["./.opencode/skills"]);
    expect(dockhandDebugDoc?.info?.mcp?.servers?.dockhand?.type).toBe("remote");
    expect(dockhandDebugDoc?.info?.mcp?.servers?.dockhand?.url).toBe("https://example.invalid/mcp");

    const promptDebugRaw = execFileSync("opencode", debugConfigArgs, {
      cwd: promptDist,
      env,
      encoding: "utf8",
    });
    const promptDebugEntries = parseCliJson<OpenCodeConfigEntry[]>(promptDebugRaw);
    const promptDebugDoc = findOpenCodeConfigDoc(
      promptDebugEntries,
      path.join(promptDist, "opencode.json"),
    );
    expect(promptDebugDoc?.info?.skills).toEqual(["./.opencode/skills"]);

    if (isOpenCodeV2) {
      const dockhandApiConfigRaw = execFileSync("opencode", ["api", "--standalone", "GET", "/api/config"], {
        cwd: dockhandDist,
        env,
        encoding: "utf8",
      });
      const dockhandApiEntries = parseCliJson<OpenCodeConfigEntry[]>(dockhandApiConfigRaw);
      const dockhandApiDoc = findOpenCodeConfigDoc(
        dockhandApiEntries,
        path.join(dockhandDist, "opencode.json"),
      );
      expect(dockhandApiDoc?.info?.mcp?.servers?.dockhand?.url).toBe("https://example.invalid/mcp");
      expect(dockhandApiDoc?.info?.mcp?.servers?.dockhand?.headers?.Authorization).toBe("Bearer test-token");

      const openCodeConfigDir = path.join(env.XDG_CONFIG_HOME!, "opencode");
      fs.mkdirSync(openCodeConfigDir, { recursive: true });
      fs.writeFileSync(
        path.join(openCodeConfigDir, "opencode.jsonc"),
        `${JSON.stringify(
          {
            $schema: "https://opencode.ai/config.json",
            plugins: [`file://${dockhandDist}`, `file://${promptDist}`],
          },
          null,
          2,
        )}\n`,
      );

      const standalonePluginList = spawnSync(
        "opencode",
        ["--standalone", "--print-logs", "--log-level", "warn", "plugin", "list"],
        { env, encoding: "utf8" },
      );
      expect(standalonePluginList.status).toBe(0);
      const standaloneCombined = `${standalonePluginList.stdout}\n${standalonePluginList.stderr}`;
      expect(standaloneCombined).not.toContain("PluginModule.LoadError");

      const scope = resolveNpmScope();
      const expectedPluginIds = [
        `${scope}/dockhand-gitops-opencode`,
        `${scope}/prompt-engineering-opencode`,
      ];

      const server = await startOpenCodeServer(env);
      try {
        const authHeader = {
          Authorization: `Basic ${Buffer.from(`opencode:${server.password}`).toString("base64")}`,
        };

        const fetchLocationEndpoint = async <T>(endpoint: string, dir: string): Promise<T> => {
          const url = `${server.baseUrl}${endpoint}?location%5Bdirectory%5D=${encodeURIComponent(dir)}`;
          const res = await fetch(url, { headers: authHeader });
          expect(res.ok, `GET ${endpoint} failed with ${res.status}`).toBe(true);
          return (await res.json()) as T;
        };

        // Boot both package locations and poll skill discovery via /api/skill
        await fetchLocationEndpoint("/api/config", dockhandDist);
        await fetchLocationEndpoint("/api/config", promptDist);

        const dockhandSkills = await pollUntil(
          () => fetchLocationEndpoint<{ data: Array<{ id: string }> }>("/api/skill", dockhandDist),
          (res) => res.data.some((s) => s.id === "dockhand-gitops"),
        );
        expect(dockhandSkills.data.map((s) => s.id)).toContain("dockhand-gitops");

        const promptSkills = await pollUntil(
          () => fetchLocationEndpoint<{ data: Array<{ id: string }> }>("/api/skill", promptDist),
          (res) =>
            res.data.some((s) => s.id === "prompt-creator") &&
            res.data.some((s) => s.id === "skill-creator"),
        );
        expect(promptSkills.data.map((s) => s.id)).toEqual(
          expect.arrayContaining(["prompt-creator", "skill-creator"]),
        );

        // Verify plugin initialization state via /api/plugin and opencode --server plugin list
        const pluginsRes = await pollUntil(
          () =>
            fetchLocationEndpoint<{
              data: Array<{
                id?: string;
                source?: { type?: string; path?: string };
                state?: { status?: string; error?: string };
              }>;
            }>("/api/plugin", dockhandDist),
          (res) => expectedPluginIds.every((id) => res.data.some((p) => p.id === id)),
        );

        for (const pluginId of expectedPluginIds) {
          const entry = pluginsRes.data.find((p) => p.id === pluginId);
          expect(entry, `Missing plugin ${pluginId} in /api/plugin`).toBeDefined();
          expect(entry?.state, `Plugin ${pluginId} did not reach active state`).toEqual({
            status: "active",
          });
        }

        const authedServerUrl = `http://opencode:${server.password}@${server.baseUrl.replace(/^http:\/\//, "")}`;
        const serverPluginList = execFileSync("opencode", ["--server", authedServerUrl, "plugin", "list"], {
          cwd: dockhandDist,
          env,
          encoding: "utf8",
        });
        for (const pluginId of expectedPluginIds) {
          expect(serverPluginList).toContain(pluginId);
        }
      } finally {
        server.stop();
      }
    } else {
      const dockhandSkills = execFileSync("opencode", ["debug", "skill"], {
        cwd: dockhandDist,
        env,
        encoding: "utf8",
      });
      expect(dockhandSkills).toContain('"name": "dockhand-gitops"');

      const promptSkills = execFileSync("opencode", ["debug", "skill"], {
        cwd: promptDist,
        env,
        encoding: "utf8",
      });
      expect(promptSkills).toContain('"name": "prompt-creator"');
      expect(promptSkills).toContain('"name": "skill-creator"');
    }
  }, 45_000);

  it("runs behavioral Pi package install/list and MCP extension checks for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new PiPackageAdapter("working-tree", validators);
    const distRoot = temp.makeTempDir("pi-cli-dist-");
    const env = createIsolatedCliEnv(temp.makeTempDir("pi-agent-home-"));
    const scope = resolveNpmScope();

    const dockhandDist = await emitAndVerifySlim(adapter, "dockhand-gitops", distRoot);
    const promptDist = await emitAndVerifySlim(adapter, "prompt-engineering", distRoot);

    for (const [pluginName, outDir] of [
      ["dockhand-gitops", dockhandDist],
      ["prompt-engineering", promptDist],
    ] as const) {
      const pkgJson = JSON.parse(fs.readFileSync(path.join(outDir, "package.json"), "utf8")) as {
        name: string;
      };
      expect(pkgJson.name).toBe(`${scope}/${pluginName}`);
      execFileSync("pi", ["install", outDir], {
        env,
        cwd: env.HOME,
        stdio: ["ignore", "pipe", "pipe"],
        encoding: "utf8",
      });
    }

    const listOut = execFileSync("pi", ["list"], {
      env,
      cwd: env.HOME,
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
    });
    expect(listOut).toContain("dockhand-gitops/earendil.pi.package");
    expect(listOut).toContain("prompt-engineering/earendil.pi.package");

    // Verify emitted Pi MCP extension loads cleanly and fails closed without DOCKHAND_MCP_* env vars
    const extPath = path.join(dockhandDist, "extensions/index.js");
    const extMod = (await import(pathToFileURL(extPath).href)) as {
      default: (api: { registerMcpServer: (name: string, config: Record<string, unknown>) => void }) => void;
    };

    const mcpSpec = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "plugins/dockhand-gitops/mcp.spec.json"), "utf8"),
    ) as { mcpServers: { dockhand: { enabledTools: string[] } } };

    const prevUrl = process.env.DOCKHAND_MCP_URL;
    const prevToken = process.env.DOCKHAND_MCP_AUTH_TOKEN;
    try {
      delete process.env.DOCKHAND_MCP_URL;
      delete process.env.DOCKHAND_MCP_AUTH_TOKEN;

      const missingEnvCalls: Array<{ name: string; config: Record<string, unknown> }> = [];
      extMod.default({
        registerMcpServer(name, config) {
          missingEnvCalls.push({ name, config });
        },
      });
      expect(missingEnvCalls).toEqual([]);

      process.env.DOCKHAND_MCP_URL = "https://example.invalid/mcp";
      process.env.DOCKHAND_MCP_AUTH_TOKEN = "test-token";

      const validEnvCalls: Array<{ name: string; config: Record<string, unknown> }> = [];
      extMod.default({
        registerMcpServer(name, config) {
          validEnvCalls.push({ name, config });
        },
      });
      expect(validEnvCalls).toHaveLength(1);
      expect(validEnvCalls[0]!.name).toBe("dockhand");
      expect(validEnvCalls[0]!.config.url).toBe("https://example.invalid/mcp");
      expect(validEnvCalls[0]!.config.headers).toEqual({ Authorization: "Bearer test-token" });
      expect(validEnvCalls[0]!.config.enabledTools).toEqual(mcpSpec.mcpServers.dockhand.enabledTools);
    } finally {
      if (prevUrl === undefined) delete process.env.DOCKHAND_MCP_URL;
      else process.env.DOCKHAND_MCP_URL = prevUrl;
      if (prevToken === undefined) delete process.env.DOCKHAND_MCP_AUTH_TOKEN;
      else process.env.DOCKHAND_MCP_AUTH_TOKEN = prevToken;
    }
  }, 30_000);
});
