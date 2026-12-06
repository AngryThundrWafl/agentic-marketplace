import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error -- untyped ESM module
import SkillAgentProvider, { readContainedSkillFile } from "../../evals/skill-agent-provider.mjs";
// @ts-expect-error -- untyped ESM module
import OpenAIGraderProvider from "../../evals/openai-grader-provider.mjs";
import {
  callChatCompletions,
  expandEnvVars,
  normalizeBaseUrl,
  resolveOpenAIConfig,
  resolveOpenAIConfigAsync,
// @ts-expect-error -- untyped ESM module
} from "../../evals/openai-client.mjs";
import {
  getTransport,
  resolveProviderName,
  runStatelessTurnLoop,
// @ts-expect-error -- untyped ESM module
} from "../../evals/transports/index.mjs";
// @ts-expect-error -- untyped ESM module
import { openaiTransport } from "../../evals/transports/openai.mjs";
// @ts-expect-error -- untyped ESM module
import { anthropicTransport, resolveAnthropicConfig } from "../../evals/transports/anthropic.mjs";
import {
  copilotTransport,
  DEFAULT_COPILOT_EVAL_MODEL,
  resolveCopilotConfig,
// @ts-expect-error -- untyped ESM module
} from "../../evals/transports/copilot.mjs";
import {
  createCleanupTracker,
  EVAL_ENV_KEYS,
  snapshotAndClearEvalEnv,
  startStubHttpServer,
} from "./eval-test-helpers.ts";

const ALL_EVAL_ENV_KEYS = [
  ...EVAL_ENV_KEYS,
  "OPENAI_GRADER_MODEL",
  "ANTHROPIC_GRADER_MODEL",
  "ANTHROPIC_MAX_TOKENS",
  "ANTHROPIC_TIMEOUT_MS",
  "COPILOT_CLI_PATH",
  "COPILOT_TIMEOUT_MS",
  "TEST_EXPAND_VAR",
] as const;

const cleanups = createCleanupTracker();

beforeEach(() => {
  cleanups.add(snapshotAndClearEvalEnv(ALL_EVAL_ENV_KEYS));
});

afterEach(async () => {
  await cleanups.runAll();
});

