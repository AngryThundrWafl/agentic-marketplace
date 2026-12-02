import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
// @ts-expect-error -- untyped ESM module
import SkillAgentProvider from "../../evals/skill-agent-provider.mjs";
import {
  createInMemoryMcpSession,
  loadFixture,
  startHttpMcpServer,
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
});
