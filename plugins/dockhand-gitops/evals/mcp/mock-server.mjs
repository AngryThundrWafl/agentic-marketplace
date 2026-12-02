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
const ajv = new Ajv({ allErrors: true, strict: false });

/**
 * Load a named JSON fixture from `fixtures/` with path containment and single-level `extends`.
 */
export function loadFixture(fixtureName = "baseline") {
  const fileName = fixtureName.endsWith(".json") ? fixtureName : `${fixtureName}.json`;
  const resolved = path.resolve(FIXTURES_DIR, fileName);
  const rel = path.relative(FIXTURES_DIR, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Fixture path escapes fixtures directory: ${fixtureName}`);
  }
  const raw = JSON.parse(fs.readFileSync(resolved, "utf8"));
  if (!raw.extends) {
    return raw;
  }
  const base = loadFixture(raw.extends);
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
    if (requested && details[requested]) {
      return details[requested];
    }
    return details.api ?? Object.values(details)[0] ?? { error: "Container not found" };
  }

  if (behavior?.kind === "lifecycle") {
    const targetName = args?.container;
    const container = (state.containers ?? []).find((c) => c.name === targetName || c.id === targetName);
    if (container && behavior.targetState) {
      container.state = behavior.targetState;
      if (state.inspectDetails?.[container.name]?.State) {
        state.inspectDetails[container.name].State.Status = behavior.targetState;
      }
    }
    return {
      executed: true,
      action: name,
      args,
      resultingState: container?.state ?? behavior.targetState ?? "unknown",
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

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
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
      await new Promise((resolve) => setTimeout(resolve, behavior.delayMs));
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

  return {
    client,
    server,
    state,
    callCounts,
    fixture,
    async close() {
      await client.close();
      await server.close();
    },
  };
}

/**
 * Start a loopback-only Streamable HTTP MCP server for CLI/HTTP integration testing.
 */
export async function startHttpMcpServer({
  fixtureName = "baseline",
  host = "127.0.0.1",
  port = 0,
  authToken = "PLACEHOLDER_EVAL_TOKEN",
} = {}) {
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new Error(`Mock MCP HTTP server must bind a loopback host, got: ${host}`);
  }

  let currentFixture = loadFixture(fixtureName);
  let active = createMockMcpServer(currentFixture);

  const httpServer = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? "/", `http://${host}`);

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
    const body = chunks.length > 0 ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : undefined;

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on("close", () => {
      transport.close().catch(() => {});
    });
    await active.server.connect(transport);
    await transport.handleRequest(req, res, body);
  });

  await new Promise((resolve) => httpServer.listen(port, host, resolve));
  const address = httpServer.address();
  const boundPort = typeof address === "object" && address ? address.port : port;
  const url = `http://${host}:${boundPort}/mcp`;

  return {
    url,
    getState: () => active.state,
    getCallCounts: () => active.callCounts,
    async close() {
      await active.server.close();
      await new Promise((resolve, reject) =>
        httpServer.close((err) => (err ? reject(err) : resolve())),
      );
    },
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
  if (args.includes("--stdio")) {
    const { server } = createMockMcpServer(fixtureName);
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error(`Mock Dockhand MCP server (${fixtureName}) listening on stdio`);
  } else {
    const port = Number(getArg("--port", "0"));
    const authToken = getArg("--token", "PLACEHOLDER_EVAL_TOKEN");
    const srv = await startHttpMcpServer({ fixtureName, port, authToken });
    console.error(`Mock Dockhand MCP server (${fixtureName}) listening at ${srv.url}`);
  }
}