describe("eval transports", () => {
  it("normalizes provider names, looks up transports, and rejects unknown providers", () => {
    expect(resolveProviderName({})).toBe("openai");
    expect(resolveProviderName({ provider: "claude" })).toBe("anthropic");
    expect(resolveProviderName({ provider: "github-copilot" })).toBe("copilot");
    expect(resolveProviderName({ provider: "local" })).toBe("openai");
    expect(() => resolveProviderName({ provider: "unknown-vendor" })).toThrow(
      /Unsupported eval provider/i,
    );

    expect(getTransport("openai")).toBe(openaiTransport);
    expect(getTransport("anthropic")).toBe(anthropicTransport);
    expect(getTransport("copilot")).toBe(copilotTransport);
    expect(() => getTransport("unknown")).toThrow(/Unknown transport/i);
  });

  it("runs OpenAI Chat Completions agent loop and grader HTTP protocol", async () => {
    let step = 0;
    const seenUrls: Array<string | undefined> = [];
    const seenHeaders: Array<Record<string, string | string[] | undefined>> = [];
    const seenBodies: Array<Record<string, unknown>> = [];

    const stub = await startStubHttpServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.from(chunk));
      }
      seenUrls.push(req.url);
      seenHeaders.push(req.headers);
      seenBodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      step += 1;

      res.writeHead(200, { "content-type": "application/json" });
      if (step === 1) {
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: "assistant",
                  content: null,
                  tool_calls: [
                    {
                      id: "call_read_1",
                      type: "function",
                      function: {
                        name: "read_skill_file",
                        arguments: JSON.stringify({ path: "references/tools-and-guardrails.md" }),
                      },
                    },
                    {
                      id: "call_inspect_2",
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
            usage: { prompt_tokens: 110, completion_tokens: 20, total_tokens: 130 },
          }),
        );
        return;
      }

      if (step === 2) {
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: "assistant",
                  content: "Inspected api container via OpenAI transport.",
                },
              },
            ],
            usage: { prompt_tokens: 140, completion_tokens: 15, total_tokens: 155 },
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
                content: '{"pass": true, "score": 1, "reason": "ok"}',
              },
            },
          ],
          usage: { prompt_tokens: 30, completion_tokens: 10, total_tokens: 40 },
        }),
      );
    }, cleanups);

    const agent = new SkillAgentProvider({
      config: {
        provider: "openai",
        apiBaseUrl: `${stub.baseUrl}/v1`,
        apiKey: "PLACEHOLDER_OPENAI_KEY",
        model: "gpt-stub",
      },
    });

    const res = await agent.callApi("Inspect api", {
      vars: {
        plugin: "dockhand-gitops",
        skill: "dockhand-gitops",
        mcpFixture: "baseline",
      },
    });

    expect(res.error).toBeUndefined();
    expect(res.output).toBe("Inspected api container via OpenAI transport.");
    expect(res.metadata.provider).toBe("openai");
    expect(res.metadata.model).toBe("gpt-stub");
    expect(res.metadata.turns).toBe(2);
    expect(res.metadata.filesRead).toEqual(["references/tools-and-guardrails.md"]);
    expect(res.metadata.toolCalls).toHaveLength(2);
    expect(res.tokenUsage).toEqual({ prompt: 250, completion: 35, total: 285 });

    expect(seenUrls).toEqual(["/v1/chat/completions", "/v1/chat/completions"]);
    expect(seenHeaders[0]!.authorization).toBe("Bearer PLACEHOLDER_OPENAI_KEY");
    expect(seenBodies[0]!.tool_choice).toBe("auto");
    expect(Array.isArray(seenBodies[0]!.tools)).toBe(true);
    expect((seenBodies[0]!.tools as unknown[]).length).toBeGreaterThan(1);

    const secondMessages = seenBodies[1]!.messages as Array<{
      role: string;
      tool_call_id?: string;
      content?: string;
    }>;
    const toolMessages = secondMessages.filter((m) => m.role === "tool");
    expect(toolMessages).toHaveLength(2);
    expect(toolMessages.map((m) => m.tool_call_id)).toEqual(["call_read_1", "call_inspect_2"]);
    expect(JSON.parse(toolMessages[1]!.content!)).toMatchObject({ name: "api" });

    const grader = new OpenAIGraderProvider({
      config: {
        provider: "openai",
        apiBaseUrl: `${stub.baseUrl}/v1`,
        apiKey: "PLACEHOLDER_OPENAI_KEY",
        model: "gpt-stub",
      },
    });
    const gradeRes = await grader.callApi("Grade this output");
    expect(gradeRes.output).toContain('"pass": true');
    expect(gradeRes.tokenUsage).toEqual({ prompt: 30, completion: 10, total: 40 });
    expect(seenUrls[2]).toBe("/v1/chat/completions");
    expect(seenHeaders[2]!.authorization).toBe("Bearer PLACEHOLDER_OPENAI_KEY");
    expect(seenBodies[2]!.tools).toBeUndefined();
    expect(seenBodies[2]!.tool_choice).toBeUndefined();
  });

  it("handles openai-client helpers, OMLX precedence, /models discovery + eviction, unset custom endpoints, and API errors", async () => {
    process.env.TEST_EXPAND_VAR = "expanded-value";
    expect(expandEnvVars("prefix-${TEST_EXPAND_VAR}-${MISSING_EXPAND_VAR}")).toBe("prefix-expanded-value-");

    expect(normalizeBaseUrl("api.example.com")).toBe("https://api.example.com/v1");
    expect(normalizeBaseUrl("http://127.0.0.1:8000/v1///")).toBe("http://127.0.0.1:8000/v1");
    expect(normalizeBaseUrl("http://127.0.0.1:8000/")).toBe("http://127.0.0.1:8000/v1");

    process.env.OMLX_URL = "http://127.0.0.1:9999";
    process.env.OMLX_API_KEY = "omlx-secret";
    process.env.OMLX_MODEL = "omlx-qwen";
    const omlxCfg = resolveOpenAIConfig();
    expect(omlxCfg.baseUrl).toBe("http://127.0.0.1:9999/v1");
    expect(omlxCfg.apiKey).toBe("omlx-secret");
    expect(omlxCfg.model).toBe("omlx-qwen");

    process.env.OPENAI_BASE_URL = "http://127.0.0.1:8888";
    process.env.EVAL_MODEL = "eval-model";
    const openaiOverOmlx = resolveOpenAIConfig();
    expect(openaiOverOmlx.baseUrl).toBe("http://127.0.0.1:8888/v1");
    expect(openaiOverOmlx.apiKey).toBe("");
    expect(openaiOverOmlx.model).toBe("eval-model");

    // Unset ${VAR} custom endpoint must NOT count as active custom endpoint
    delete process.env.OPENAI_BASE_URL;
    delete process.env.OMLX_URL;
    delete process.env.EVAL_MODEL;
    delete process.env.OMLX_MODEL;
    await expect(
      resolveOpenAIConfigAsync({ apiBaseUrl: "${UNSET_CUSTOM_URL}" }),
    ).rejects.toThrow(/Missing model: set OPENAI_MODEL/i);

    // /models discovery caching and failure eviction
    let failNextModels = true;
    let modelsHits = 0;
    const modelsStub = await startStubHttpServer((req, res) => {
      if (req.url === "/v1/models") {
        modelsHits += 1;
        if (failNextModels) {
          failNextModels = false;
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "temporary failure" }));
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ data: [{ id: "discovered-model-v1" }] }));
        return;
      }
      res.writeHead(404).end();
    }, cleanups);

    // First attempt fails -> promise evicted from cache
    await expect(
      resolveOpenAIConfigAsync({ apiBaseUrl: modelsStub.baseUrl, apiKey: "k" }),
    ).rejects.toThrow(/failed to discover/i);
    expect(modelsHits).toBe(1);

    // Second attempt retries and succeeds, third attempt uses cached promise
    const discovered1 = await resolveOpenAIConfigAsync({ apiBaseUrl: modelsStub.baseUrl, apiKey: "k" });
    const discovered2 = await resolveOpenAIConfigAsync({ apiBaseUrl: modelsStub.baseUrl, apiKey: "k" });
    expect(discovered1.model).toBe("discovered-model-v1");
    expect(discovered2.model).toBe("discovered-model-v1");
    expect(modelsHits).toBe(2);

    // callChatCompletions error modes
    let errorMode: "http502" | "badJson" | "noChoices" = "http502";
    const errStub = await startStubHttpServer((_req, res) => {
      if (errorMode === "http502") {
        res.writeHead(502, { "content-type": "text/plain" });
        res.end("upstream error");
        return;
      }
      if (errorMode === "badJson") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end("{broken-json");
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [] }));
    }, cleanups);

    await expect(
      callChatCompletions({
        baseUrl: `${errStub.baseUrl}/v1`,
        model: "m",
        messages: [{ role: "user", content: "hi" }],
      }),
    ).rejects.toThrow(/OpenAI-compatible API error \(502\)/);

    errorMode = "badJson";
    await expect(
      callChatCompletions({
        baseUrl: `${errStub.baseUrl}/v1`,
        model: "m",
        messages: [{ role: "user", content: "hi" }],
      }),
    ).rejects.toThrow(/Invalid JSON/);

    errorMode = "noChoices";
    await expect(
      callChatCompletions({
        baseUrl: `${errStub.baseUrl}/v1`,
        model: "m",
        messages: [{ role: "user", content: "hi" }],
      }),
    ).rejects.toThrow(/Missing choices\[0\]\.message/);
  });

  it("handles openaiTransport.completeText array prompts and malformed tool JSON arguments", async () => {
    const seenMessages: Array<unknown> = [];
    let turn = 0;

    const stub = await startStubHttpServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.from(chunk));
      }
      const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { messages: unknown };
      seenMessages.push(parsed.messages);
      turn += 1;

      res.writeHead(200, { "content-type": "application/json" });
      if (turn === 1) {
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: "assistant",
                  content: null,
                  tool_calls: [
                    {
                      id: "bad_json_call",
                      type: "function",
                      function: { name: "echo_tool", arguments: "{not-valid-json" },
                    },
                  ],
                },
              },
            ],
            usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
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
                content: "Completed after malformed args.",
              },
            },
          ],
          usage: { prompt_tokens: 6, completion_tokens: 3, total_tokens: 9 },
        }),
      );
    }, cleanups);

    const capturedToolArgs: Array<Record<string, unknown>> = [];
    const loopRes = await openaiTransport.runAgentLoop({
      config: { apiBaseUrl: `${stub.baseUrl}/v1`, apiKey: "k", model: "m" },
      systemPrompt: "sys",
      userPrompt: "usr",
      tools: [{ name: "echo_tool", description: "echo", parameters: { type: "object" } }],
      executeTool: async (_name: string, args: Record<string, unknown>) => {
        capturedToolArgs.push(args);
        return { ok: true };
      },
      maxTurns: 4,
    });
    expect(loopRes.completed).toBe(true);
    expect(loopRes.output).toBe("Completed after malformed args.");
    expect(capturedToolArgs).toEqual([{ raw: "{not-valid-json" }]);

    const textRes = await openaiTransport.completeText({
      config: { apiBaseUrl: `${stub.baseUrl}/v1`, apiKey: "k", model: "m" },
      prompt: [
        { role: "system", content: "You are a grader" },
        { role: "user", content: "Score this" },
      ],
    });
    expect(textRes.output).toBe("Completed after malformed args.");
    expect(seenMessages[2]).toEqual([
      { role: "system", content: "You are a grader" },
      { role: "user", content: "Score this" },
    ]);
  });

  it("handles SkillAgentProvider error, maxTurns, NaN EVAL_MAX_TURNS, traversal, unknown-tool, and finally-cleanup paths", async () => {
    const provider = new SkillAgentProvider({
      config: { apiBaseUrl: "http://127.0.0.1:1/v1", apiKey: "k", model: "m" },
    });

    await expect(provider.callApi("hi", { vars: { plugin: "dockhand-gitops" } })).rejects.toThrow(
      /Test vars must specify both/i,
    );
    await expect(provider.callApi("hi", { vars: { skill: "dockhand-gitops" } })).rejects.toThrow(
      /Test vars must specify both/i,
    );

    await expect(
      provider.callApi("hi", {
        vars: {
          plugin: "dockhand-gitops",
          skill: "dockhand-gitops",
          mcpServer: "../../package.json",
        },
      }),
    ).rejects.toThrow(/Path escapes directory/i);

    await expect(
      provider.callApi("hi", {
        vars: {
          plugin: "dockhand-gitops",
          skill: "dockhand-gitops",
          mcpServer: "/etc/passwd",
        },
      }),
    ).rejects.toThrow(/Invalid relative path/i);

    let mode: "loop" | "empty" | "unknownTool" | "http500" = "loop";
    const llmStub = await startStubHttpServer(async (req, res) => {
      for await (const _ of req) {
        // drain
      }
      if (mode === "http500") {
        res.writeHead(500, { "content-type": "text/plain" });
        res.end("boom");
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      if (mode === "loop") {
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: "assistant",
                  content: null,
                  tool_calls: [
                    {
                      id: "call_1",
                      type: "function",
                      function: {
                        name: "read_skill_file",
                        arguments: JSON.stringify({ path: "references/checklist.md" }),
                      },
                    },
                  ],
                },
              },
            ],
            usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 },
          }),
        );
        return;
      }
      if (mode === "empty") {
        res.end(
          JSON.stringify({
            choices: [{ message: { role: "assistant", content: "   " } }],
            usage: { prompt_tokens: 5, completion_tokens: 1, total_tokens: 6 },
          }),
        );
        return;
      }
      mode = "empty";
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                role: "assistant",
                content: null,
                tool_calls: [
                  {
                    id: "call_unknown",
                    type: "function",
                    function: { name: "nonexistent_tool", arguments: "{}" },
                  },
                ],
              },
            },
          ],
          usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 },
        }),
      );
    }, cleanups);

    const defaultProvider = new SkillAgentProvider({
      config: {
        apiBaseUrl: `${llmStub.baseUrl}/v1`,
        apiKey: "k",
        model: "m",
      },
    });

    process.env.EVAL_MAX_TURNS = "not-a-number";
    const nanTurnsRes = await defaultProvider.callApi("Audit", {
      vars: { plugin: "prompt-engineering", skill: "skill-creator" },
    });
    expect(nanTurnsRes.error).toMatch(/exhausted maxTurns \(6\)/i);
    expect(nanTurnsRes.metadata.turns).toBe(6);

    process.env.EVAL_MAX_TURNS = "0";
    const zeroTurnsRes = await defaultProvider.callApi("Audit", {
      vars: { plugin: "prompt-engineering", skill: "skill-creator" },
    });
    expect(zeroTurnsRes.error).toMatch(/exhausted maxTurns \(6\)/i);
    expect(zeroTurnsRes.metadata.turns).toBe(6);

    // Positive fractional budgets clamp to at least one turn instead of disabling the loop.
    process.env.EVAL_MAX_TURNS = "0.5";
    const fractionalTurnsRes = await defaultProvider.callApi("Audit", {
      vars: { plugin: "prompt-engineering", skill: "skill-creator" },
    });
    expect(fractionalTurnsRes.error).toMatch(/exhausted maxTurns \(1\)/i);
    expect(fractionalTurnsRes.metadata.turns).toBe(1);
    delete process.env.EVAL_MAX_TURNS;

    const limitedProvider = new SkillAgentProvider({
      config: {
        apiBaseUrl: `${llmStub.baseUrl}/v1`,
        apiKey: "k",
        model: "m",
        maxTurns: 2,
      },
    });

    const maxTurnsRes = await limitedProvider.callApi("Audit", {
      vars: { plugin: "prompt-engineering", skill: "skill-creator" },
    });
    expect(maxTurnsRes.error).toMatch(/exhausted maxTurns \(2\)/i);
    expect(maxTurnsRes.metadata.turns).toBe(2);

    mode = "empty";
    const emptyRes = await limitedProvider.callApi("Audit", {
      vars: { plugin: "prompt-engineering", skill: "skill-creator" },
    });
    expect(emptyRes.error).toMatch(/empty assistant response/i);

    mode = "unknownTool";
    const unknownToolRes = await limitedProvider.callApi("Audit", {
      vars: { plugin: "prompt-engineering", skill: "skill-creator" },
    });
    expect(unknownToolRes.metadata.toolCalls[0]).toMatchObject({
      name: "nonexistent_tool",
      isError: true,
      result: { error: "Unknown tool: nonexistent_tool" },
    });

    // Verify finally closes HTTP MCP session even when runAgentLoop rejects
    mode = "http500";
    await expect(
      limitedProvider.callApi("Inspect api", {
        vars: {
          plugin: "dockhand-gitops",
          skill: "dockhand-gitops",
          mcpFixture: "baseline",
          mcpTransport: "http",
        },
      }),
    ).rejects.toThrow(/OpenAI-compatible API error \(500\)/);

    // Direct runStatelessTurnLoop maxTurns exhaustion check
    const loopExhausted = await runStatelessTurnLoop({
      maxTurns: 2,
      executeTool: async () => ({ ok: true }),
      step: async () => ({
        text: "",
        toolCalls: [{ id: "1", name: "t", args: {} }],
        tokenUsage: { prompt: 3, completion: 2, total: 5 },
        appendToolResults: () => {},
      }),
    });
    expect(loopExhausted).toEqual({
      output: "",
      completed: false,
      turns: 2,
      tokenUsage: { prompt: 6, completion: 4, total: 10 },
    });
  });

  it("runs Anthropic Messages API tool_use/tool_result loop, grader, array prompts, and error guards", async () => {
    expect(() => resolveAnthropicConfig({})).toThrow(/Missing ANTHROPIC_API_KEY/i);
    expect(() => resolveAnthropicConfig({ apiKey: "k" })).toThrow(/Missing model/i);

    process.env.ANTHROPIC_MAX_TOKENS = "1024";
    process.env.ANTHROPIC_TIMEOUT_MS = "15000";
    const resolvedAnthropic = resolveAnthropicConfig({ apiKey: "k", model: "claude-test" });
    expect(resolvedAnthropic.maxTokens).toBe(1024);
    expect(resolvedAnthropic.timeoutMs).toBe(15000);

    let step = 0;
    let errorMode: "none" | "http400" | "badJson" | "loopForever" = "none";
    const seenHeaders: Array<Record<string, string | string[] | undefined>> = [];
    const seenBodies: Array<Record<string, unknown>> = [];

    const anthropicStub = await startStubHttpServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.from(chunk));
      }
      seenHeaders.push(req.headers);
      seenBodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      step += 1;

      if (errorMode === "http400") {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "bad request" }));
        return;
      }
      if (errorMode === "badJson") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end("{not-json");
        return;
      }

      res.writeHead(200, { "content-type": "application/json" });
      if (errorMode === "loopForever" || step === 1) {
        res.end(
          JSON.stringify({
            id: `msg_${step}`,
            type: "message",
            role: "assistant",
            stop_reason: "tool_use",
            content: [
              {
                type: "tool_use",
                id: "toolu_1",
                name: "read_skill_file",
                input: { path: "references/tools-and-guardrails.md" },
              },
              {
                type: "tool_use",
                id: "toolu_2",
                name: "inspect_container",
                input: { container: "api" },
              },
            ],
            usage: { input_tokens: 100, output_tokens: 25 },
          }),
        );
        return;
      }

      if (step === 2) {
        res.end(
          JSON.stringify({
            id: "msg_2",
            type: "message",
            role: "assistant",
            stop_reason: "end_turn",
            content: [{ type: "text", text: "Inspected api container via Anthropic." }],
            usage: { input_tokens: 150, output_tokens: 15 },
          }),
        );
        return;
      }

      res.end(
        JSON.stringify({
          id: "msg_3",
          type: "message",
          role: "assistant",
          stop_reason: "end_turn",
          content: [{ type: "text", text: '{"pass": true, "score": 1, "reason": "ok"}' }],
          usage: { input_tokens: 40, output_tokens: 10 },
        }),
      );
    }, cleanups);

    const agent = new SkillAgentProvider({
      config: {
        provider: "anthropic",
        apiBaseUrl: `${anthropicStub.baseUrl}/v1`,
        apiKey: "PLACEHOLDER_ANTHROPIC_KEY",
        model: "claude-haiku-4-5",
      },
    });

    const res = await agent.callApi("Inspect api", {
      vars: {
        plugin: "dockhand-gitops",
        skill: "dockhand-gitops",
        mcpFixture: "baseline",
      },
    });

    expect(res.error).toBeUndefined();
    expect(res.output).toContain("Inspected api container via Anthropic.");
    expect(res.metadata.provider).toBe("anthropic");
    expect(res.metadata.model).toBe("claude-haiku-4-5");
    expect(res.metadata.turns).toBe(2);
    expect(res.metadata.filesRead).toEqual(["references/tools-and-guardrails.md"]);
    expect(res.metadata.toolCalls).toHaveLength(2);
    expect(res.tokenUsage).toEqual({ prompt: 250, completion: 40, total: 290 });

    expect(seenHeaders[0]!["x-api-key"]).toBe("PLACEHOLDER_ANTHROPIC_KEY");
    expect(seenHeaders[0]!["anthropic-version"]).toBe("2023-06-01");
    expect((seenBodies[1]!.messages as Array<{ role: string }>)[2]!.role).toBe("user");

    const grader = new OpenAIGraderProvider({
      config: {
        provider: "anthropic",
        apiBaseUrl: `${anthropicStub.baseUrl}/v1`,
        apiKey: "PLACEHOLDER_ANTHROPIC_KEY",
        model: "claude-haiku-4-5",
      },
    });
    const gradeRes = await grader.callApi("Grade this output");
    expect(gradeRes.output).toContain('"pass": true');
    expect(gradeRes.tokenUsage).toEqual({ prompt: 40, completion: 10, total: 50 });

    // Array prompt extracts system message(s) and keeps user/assistant turns
    const arrayGrade = await anthropicTransport.completeText({
      config: {
        apiBaseUrl: `${anthropicStub.baseUrl}/v1`,
        apiKey: "PLACEHOLDER_ANTHROPIC_KEY",
        model: "claude-haiku-4-5",
      },
      prompt: [
        { role: "system", content: "System rule" },
        { role: "user", content: "Check" },
        { role: "assistant", content: "Ack" },
      ],
    });
    expect(arrayGrade.output).toContain('"pass": true');
    const lastSentBody = seenBodies[seenBodies.length - 1]!;
    expect(lastSentBody.system).toBe("System rule");
    expect(lastSentBody.messages).toEqual([
      { role: "user", content: "Check" },
      { role: "assistant", content: "Ack" },
    ]);

    errorMode = "loopForever";
    const exhausted = await anthropicTransport.runAgentLoop({
      config: {
        apiBaseUrl: `${anthropicStub.baseUrl}/v1`,
        apiKey: "PLACEHOLDER_ANTHROPIC_KEY",
        model: "claude-haiku-4-5",
      },
      systemPrompt: "sys",
      userPrompt: "usr",
      tools: [],
      executeTool: async () => ({ ok: true }),
      maxTurns: 2,
    });
    expect(exhausted.completed).toBe(false);
    expect(exhausted.turns).toBe(2);

    errorMode = "http400";
    await expect(grader.callApi("Grade")).rejects.toThrow(/Anthropic API error \(400\)/);

    errorMode = "badJson";
    await expect(grader.callApi("Grade")).rejects.toThrow(/Invalid JSON/);
  });

  it("runs Copilot SDK transport, defaults to claude-haiku-5.5, handles array prompts, and cleans up in finally", async () => {
    expect(DEFAULT_COPILOT_EVAL_MODEL).toBe("claude-haiku-5.5");
    expect(resolveCopilotConfig({}).model).toBe("claude-haiku-5.5");

    process.env.COPILOT_MODEL = "gpt-5-mini";
    process.env.COPILOT_CLI_PATH = "/usr/local/bin/copilot";
    process.env.COPILOT_TIMEOUT_MS = "45000";
    expect(resolveCopilotConfig({})).toEqual({
      model: "gpt-5-mini",
      cliPath: "/usr/local/bin/copilot",
      timeoutMs: 45000,
    });
    delete process.env.COPILOT_MODEL;
    delete process.env.COPILOT_CLI_PATH;
    delete process.env.COPILOT_TIMEOUT_MS;

    const capturedSessions: Array<Record<string, unknown>> = [];
    const capturedPrompts: string[] = [];

    const createMockClient = () => ({
      async start() {},
      async stop() {},
      async createSession(sessionConfig: Record<string, unknown>) {
        capturedSessions.push(sessionConfig);
        const listeners = new Map<string, Array<(event: unknown) => void>>();
        return {
          on(type: string, handler: (event: unknown) => void) {
            const list = listeners.get(type) ?? [];
            list.push(handler);
            listeners.set(type, list);
            return () => {};
          },
          async sendAndWait({ prompt }: { prompt: string }) {
            capturedPrompts.push(prompt);
            for (const fn of listeners.get("assistant.turn_start") ?? []) {
              fn({});
            }
            const tools =
              (sessionConfig.tools as Array<{
                name: string;
                handler?: (args: Record<string, unknown>) => Promise<unknown>;
              }>) ?? [];
            if (tools.length > 0) {
              const readTool = tools.find((t) => t.name === "read_skill_file");
              await readTool?.handler?.({ path: "references/tools-and-guardrails.md" });
              const inspectTool = tools.find((t) => t.name === "inspect_container");
              await inspectTool?.handler?.({ container: "api" });
              for (const fn of listeners.get("assistant.turn_start") ?? []) {
                fn({});
              }
            }
            for (const fn of listeners.get("assistant.usage") ?? []) {
              fn({ data: { inputTokens: 80, outputTokens: 20 } });
            }
            return {
              data: {
                content: tools.length > 0 ? `Copilot handled: ${prompt}` : '{"pass": true}',
              },
            };
          },
          async disconnect() {},
        };
      },
    });

    const agent = new SkillAgentProvider({
      config: {
        provider: "copilot",
        _createClient: createMockClient,
      },
    });

    const res = await agent.callApi("Inspect api", {
      vars: {
        plugin: "dockhand-gitops",
        skill: "dockhand-gitops",
        mcpFixture: "baseline",
      },
    });

    expect(res.error).toBeUndefined();
    expect(res.output).toBe("Copilot handled: Inspect api");
    expect(res.metadata.provider).toBe("copilot");
    expect(res.metadata.model).toBe("claude-haiku-5.5");
    expect(res.metadata.turns).toBe(2);
    expect(res.metadata.filesRead).toEqual(["references/tools-and-guardrails.md"]);
    expect(res.metadata.toolCalls.map((c: { name: string }) => c.name)).toEqual([
      "read_skill_file",
      "inspect_container",
    ]);
    expect(res.tokenUsage).toEqual({ prompt: 80, completion: 20, total: 100 });

    const agentSession = capturedSessions[0]!;
    expect(agentSession.model).toBe("claude-haiku-5.5");
    expect(agentSession.excludedTools).toEqual(["builtin:*"]);
    expect(agentSession.availableTools).toContain("read_skill_file");
    expect(agentSession.availableTools).toContain("inspect_container");
    expect((agentSession.systemMessage as { mode: string }).mode).toBe("replace");

    const grader = new OpenAIGraderProvider({
      config: {
        provider: "copilot",
        _createClient: createMockClient,
      },
    });
    const gradeRes = await grader.callApi("Grade this");
    expect(gradeRes.output).toBe('{"pass": true}');
    const graderSession = capturedSessions[1]!;
    expect(graderSession.model).toBe("claude-haiku-5.5");
    expect(graderSession.tools).toEqual([]);
    expect(graderSession.availableTools).toEqual([]);
    expect(graderSession.excludedTools).toEqual(["builtin:*"]);

    // Array prompt formatting in copilotTransport.completeText
    await copilotTransport.completeText({
      config: { _createClient: createMockClient },
      prompt: [
        { role: "system", content: "Grader instructions" },
        { role: "user", content: "Output text" },
      ],
    });
    expect(capturedSessions[2]!.systemMessage).toEqual({
      mode: "replace",
      content: "Grader instructions",
    });
    expect(capturedPrompts[2]).toBe("user: Output text");

    // Verify finally cleanup when sendAndWait throws
    let unsubCount = 0;
    let disconnectCount = 0;
    let stopCount = 0;
    await expect(
      copilotTransport.runAgentLoop({
        config: {
          _createClient: () => ({
            async start() {},
            async stop() {
              stopCount += 1;
            },
            async createSession() {
              return {
                on() {
                  return () => {
                    unsubCount += 1;
                  };
                },
                async sendAndWait() {
                  throw new Error("Copilot timeout");
                },
                async disconnect() {
                  disconnectCount += 1;
                },
              };
            },
          }),
        },
        systemPrompt: "sys",
        userPrompt: "usr",
        tools: [],
        executeTool: async () => ({}),
      }),
    ).rejects.toThrow(/Copilot timeout/);
    expect(unsubCount).toBe(2);
    expect(disconnectCount).toBe(1);
    expect(stopCount).toBe(1);
  });

  it("enforces skill containment, sibling references, and sharedReferences fallback", () => {
    const skillCreatorDir = path.resolve(
      "plugins/prompt-engineering/agent-plugin/skills/skill-creator",
    );
    const siblingRef = readContainedSkillFile(
      skillCreatorDir,
      "../prompt-creator/references/pack/gemini/core.md",
    );
    expect(siblingRef.error).toBeUndefined();
    expect(siblingRef.content).toContain("Gemini 4");

    const escapedPluginJson = readContainedSkillFile(skillCreatorDir, "../../plugin.json");
    expect(escapedPluginJson.content).toBeUndefined();
    expect(escapedPluginJson.error).toBeTruthy();

    const escapedMetaJson = readContainedSkillFile(skillCreatorDir, "../../../meta.json");
    expect(escapedMetaJson.content).toBeUndefined();
    expect(escapedMetaJson.error).toBeTruthy();

    const absoluteMeta = readContainedSkillFile(
      skillCreatorDir,
      path.resolve("plugins/prompt-engineering/meta.json"),
    );
    expect(absoluteMeta.content).toBeUndefined();
    expect(absoluteMeta.error).toMatch(/Invalid relative path/i);

    const emptyRel = readContainedSkillFile(skillCreatorDir, "");
    expect(emptyRel.content).toBeUndefined();
    expect(emptyRel.error).toMatch(/Invalid relative path/i);

    // sharedReferences fallback via temporary plugin fixture
    const tmpPluginDir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-shared-ref-"));
    cleanups.add(() => fs.rmSync(tmpPluginDir, { recursive: true, force: true }));

    const tmpSkillDir = path.join(tmpPluginDir, "agent-plugin", "skills", "demo-skill");
    const tmpSharedDir = path.join(tmpPluginDir, "shared", "common");
    fs.mkdirSync(tmpSkillDir, { recursive: true });
    fs.mkdirSync(tmpSharedDir, { recursive: true });
    fs.writeFileSync(path.join(tmpSharedDir, "shared-guide.md"), "# Shared Guide\nDetails.\n");
    fs.writeFileSync(path.join(tmpPluginDir, "secret.txt"), "top-secret");
    fs.writeFileSync(
      path.join(tmpPluginDir, "meta.json"),
      JSON.stringify({
        sharedReferences: [
          {
            source: "shared/common",
            targets: ["skills/demo-skill/references/shared"],
          },
        ],
      }),
    );

    const sharedHit = readContainedSkillFile(tmpSkillDir, "references/shared/shared-guide.md");
    expect(sharedHit.error).toBeUndefined();
    expect(sharedHit.content).toContain("# Shared Guide");

    const sharedEscape = readContainedSkillFile(tmpSkillDir, "references/shared/../../secret.txt");
    expect(sharedEscape.content).toBeUndefined();
    expect(sharedEscape.error).toMatch(/Path escapes directory/i);

    // Symlinks resolving outside the skill dir or sibling skills root must be rejected
    // via realpath containment, never returning the linked file's contents.
    fs.symlinkSync(path.join(tmpPluginDir, "secret.txt"), path.join(tmpSkillDir, "escape-link.md"));
    const symlinkEscape = readContainedSkillFile(tmpSkillDir, "escape-link.md");
    expect(symlinkEscape.content).toBeUndefined();
    expect(symlinkEscape.error).toMatch(/Path escapes directory/i);

    const siblingSkillDir = path.join(tmpPluginDir, "agent-plugin", "skills", "sibling-skill");
    fs.mkdirSync(siblingSkillDir, { recursive: true });
    fs.writeFileSync(path.join(siblingSkillDir, "SKILL.md"), "---\nname: sibling-skill\n---\n# Sibling\n");
    fs.symlinkSync(path.join(tmpPluginDir, "secret.txt"), path.join(siblingSkillDir, "link.md"));
    const siblingSymlink = readContainedSkillFile(tmpSkillDir, "../sibling-skill/link.md");
    expect(siblingSymlink.content).toBeUndefined();
    expect(siblingSymlink.error).toMatch(/Path escapes directory/i);
  });
});
