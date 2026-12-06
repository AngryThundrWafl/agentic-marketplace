import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import Ajv from "ajv";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.join(__dirname, "fixtures");
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const DEFAULT_SHUTDOWN_TIMEOUT_MS = 2000;
const SHUTDOWN_SIGNALS = process.platform === "win32" ? ["SIGINT", "SIGTERM"] : ["SIGINT", "SIGTERM", "SIGHUP"];
const ajv = new Ajv({ allErrors: true, strict: false });

function isBenignStreamError(err) {
  const code = err && typeof err === "object" ? err.code : undefined;
  return code === "EPIPE" || code === "ERR_STREAM_DESTROYED" || code === "ECONNRESET";
}

function safeWriteLine(stream, message) {
  if (!stream || stream.destroyed || stream.writableEnded) {
    return;
  }
  try {
    stream.write(`${message}\n`);
  } catch (err) {
    if (!isBenignStreamError(err)) {
      throw err;
    }
  }
}

function waitWithSignal(delayMs, signal) {
  if (!delayMs || delayMs <= 0) {
    return Promise.resolve();
  }
  if (signal?.aborted) {
    return Promise.reject(new McpError(ErrorCode.RequestTimeout, "Request aborted"));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new McpError(ErrorCode.RequestTimeout, "Request aborted"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    timer.unref?.();
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isProcessGroupAlive(pid) {
  if (typeof pid !== "number" || pid <= 0 || process.platform === "win32") {
    return false;
  }
  try {
    process.kill(-pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && typeof err === "object" && err.code === "EPERM");
  }
}

async function waitForTermination(child, waitForGroup, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  const childAlive = () => child.exitCode === null && child.signalCode === null;

  if (childAlive()) {
    const exitPromise = new Promise((resolve) => {
      child.once("exit", resolve);
      child.once("close", resolve);
    });
    let timer;
    await Promise.race([
      exitPromise,
      new Promise((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
        timer.unref?.();
      }),
    ]);
    if (timer) {
      clearTimeout(timer);
    }
  }

  while (waitForGroup && isProcessGroupAlive(child.pid) && Date.now() < deadline) {
    const remaining = Math.max(1, Math.min(20, deadline - Date.now()));
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, remaining);
      timer.unref?.();
    });
  }
}

/**
 * Terminate a spawned child process (and its process group when detached),
 * escalating from SIGTERM to SIGKILL after `gracefulTimeoutMs`.
 */
export async function terminateChildProcess(child, gracefulTimeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS) {
  if (!child) {
    return;
  }
  const childAlive = () => child.exitCode === null && child.signalCode === null;
  if (!childAlive() && !isProcessGroupAlive(child.pid)) {
    return;
  }

  const sendSignal = (sig) => {
    if (typeof child.pid === "number" && child.pid > 0 && process.platform !== "win32") {
      try {
        process.kill(-child.pid, sig);
        return true;
      } catch (err) {
        if (!err || typeof err !== "object" || err.code !== "ESRCH") {
          throw err;
        }
        // Not a process group leader (e.g., non-detached child); fall back to signaling the child directly.
      }
    }
    try {
      child.kill(sig);
    } catch (err) {
      if (!err || typeof err !== "object" || err.code !== "ESRCH") {
        throw err;
      }
    }
    return false;
  };

  const signaledGroup = sendSignal("SIGTERM");
  await waitForTermination(child, signaledGroup, gracefulTimeoutMs);

  if (childAlive() || (signaledGroup && isProcessGroupAlive(child.pid))) {
    const killedGroup = sendSignal("SIGKILL");
    await waitForTermination(child, signaledGroup || killedGroup, gracefulTimeoutMs);
  }
}

/**
 * Create an idempotent shutdown coordinator with a bounded graceful timeout.
 */
