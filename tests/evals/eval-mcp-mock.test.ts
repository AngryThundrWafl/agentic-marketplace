import { spawn, type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import path from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
import {
  createCleanupTracker,
  snapshotAndClearEvalEnv,
  startStubHttpServer,
} from "./eval-test-helpers.ts";

const cleanups = createCleanupTracker();

beforeEach(() => {
  cleanups.add(snapshotAndClearEvalEnv());
});

afterEach(async () => {
  vi.useRealTimers();
  await cleanups.runAll();
});

async function waitForChildOutput(
  child: ChildProcess,
  stream: NodeJS.ReadableStream | null | undefined,
  predicate: (buf: string) => boolean,
  label: string,
  timeoutMs = 5000,
): Promise<string> {
  if (!stream) {
    throw new Error(`Missing output stream while waiting for ${label}`);
  }
  return new Promise<string>((resolve, reject) => {
    let buf = "";
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      stream.off("data", onData);
      child.off("error", onError);
      child.off("exit", onExit);
      child.off("close", onClose);
    };
    const finish = (err?: Error, value?: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) reject(err);
      else resolve(value ?? buf);
    };
    const timer = setTimeout(() => {
      finish(new Error(`Timed out waiting for ${label}; output: ${buf}`));
    }, timeoutMs);
    const onData = (chunk: Buffer | string) => {
      buf += chunk.toString("utf8");
      if (predicate(buf)) {
        finish(undefined, buf);
      }
    };
    const onError = (err: Error) => finish(err);
    const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
      finish(
        new Error(
          `Child exited unexpectedly while waiting for ${label} (code=${code}, signal=${signal}); output: ${buf}`,
        ),
      );
    };
    const onClose = (code: number | null, signal: NodeJS.Signals | null) => {
      finish(
        new Error(
          `Child closed unexpectedly while waiting for ${label} (code=${code}, signal=${signal}); output: ${buf}`,
        ),
      );
    };
    stream.on("data", onData);
    child.once("error", onError);
    child.once("exit", onExit);
    child.once("close", onClose);
  });
}

