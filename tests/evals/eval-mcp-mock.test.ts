import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import http from "node:http";
import path from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
// @ts-expect-error -- untyped ESM module
import SkillAgentProvider from "../../evals/skill-agent-provider.mjs";
import {
  createInMemoryMcpSession,
  createShutdownController,
  loadFixture,
  startHttpMcpServer,
  startStdioMcpServer,
  terminateChildProcess,
// @ts-expect-error -- untyped ESM module
} from "../../plugins/dockhand-gitops/evals/mcp/mock-server.mjs";

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    const fn = cleanups.pop();
    if (fn) await fn();
  }
});

describe("dockhand-gitops MCP mock server", () => {
  it("prevents fixture path traversal", () => {
    expect(() => loadFixture("../mock-server.mjs")).toThrow(/escapes fixtures directory/i);
  });

  it("lists baseline tools and isolates stateful mutations across sessions", async () => {
    const s1 = await createInMemoryMcpSession("baseline");
    cleanups.push(() => s1.close());

    const listed = await s1.client.listTools();
    expect(listed.tools.map((t: { name: string }) => t.name)).toContain("inspect_container");
    expect(listed.tools.length).toBe(12);

    const stopRes = await s1.client.callTool({
      name: "stop_container",
      arguments: { container: "api" },
    });
    expect(stopRes.isError).toBeFalsy();

    const listAfterStop = await s1.client.callTool({
      name: "list_containers",
      arguments: {},
    });
    const parsedAfterStop = JSON.parse(listAfterStop.content[0].text);
    expect(parsedAfterStop.containers.find((c: { name: string }) => c.name === "api")?.state).toBe(
      "exited",
    );

    // Fresh session must start with clean baseline state
    const s2 = await createInMemoryMcpSession("baseline");
    cleanups.push(() => s2.close());
    const listFresh = await s2.client.callTool({
      name: "list_containers",
      arguments: {},
    });
    const parsedFresh = JSON.parse(listFresh.content[0].text);
    expect(parsedFresh.containers.find((c: { name: string }) => c.name === "api")?.state).toBe(
      "running",
    );
  });

  it("validates tool arguments and unknown tools with MCP protocol errors", async () => {
    const session = await createInMemoryMcpSession("baseline");
    cleanups.push(() => session.close());

    await expect(
      session.client.callTool({ name: "nonexistent_tool", arguments: {} }),
    ).rejects.toThrow(/Unknown tool/i);

    await expect(
      session.client.callTool({ name: "start_container", arguments: {} }),
    ).rejects.toThrow(/Invalid arguments/i);
  });

  it("simulates transient isError=true recovery in tool-error-retry fixture", async () => {
    const session = await createInMemoryMcpSession("tool-error-retry");
    cleanups.push(() => session.close());

    const first = await session.client.callTool({
      name: "inspect_container",
      arguments: { container: "api" },
    });
    expect(first.isError).toBe(true);

    const second = await session.client.callTool({
      name: "inspect_container",
      arguments: { container: "api" },
    });
    expect(second.isError).toBeFalsy();
    expect(JSON.parse(second.content[0].text).name).toBe("api");
  });

  it("enforces loopback binding, bearer auth, and reset on Streamable HTTP mode", async () => {
    await expect(startHttpMcpServer({ host: "0.0.0.0" })).rejects.toThrow(/loopback/i);

    const srv = await startHttpMcpServer({
      fixtureName: "baseline",
      authToken: "PLACEHOLDER_TEST_TOKEN",
    });
    cleanups.push(() => srv.close());

    const unauth = await fetch(srv.url, { method: "POST", body: "{}" });
    expect(unauth.status).toBe(401);

    const client = new Client({ name: "http-test-client", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(srv.url), {
      requestInit: {
        headers: { Authorization: "Bearer PLACEHOLDER_TEST_TOKEN" },
      },
    });
    await client.connect(transport);
    cleanups.push(() => client.close());

    await client.callTool({ name: "stop_container", arguments: { container: "api" } });
    expect(srv.getState().containers.find((c: { name: string }) => c.name === "api")?.state).toBe(
      "exited",
    );

    const resetUrl = new URL("/__reset", srv.url);
    const resetRes = await fetch(resetUrl, {
      method: "POST",
      headers: { Authorization: "Bearer PLACEHOLDER_TEST_TOKEN" },
    });
    expect(resetRes.status).toBe(200);
    expect(srv.getState().containers.find((c: { name: string }) => c.name === "api")?.state).toBe(
      "running",
    );
  });

  it("wires SkillAgentProvider to plugin MCP mock across in-memory and HTTP transports", async () => {
    let step = 0;
    const llmServer = http.createServer(async (req, res) => {
      for await (const _ of req) {
        // drain request body
      }
      step += 1;
      res.writeHead(200, { "content-type": "application/json" });
      if (step === 1 || step === 2) {
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: "assistant",
                  content: null,
                  tool_calls: [
                    {
                      id: `call_${step}`,
                      type: "function",
                      function: {
                        name: "inspect_container",
                        arguments: JSON.stringify({ container: "api" }),
                      },
                    },
                  ],
                },
              },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
          }),
        );
        return;
      }
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                role: "assistant",
                content: "Recovered after retry; api listens on port 8080.",
              },
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }),
      );
    });

    await new Promise<void>((resolve) => llmServer.listen(0, "127.0.0.1", () => resolve()));
    const addr = llmServer.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    cleanups.push(
      () =>
        new Promise((resolve, reject) =>
          llmServer.close((err) => (err ? reject(err) : resolve())),
        ),
    );

    const provider = new SkillAgentProvider({
      config: {
        apiBaseUrl: `http://127.0.0.1:${port}/v1`,
        apiKey: "PLACEHOLDER_KEY",
        model: "stub-model",
      },
    });

    const res = await provider.callApi("Inspect api", {
      vars: {
        plugin: "dockhand-gitops",
        skill: "dockhand-gitops",
        mcpFixture: "tool-error-retry",
      },
    });

    expect(res.error).toBeUndefined();
    expect(res.output).toContain("8080");
    expect(res.metadata.toolCalls).toHaveLength(2);
    expect(res.metadata.toolCalls[0].isError).toBe(true);
    expect(res.metadata.toolCalls[1].isError).toBe(false);

    // Also verify loopback HTTP transport mode through SkillAgentProvider
    step = 0;
    const httpRes = await provider.callApi("Inspect api via HTTP", {
      vars: {
        plugin: "dockhand-gitops",
        skill: "dockhand-gitops",
        mcpFixture: "tool-error-retry",
        mcpTransport: "http",
      },
    });
    expect(httpRes.error).toBeUndefined();
    expect(httpRes.metadata.toolCalls).toHaveLength(2);
  });

  it("exits stdio server cleanly when client closes stdin (EOF) without SIGTERM", async () => {
    const serverPath = path.resolve("plugins/dockhand-gitops/evals/mcp/mock-server.mjs");
    const child = spawn(process.execPath, [serverPath, "--stdio", "--fixture", "baseline"], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    cleanups.push(() => terminateChildProcess(child, 500));

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out waiting for stdio startup")), 5000);
      let stderrBuf = "";
      child.stderr.on("data", (chunk) => {
        stderrBuf += chunk.toString("utf8");
        if (stderrBuf.includes("listening on stdio")) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    const exitPromise = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
      (resolve) => {
        child.once("exit", (code, signal) => resolve({ code, signal }));
      },
    );

    // Simulate client crash / disconnect closing stdin without sending SIGTERM
    child.stdin.end();

    const result = await exitPromise;
    expect(result.code).toBe(0);
    expect(result.signal).toBeNull();
  });

  it("guards concurrent shutdown triggers so cleanup runs exactly once", async () => {
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const signalTarget = new EventEmitter();
    let shutdownCalls = 0;

    const stdioSrv = await startStdioMcpServer({
      fixtureName: "baseline",
      stdin,
      stdout,
      stderr,
      signalTarget,
      onShutdown: async () => {
        shutdownCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 25));
      },
    });

    await Promise.all([
      (() => {
        signalTarget.emit("SIGINT");
        signalTarget.emit("SIGTERM");
        stdin.end();
        return stdioSrv.close("manual");
      })(),
      stdioSrv.close("duplicate"),
    ]);

    expect(shutdownCalls).toBe(1);
    expect(stdin.listenerCount("end")).toBe(0);
    expect(stdin.listenerCount("close")).toBe(0);
    expect(stdout.listenerCount("error")).toBe(0);
    expect(signalTarget.listenerCount("SIGINT")).toBe(0);
    expect(signalTarget.listenerCount("SIGTERM")).toBe(0);
  });

  it("handles EPIPE on stdout and stderr gracefully without crashing", async () => {
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const signalTarget = new EventEmitter();
    const reasons: Array<{ reason: string; exitCode: number }> = [];

    const stdioSrv = await startStdioMcpServer({
      fixtureName: "baseline",
      stdin,
      stdout,
      stderr,
      signalTarget,
      onShutdown: (info: { reason: string; exitCode: number }) => {
        reasons.push(info);
      },
    });

    const epipe = Object.assign(new Error("write EPIPE"), { code: "EPIPE" });
    stderr.emit("error", epipe);
    stdout.emit("error", epipe);

    await stdioSrv.waitForShutdown();
    expect(reasons).toEqual([{ reason: "stdout-epipe", exitCode: 0 }]);
  });

  it("escalates to SIGKILL when a child process ignores SIGTERM", async () => {
    const child = spawn(
      process.execPath,
      [
        "-e",
        'process.on("SIGTERM", () => {}); process.stdout.write("ready\\n"); setInterval(() => {}, 1000);',
      ],
      { detached: true, stdio: ["ignore", "pipe", "ignore"] },
    );
    cleanups.push(() => terminateChildProcess(child, 50));

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out waiting for child ready")), 5000);
      let out = "";
      child.stdout?.on("data", (chunk) => {
        out += chunk.toString("utf8");
        if (out.includes("ready")) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    await terminateChildProcess(child, 80);
    expect(child.signalCode).toBe("SIGKILL");
  });

  it("falls back to direct child signaling when non-detached child has no process group", async () => {
    const child = spawn(
      process.execPath,
      [
        "-e",
        'process.on("SIGTERM", () => {}); process.stdout.write("ready\\n"); setInterval(() => {}, 1000);',
      ],
      { detached: false, stdio: ["ignore", "pipe", "ignore"] },
    );
    cleanups.push(() => terminateChildProcess(child, 50));

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out waiting for child ready")), 5000);
      let out = "";
      child.stdout?.on("data", (chunk) => {
        out += chunk.toString("utf8");
        if (out.includes("ready")) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    await terminateChildProcess(child, 80);
    expect(child.signalCode).toBe("SIGKILL");
  });

  it("escalates to SIGKILL when detached group leader exits on SIGTERM but descendant ignores it", async () => {
    const leaderScript = [
      'const { spawn } = require("node:child_process");',
      'const desc = spawn(process.execPath, ["-e", "process.on(\\"SIGTERM\\", () => {}); process.stdout.write(\\"desc-ready\\\\n\\"); setInterval(() => {}, 1000);"], { stdio: ["ignore", "pipe", "ignore"] });',
      'desc.stdout.once("data", () => process.stdout.write(JSON.stringify({ descPid: desc.pid }) + "\\n"));',
      'process.on("SIGTERM", () => process.exit(0));',
      "setInterval(() => {}, 1000);",
    ].join(" ");

    const leader = spawn(process.execPath, ["-e", leaderScript], {
      detached: true,
      stdio: ["ignore", "pipe", "ignore"],
    });

    const descPid = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out waiting for descendant pid")), 5000);
      let out = "";
      leader.stdout?.on("data", (chunk) => {
        out += chunk.toString("utf8");
        const line = out.trim().split("\n").pop();
        if (line?.startsWith("{")) {
          clearTimeout(timer);
          resolve(JSON.parse(line).descPid);
        }
      });
      leader.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    cleanups.push(async () => {
      await terminateChildProcess(leader, 50);
      try {
        process.kill(descPid, "SIGKILL");
      } catch {
        // already dead
      }
    });

    await terminateChildProcess(leader, 80);
    expect(leader.exitCode).toBe(0);
    expect(() => process.kill(descPid, 0)).toThrow();
  });

  it("aborts in-flight delayed tool calls on close and enforces idempotent close", async () => {
    const base = loadFixture("baseline");
    const delayedFixture = {
      ...base,
      behaviors: {
        ...base.behaviors,
        list_containers: {
          ...base.behaviors?.list_containers,
          delayMs: 5000,
        },
      },
    };
    const session = await createInMemoryMcpSession(delayedFixture);
    cleanups.push(() => session.close());

    const startedAt = Date.now();
    const pendingCall = session.client.callTool({ name: "list_containers", arguments: {} });
    await new Promise((resolve) => setTimeout(resolve, 25));
    await Promise.all([session.close(), session.close()]);

    await expect(pendingCall).rejects.toThrow();
    expect(Date.now() - startedAt).toBeLessThan(2000);
  });

  it("rejects listen failures, returns JSON-RPC ParseError on bad JSON, and closes HTTP idempotently", async () => {
    const blocker = http.createServer();
    await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", () => resolve()));
    cleanups.push(
      () =>
        new Promise((resolve, reject) => blocker.close((err) => (err ? reject(err) : resolve()))),
    );
    const addr = blocker.address();
    const occupiedPort = typeof addr === "object" && addr ? addr.port : 0;

    await expect(startHttpMcpServer({ port: occupiedPort })).rejects.toThrow(/EADDRINUSE/i);

    const srv = await startHttpMcpServer({
      fixtureName: "baseline",
      authToken: "PLACEHOLDER_TEST_TOKEN",
    });
    cleanups.push(() => srv.close());

    const badJsonRes = await fetch(srv.url, {
      method: "POST",
      headers: {
        Authorization: "Bearer PLACEHOLDER_TEST_TOKEN",
        "Content-Type": "application/json",
      },
      body: "{not-valid-json",
    });
    expect(badJsonRes.status).toBe(400);
    const badJsonBody = (await badJsonRes.json()) as { error?: { code?: number } };
    expect(badJsonBody.error?.code).toBe(-32700);

    // Concurrent double close must not throw ERR_SERVER_NOT_RUNNING
    await expect(Promise.all([srv.close(), srv.close()])).resolves.toEqual([undefined, undefined]);
  });

  it("enforces bounded shutdown timeout when cleanup hangs", async () => {
    const shutdown = createShutdownController(
      () => new Promise(() => {}),
      { timeoutMs: 40 },
    );
    const startedAt = Date.now();
    const res = await shutdown("hang-test", 0);
    expect(res).toEqual({ reason: "hang-test", exitCode: 0 });
    expect(Date.now() - startedAt).toBeLessThan(500);
  });
});