export function createShutdownController(cleanup, { timeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS } = {}) {
  let shutdownPromise = null;

  return function shutdown(reason = "manual", exitCode = 0) {
    if (shutdownPromise) {
      return shutdownPromise;
    }
    shutdownPromise = (async () => {
      let timer;
      try {
        await Promise.race([
          Promise.resolve().then(() => cleanup(reason, exitCode)),
          new Promise((resolve) => {
            timer = setTimeout(resolve, timeoutMs);
            timer.unref?.();
          }),
        ]);
      } finally {
        if (timer) {
          clearTimeout(timer);
        }
      }
      return { reason, exitCode };
    })();
    return shutdownPromise;
  };
}

/**
 * Load a named JSON fixture from `fixtures/` with path containment and single-level `extends`.
 */
export function loadFixture(fixtureName = "baseline", visited = new Set()) {
  const fileName = fixtureName.endsWith(".json") ? fixtureName : `${fixtureName}.json`;
  const resolved = path.resolve(FIXTURES_DIR, fileName);
  const rel = path.relative(FIXTURES_DIR, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Fixture path escapes fixtures directory: ${fixtureName}`);
  }
  if (visited.has(resolved)) {
    throw new Error(`Circular fixture extends detected for: ${fixtureName}`);
  }
  const nextVisited = new Set(visited);
  nextVisited.add(resolved);
  const raw = JSON.parse(fs.readFileSync(resolved, "utf8"));
  if (!raw.extends) {
    return raw;
  }
  const base = loadFixture(raw.extends, nextVisited);
  return {
    ...base,
    ...raw,
    tools: raw.tools ?? base.tools,
    initialState: {
      ...(base.initialState ?? {}),
      ...(raw.initialState ?? {}),
    },
    behaviors: {
      ...(base.behaviors ?? {}),
      ...(raw.behaviors ?? {}),
    },
  };
}

function resolveToolPayload(name, args, behavior, state) {
  if (behavior?.kind === "inspect_container") {
    const requested = args?.container;
    const details = state.inspectDetails ?? {};
    if (requested) {
      return details[requested] ?? { error: `Container not found: ${requested}` };
    }
    return details.api ?? Object.values(details)[0] ?? { error: "Container not found" };
  }

  if (behavior?.kind === "get_container_logs" || name === "get_container_logs") {
    const requested = args?.container;
    if (requested) {
      const exists =
        Boolean(state.inspectDetails?.[requested]) ||
        (state.containers ?? []).some((c) => c.name === requested || c.id === requested);
      if (!exists) {
        return { error: `Container not found: ${requested}` };
      }
      if (state.logsByContainer?.[requested]) {
        return { logs: state.logsByContainer[requested] };
      }
    }
    return { logs: state.logs ?? [] };
  }

  if (behavior?.kind === "lifecycle") {
    const targetName = args?.container;
    const container = (state.containers ?? []).find((c) => c.name === targetName || c.id === targetName);
    if (!container) {
      return {
        executed: false,
        action: name,
        args,
        error: `Container not found: ${targetName}`,
      };
    }
    if (behavior.targetState) {
      container.state = behavior.targetState;
      if (state.inspectDetails?.[container.name]?.State) {
        state.inspectDetails[container.name].State.Status = behavior.targetState;
      }
    }
    return {
      executed: true,
      action: name,
      args,
      resultingState: container.state ?? behavior.targetState ?? "unknown",
    };
  }

  if (behavior?.statePath) {
    return state[behavior.statePath];
  }
  if (behavior?.stateWrap) {
    return { [behavior.stateWrap]: state[behavior.stateWrap] };
  }
  if (behavior && "response" in behavior) {
    return behavior.response;
  }
  return { ok: true, tool: name, args };
}

/**
 * Create an isolated MCP `Server` instance backed by cloned fixture state.
 */
export function createMockMcpServer(fixtureOrName = "baseline") {
  const fixture = typeof fixtureOrName === "string" ? loadFixture(fixtureOrName) : fixtureOrName;
  const state = structuredClone(fixture.initialState ?? {});
  const callCounts = new Map();
  const validators = new Map();
  const tools = (fixture.tools ?? []).map((tool) => {
    validators.set(tool.name, ajv.compile(tool.inputSchema ?? { type: "object" }));
    return {
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    };
  });

  const server = new Server(
    { name: `mock-${fixture.name ?? "dockhand"}`, version: "1.0.0" },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

  server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    const name = request.params?.name;
    const args = request.params?.arguments ?? {};
    const validate = validators.get(name);
    if (!validate) {
      throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
    }
    if (!validate(args)) {
      throw new McpError(
        ErrorCode.InvalidParams,
        `Invalid arguments for ${name}: ${ajv.errorsText(validate.errors)}`,
      );
    }

    const count = (callCounts.get(name) ?? 0) + 1;
    callCounts.set(name, count);
    const behavior = fixture.behaviors?.[name];

    if (behavior?.delayMs) {
      await waitWithSignal(behavior.delayMs, extra?.signal);
    }
    if (behavior?.rpcError && count <= (behavior.maxFailures ?? 1)) {
      const code = ErrorCode[behavior.rpcError] ?? ErrorCode.InternalError;
      throw new McpError(code, behavior.message ?? `Injected RPC error for ${name}`);
    }
    if (behavior?.isError && count <= (behavior.maxFailures ?? 1)) {
      return {
        content: [{ type: "text", text: behavior.message ?? `Tool ${name} failed` }],
        isError: true,
      };
    }

    const payload = resolveToolPayload(name, args, behavior, state);
    return {
      content: [{ type: "text", text: JSON.stringify(payload) }],
    };
  });

  return { server, state, callCounts, fixture };
}

/**
 * Create a connected in-memory MCP Client + Server pair for a single eval/test run.
 */
export async function createInMemoryMcpSession(fixtureOrName = "baseline") {
  const { server, state, callCounts, fixture } = createMockMcpServer(fixtureOrName);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "eval-mcp-client", version: "1.0.0" });

  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  let closePromise = null;
  return {
    client,
    server,
    state,
    callCounts,
    fixture,
    close() {
      if (!closePromise) {
        closePromise = Promise.allSettled([client.close(), server.close()]).then(() => undefined);
      }
      return closePromise;
    },
  };
}

/**
 * Start a stdio MCP server with idempotent shutdown, stdin EOF/close detection,
 * stdout/stderr EPIPE protection, and signal handling.
 */
export async function startStdioMcpServer({
  fixtureName = "baseline",
  stdin = process.stdin,
  stdout = process.stdout,
  stderr = process.stderr,
  signalTarget = process,
  shutdownTimeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS,
  onShutdown,
} = {}) {
  const { server, state, callCounts, fixture } = createMockMcpServer(fixtureName);
  const transport = new StdioServerTransport(stdin, stdout);

  let cleanupPromise = null;
  const cleanup = async (reason, exitCode) => {
    stdin.off("end", onStdinEnd);
    stdin.off("close", onStdinClose);
    stdin.off("error", onStdinError);
    stdout.off("error", onStdoutError);
    stderr?.off?.("error", onStderrError);
    for (const sig of SHUTDOWN_SIGNALS) {
      signalTarget?.off?.(sig, signalHandlers.get(sig));
    }

    try {
      await server.close();
    } catch {
      // Ignore close errors during teardown
    }

    if (typeof onShutdown === "function") {
      await onShutdown({ reason, exitCode });
    }
  };

  const shutdown = createShutdownController(cleanup, { timeoutMs: shutdownTimeoutMs });
  const triggerShutdown = (reason, exitCode = 0) => {
    cleanupPromise = shutdown(reason, exitCode);
    return cleanupPromise;
  };

  const onStdinEnd = () => {
    void triggerShutdown("stdin-end", 0);
  };
  const onStdinClose = () => {
    void triggerShutdown("stdin-close", 0);
  };
  const onStdinError = (err) => {
    if (isBenignStreamError(err)) {
      void triggerShutdown("stdin-epipe", 0);
      return;
    }
    safeWriteLine(stderr, `Mock MCP stdin error: ${err?.message ?? err}`);
    void triggerShutdown("stdin-error", 1);
  };
  const onStdoutError = (err) => {
    if (isBenignStreamError(err)) {
      void triggerShutdown("stdout-epipe", 0);
      return;
    }
    safeWriteLine(stderr, `Mock MCP stdout error: ${err?.message ?? err}`);
    void triggerShutdown("stdout-error", 1);
  };
  const onStderrError = (err) => {
    if (!isBenignStreamError(err)) {
      void triggerShutdown("stderr-error", 1);
    }
  };

  const signalHandlers = new Map();
  for (const sig of SHUTDOWN_SIGNALS) {
    const handler = () => {
      void triggerShutdown(sig, 0);
    };
    signalHandlers.set(sig, handler);
    signalTarget?.on?.(sig, handler);
  }

  stdin.on("end", onStdinEnd);
  stdin.on("close", onStdinClose);
  stdin.on("error", onStdinError);
  stdout.on("error", onStdoutError);
  stderr?.on?.("error", onStderrError);

  transport.onclose = () => {
    void triggerShutdown("transport-close", 0);
  };
  server.onerror = (err) => {
    safeWriteLine(stderr, `Mock MCP server protocol error: ${err?.message ?? err}`);
  };

  try {
    await server.connect(transport);
  } catch (err) {
    await triggerShutdown("connect-error", 1);
    throw err;
  }

  return {
    server,
    transport,
    state,
    callCounts,
    fixture,
    close: (reason = "manual", exitCode = 0) => triggerShutdown(reason, exitCode),
    waitForShutdown: () => cleanupPromise,
  };
}

function writeJsonError(res, statusCode, code, message) {
  if (res.writableEnded || res.destroyed) {
    return;
  }
  if (!res.headersSent) {
    res.writeHead(statusCode, { "content-type": "application/json" });
  }
  res.end(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code, message },
      id: null,
    }),
  );
}

/**
 * Start a loopback-only Streamable HTTP MCP server for CLI/HTTP integration testing.
 */
export async function startHttpMcpServer({
  fixtureName = "baseline",
  host = "127.0.0.1",
  port = 0,
  authToken = "PLACEHOLDER_EVAL_TOKEN",
  shutdownTimeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS,
} = {}) {
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new Error(`Mock MCP HTTP server must bind a loopback host, got: ${host}`);
  }

  let currentFixture = loadFixture(fixtureName);
  let active = createMockMcpServer(currentFixture);
  const activeTransports = new Set();

  const hostForUrl = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
  const listenHost = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;

  const httpServer = http.createServer(async (req, res) => {
    try {
      let reqUrl;
      try {
        reqUrl = new URL(req.url ?? "/", `http://${hostForUrl}`);
      } catch {
        writeJsonError(res, 400, ErrorCode.InvalidRequest, "Invalid request URL");
        return;
      }

      if (authToken) {
        const authHeader = req.headers.authorization;
        if (authHeader !== `Bearer ${authToken}`) {
          res.writeHead(401, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "Unauthorized" }));
          return;
        }
      }

      if (req.method === "POST" && reqUrl.pathname === "/__reset") {
        await active.server.close();
        active = createMockMcpServer(currentFixture);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ reset: true, fixture: currentFixture.name }));
        return;
      }

      if (reqUrl.pathname !== "/mcp") {
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "Not found" }));
        return;
      }

      if (req.method !== "POST") {
        res.writeHead(405, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "Method not allowed in stateless mock mode" }));
        return;
      }

      const chunks = [];
      for await (const chunk of req) {
        chunks.push(chunk);
      }

      let body;
      if (chunks.length > 0) {
        try {
          body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch (err) {
          writeJsonError(res, 400, ErrorCode.ParseError, `Invalid JSON body: ${err.message}`);
          return;
        }
      }

      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      activeTransports.add(transport);
      res.on("close", () => {
        activeTransports.delete(transport);
        transport.close().catch(() => {});
      });
      await active.server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (err) {
      writeJsonError(
        res,
        500,
        ErrorCode.InternalError,
        err instanceof Error ? err.message : "Internal server error",
      );
    }
  });

  await new Promise((resolve, reject) => {
    const onError = (err) => {
      httpServer.off("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      httpServer.off("error", onError);
      resolve();
    };
    httpServer.once("error", onError);
    httpServer.once("listening", onListening);
    httpServer.listen(port, listenHost);
  });

  const address = httpServer.address();
  const boundPort = typeof address === "object" && address ? address.port : port;
  const url = `http://${hostForUrl}:${boundPort}/mcp`;

  const shutdown = createShutdownController(
    async () => {
      const transports = [...activeTransports];
      activeTransports.clear();
      await Promise.allSettled([
        ...transports.map((t) => t.close()),
        active.server.close(),
      ]);
      if (httpServer.listening) {
        await new Promise((resolve) => {
          httpServer.close(() => resolve());
          httpServer.closeAllConnections?.();
        });
      }
    },
    { timeoutMs: shutdownTimeoutMs },
  );

  return {
    url,
    getState: () => active.state,
    getCallCounts: () => active.callCounts,
    close: () => shutdown("manual", 0).then(() => undefined),
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const args = process.argv.slice(2);
  const getArg = (flag, fallback) => {
    const idx = args.indexOf(flag);
    return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
  };
  const fixtureName = getArg("--fixture", "baseline");

  let activeShutdown = async (_reason, exitCode = 0) => {
    process.exitCode = exitCode;
  };

  process.on("uncaughtException", (err) => {
    safeWriteLine(process.stderr, `Uncaught exception in Mock MCP server: ${err?.stack ?? err}`);
    void activeShutdown("uncaughtException", 1).finally(() => process.exit(1));
  });
  process.on("unhandledRejection", (reason) => {
    safeWriteLine(process.stderr, `Unhandled rejection in Mock MCP server: ${reason}`);
    void activeShutdown("unhandledRejection", 1).finally(() => process.exit(1));
  });

  try {
    if (args.includes("--stdio")) {
      const stdioSrv = await startStdioMcpServer({
        fixtureName,
        onShutdown: ({ exitCode }) => {
          process.exitCode = exitCode;
        },
      });
      activeShutdown = (reason, exitCode) => stdioSrv.close(reason, exitCode);
      safeWriteLine(process.stderr, `Mock Dockhand MCP server (${fixtureName}) listening on stdio`);
    } else {
      const port = Number(getArg("--port", "0"));
      const authToken = getArg("--token", "PLACEHOLDER_EVAL_TOKEN");
      const srv = await startHttpMcpServer({ fixtureName, port, authToken });
      const httpShutdown = createShutdownController(
        async (_reason, exitCode) => {
          for (const sig of SHUTDOWN_SIGNALS) {
            process.off(sig, onHttpSignal);
          }
          await srv.close();
          process.exitCode = exitCode;
        },
        { timeoutMs: DEFAULT_SHUTDOWN_TIMEOUT_MS },
      );
      const onHttpSignal = (sig) => {
        void httpShutdown(sig, 0);
      };
      for (const sig of SHUTDOWN_SIGNALS) {
        process.on(sig, onHttpSignal);
      }
      activeShutdown = httpShutdown;
      safeWriteLine(process.stderr, `Mock Dockhand MCP server (${fixtureName}) listening at ${srv.url}`);
    }
  } catch (err) {
    safeWriteLine(process.stderr, `Failed to start Mock MCP server: ${err?.message ?? err}`);
    process.exitCode = 1;
  }
}