describe("dockhand-gitops MCP mock server", () => {
  it("prevents fixture path traversal and detects circular fixture extends", () => {
    expect(() => loadFixture("../mock-server.mjs")).toThrow(/escapes fixtures directory/i);

    const baselinePath = path.resolve("plugins/dockhand-gitops/evals/mcp/fixtures/baseline.json");
    expect(() => loadFixture("baseline", new Set([baselinePath]))).toThrow(
      /Circular fixture extends detected/i,
    );
    expect(() => loadFixture("tool-error-retry", new Set([baselinePath]))).toThrow(
      /Circular fixture extends detected/i,
    );
  });

  it("lists baseline tools and isolates stateful mutations across sessions", async () => {
    const s1 = await createInMemoryMcpSession("baseline");
    cleanups.add(() => s1.close());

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
    cleanups.add(() => s2.close());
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
    cleanups.add(() => session.close());

    await expect(
      session.client.callTool({ name: "nonexistent_tool", arguments: {} }),
    ).rejects.toThrow(/Unknown tool/i);

    await expect(
      session.client.callTool({ name: "start_container", arguments: {} }),
    ).rejects.toThrow(/Invalid arguments/i);
  });

  it("handles unknown containers and per-container logsByContainer cleanly", async () => {
    const session = await createInMemoryMcpSession("baseline");
    cleanups.add(() => session.close());

    const inspectMissing = await session.client.callTool({
      name: "inspect_container",
      arguments: { container: "postgres" },
    });
    expect(inspectMissing.isError).toBeFalsy();
    expect(JSON.parse(inspectMissing.content[0].text)).toEqual({
      error: "Container not found: postgres",
    });

    const logsMissing = await session.client.callTool({
      name: "get_container_logs",
      arguments: { container: "postgres" },
    });
    expect(logsMissing.isError).toBeFalsy();
    expect(JSON.parse(logsMissing.content[0].text)).toEqual({
      error: "Container not found: postgres",
    });

    const apiLogs = await session.client.callTool({
      name: "get_container_logs",
      arguments: { container: "api" },
    });
    expect(JSON.parse(apiLogs.content[0].text).logs).toEqual([
      "2026-11-30T03:54:00Z INFO api listening on :8080",
    ]);

    const traefikLogs = await session.client.callTool({
      name: "get_container_logs",
      arguments: { container: "traefik" },
    });
    expect(JSON.parse(traefikLogs.content[0].text).logs).toEqual([
      "2026-11-30T03:55:00Z WARN healthcheck failed: upstream timeout on :8080",
    ]);

    const stopMissing = await session.client.callTool({
      name: "stop_container",
      arguments: { container: "postgres" },
    });
    expect(stopMissing.isError).toBeFalsy();
    expect(JSON.parse(stopMissing.content[0].text)).toEqual({
      executed: false,
      action: "stop_container",
      args: { container: "postgres" },
      error: "Container not found: postgres",
    });
  });

  it("simulates transient isError=true recovery in tool-error-retry fixture", async () => {
    const session = await createInMemoryMcpSession("tool-error-retry");
    cleanups.add(() => session.close());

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

  it("supports rpcError injection up to maxFailures before succeeding", async () => {
    const base = loadFixture("baseline");
    const rpcFailureFixture = {
      ...base,
      behaviors: {
        ...base.behaviors,
        inspect_container: {
          kind: "inspect_container",
          rpcError: "InternalError",
          maxFailures: 1,
          message: "Injected transient RPC failure",
        },
        list_containers: {
          ...base.behaviors?.list_containers,
          rpcError: "UnrecognizedErrorCode",
          maxFailures: 1,
        },
      },
    };
    const session = await createInMemoryMcpSession(rpcFailureFixture);
    cleanups.add(() => session.close());

    await expect(
      session.client.callTool({ name: "inspect_container", arguments: { container: "api" } }),
    ).rejects.toThrow(/Injected transient RPC failure/);

    const recovered = await session.client.callTool({
      name: "inspect_container",
      arguments: { container: "api" },
    });
    expect(recovered.isError).toBeFalsy();
    expect(JSON.parse(recovered.content[0].text).name).toBe("api");

    await expect(
      session.client.callTool({ name: "list_containers", arguments: {} }),
    ).rejects.toThrow(/Injected RPC error for list_containers/);
  });

  it("enforces loopback binding, bearer auth, reset, HTTP status guards, and disabled-auth on Streamable HTTP mode", async () => {
    await expect(startHttpMcpServer({ host: "0.0.0.0" })).rejects.toThrow(/loopback/i);

    const srv = await startHttpMcpServer({
      fixtureName: "baseline",
      authToken: "PLACEHOLDER_TEST_TOKEN",
    });
    cleanups.add(() => srv.close());

    const unauth = await fetch(srv.url, { method: "POST", body: "{}" });
    expect(unauth.status).toBe(401);

    const notFound = await fetch(new URL("/unknown", srv.url), {
      method: "POST",
      headers: { Authorization: "Bearer PLACEHOLDER_TEST_TOKEN" },
    });
    expect(notFound.status).toBe(404);
    expect(await notFound.json()).toEqual({ error: "Not found" });

    const methodNotAllowed = await fetch(srv.url, {
      method: "GET",
      headers: { Authorization: "Bearer PLACEHOLDER_TEST_TOKEN" },
    });
    expect(methodNotAllowed.status).toBe(405);
    expect(await methodNotAllowed.json()).toEqual({
      error: "Method not allowed in stateless mock mode",
    });

    const emptyBody = await fetch(srv.url, {
      method: "POST",
      headers: {
        Authorization: "Bearer PLACEHOLDER_TEST_TOKEN",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: "",
    });
    expect(emptyBody.status).toBeGreaterThanOrEqual(400);
    expect(emptyBody.status).toBeLessThan(500);

    const client = new Client({ name: "http-test-client", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(srv.url), {
      requestInit: {
        headers: { Authorization: "Bearer PLACEHOLDER_TEST_TOKEN" },
      },
    });
    await client.connect(transport);
    cleanups.add(() => client.close());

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

    const openSrv = await startHttpMcpServer({
      fixtureName: "baseline",
      authToken: "",
    });
    cleanups.add(() => openSrv.close());

    const openClient = new Client({ name: "open-http-client", version: "1.0.0" });
    await openClient.connect(new StreamableHTTPClientTransport(new URL(openSrv.url)));
    cleanups.add(() => openClient.close());
    const openTools = await openClient.listTools();
    expect(openTools.tools.length).toBe(12);
  });

  it("binds IPv6 ::1 loopback and formats bracketed URLs in startHttpMcpServer", async () => {
    const srv = await startHttpMcpServer({
      fixtureName: "baseline",
      host: "::1",
      authToken: "PLACEHOLDER_IPV6_TOKEN",
    });
    cleanups.add(() => srv.close());

    expect(srv.url).toMatch(/^http:\/\/\[::1\]:\d+\/mcp$/);

    const client = new Client({ name: "ipv6-http-client", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(srv.url), {
        requestInit: {
          headers: { Authorization: "Bearer PLACEHOLDER_IPV6_TOKEN" },
        },
      }),
    );
    cleanups.add(() => client.close());

    const tools = await client.listTools();
    expect(tools.tools.length).toBe(12);
  });

  it("runs CLI HTTP mode and exits cleanly on SIGTERM", async () => {
    const serverPath = path.resolve("plugins/dockhand-gitops/evals/mcp/mock-server.mjs");
    const child = spawn(
      process.execPath,
      [serverPath, "--fixture", "baseline", "--port", "0", "--token", "PLACEHOLDER_CLI_TOKEN"],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    cleanups.add(() => terminateChildProcess(child, 500));

    const stderrOut = await waitForChildOutput(
      child,
      child.stderr,
      (buf) => /listening at http:\/\/\S+\/mcp/.test(buf),
      "CLI HTTP startup",
    );
    const match = stderrOut.match(/listening at (http:\/\/\S+\/mcp)/);
    expect(match).not.toBeNull();
    const mcpUrl = match![1]!;

    const client = new Client({ name: "cli-http-client", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(mcpUrl), {
        requestInit: {
          headers: { Authorization: "Bearer PLACEHOLDER_CLI_TOKEN" },
        },
      }),
    );
    cleanups.add(() => client.close());

    const tools = await client.listTools();
    expect(tools.tools.length).toBe(12);

    const exitPromise = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
      (resolve) => {
        child.once("exit", (code, signal) => resolve({ code, signal }));
      },
    );
    child.kill("SIGTERM");
    const exitResult = await exitPromise;
    expect(exitResult.code).toBe(0);
    expect(exitResult.signal).toBeNull();
  });

  it("wires SkillAgentProvider to plugin MCP mock across in-memory and HTTP transports", async () => {
    let step = 0;
    const llmServer = await startStubHttpServer(async (req, res) => {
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
    }, cleanups);

    const provider = new SkillAgentProvider({
      config: {
        apiBaseUrl: `${llmServer.baseUrl}/v1`,
        apiKey: "PLACEHOLDER_KEY",
        model: "stub-model",
        maxTurns: 4,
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
    cleanups.add(() => terminateChildProcess(child, 500));

    await waitForChildOutput(
      child,
      child.stderr,
      (buf) => buf.includes("listening on stdio"),
      "stdio startup",
    );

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

  it("propagates exitCode 1 for non-benign stdin, stdout, and stderr errors", async () => {
    for (const streamName of ["stdin", "stdout", "stderr"] as const) {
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

      const ioErr = Object.assign(new Error(`boom-${streamName}`), { code: "EIO" });
      if (streamName === "stdin") stdin.emit("error", ioErr);
      if (streamName === "stdout") stdout.emit("error", ioErr);
      if (streamName === "stderr") stderr.emit("error", ioErr);

      await stdioSrv.waitForShutdown();
      expect(reasons).toEqual([{ reason: `${streamName}-error`, exitCode: 1 }]);
    }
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
    cleanups.add(() => terminateChildProcess(child, 50));

    await waitForChildOutput(child, child.stdout, (buf) => buf.includes("ready"), "child ready");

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
    cleanups.add(() => terminateChildProcess(child, 50));

    await waitForChildOutput(child, child.stdout, (buf) => buf.includes("ready"), "child ready");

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

    const out = await waitForChildOutput(
      leader,
      leader.stdout,
      (buf) => {
        const line = buf.trim().split("\n").pop();
        return Boolean(line?.startsWith("{") && line.endsWith("}"));
      },
      "descendant pid",
    );
    const descPid = (JSON.parse(out.trim().split("\n").pop()!) as { descPid: number }).descPid;

    cleanups.add(async () => {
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
    cleanups.add(() => session.close());

    const pendingCall = session.client.callTool({ name: "list_containers", arguments: {} });
    await vi.waitFor(() => {
      expect(session.callCounts.get("list_containers")).toBe(1);
    });
    await Promise.all([session.close(), session.close()]);

    await expect(pendingCall).rejects.toThrow();
  });

  it("rejects listen failures, returns JSON-RPC ParseError on bad JSON, and closes HTTP idempotently", async () => {
    const blocker = await startStubHttpServer((_req, res) => {
      res.writeHead(200).end();
    }, cleanups);

    await expect(startHttpMcpServer({ port: blocker.port })).rejects.toThrow(/EADDRINUSE/i);

    const srv = await startHttpMcpServer({
      fixtureName: "baseline",
      authToken: "PLACEHOLDER_TEST_TOKEN",
    });
    cleanups.add(() => srv.close());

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
    vi.useFakeTimers();
    try {
      const shutdown = createShutdownController(
        () => new Promise(() => {}),
        { timeoutMs: 2000 },
      );
      let settled = false;
      const pending = shutdown("hang-test", 0).then((res: unknown) => {
        settled = true;
        return res;
      });

      await vi.advanceTimersByTimeAsync(1999);
      expect(settled).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      await expect(pending).resolves.toEqual({ reason: "hang-test", exitCode: 0 });
      expect(settled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
