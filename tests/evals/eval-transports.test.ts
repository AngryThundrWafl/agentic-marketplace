import http from "node:http";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error -- untyped ESM module
import SkillAgentProvider, { readContainedSkillFile } from "../../evals/skill-agent-provider.mjs";
// @ts-expect-error -- untyped ESM module
import OpenAIGraderProvider from "../../evals/openai-grader-provider.mjs";
// @ts-expect-error -- untyped ESM module
import { resolveProviderName } from "../../evals/transports/index.mjs";
// @ts-expect-error -- untyped ESM module
import { DEFAULT_COPILOT_EVAL_MODEL, resolveCopilotConfig } from "../../evals/transports/copilot.mjs";

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    const fn = cleanups.pop();
    if (fn) await fn();
  }
});

describe("eval transports", () => {
  it("normalizes provider names and rejects unknown providers", () => {
    expect(resolveProviderName({})).toBe("openai");
    expect(resolveProviderName({ provider: "claude" })).toBe("anthropic");
    expect(resolveProviderName({ provider: "github-copilot" })).toBe("copilot");
    expect(resolveProviderName({ provider: "local" })).toBe("openai");
    expect(() => resolveProviderName({ provider: "unknown-vendor" })).toThrow(/Unsupported eval provider/i);
  });

  it("defaults Copilot evals to claude-haiku-5.5", () => {
    expect(DEFAULT_COPILOT_EVAL_MODEL).toBe("claude-haiku-5.5");
    expect(resolveCopilotConfig({}).model).toBe("claude-haiku-5.5");
  });

  it("runs Anthropic Messages API tool_use/tool_result loop and grader", async () => {
    let step = 0;
    const seenHeaders: Array<Record<string, string | string[] | undefined>> = [];
    const seenBodies: Array<Record<string, unknown>> = [];

    const anthropicServer = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.from(chunk));
      }
      seenHeaders.push(req.headers);
      seenBodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      step += 1;

      res.writeHead(200, { "content-type": "application/json" });
      if (step === 1) {
        res.end(
          JSON.stringify({
            id: "msg_1",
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
    });

    await new Promise<void>((resolve) => anthropicServer.listen(0, "127.0.0.1", () => resolve()));
    const addr = anthropicServer.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    cleanups.push(
      () =>
        new Promise((resolve, reject) =>
          anthropicServer.close((err) => (err ? reject(err) : resolve())),
        ),
    );

    const agent = new SkillAgentProvider({
      config: {
        provider: "anthropic",
        apiBaseUrl: `http://127.0.0.1:${port}/v1`,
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
        apiBaseUrl: `http://127.0.0.1:${port}/v1`,
        apiKey: "PLACEHOLDER_ANTHROPIC_KEY",
        model: "claude-haiku-4-5",
      },
    });
    const gradeRes = await grader.callApi("Grade this output");
    expect(gradeRes.output).toContain('"pass": true');
    expect(gradeRes.tokenUsage).toEqual({ prompt: 40, completion: 10, total: 50 });
  });

  it("runs Copilot SDK transport with claude-haiku-5.5, builtin:* exclusion, and MCP tools", async () => {
    const capturedSessions: Array<Record<string, unknown>> = [];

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
            for (const fn of listeners.get("assistant.turn_start") ?? []) {
              fn({});
            }
            const tools = (sessionConfig.tools as Array<{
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
  });

  it("resolves sibling-skill reference paths inside skills/ while rejecting paths outside skills/", () => {
    const skillCreatorDir = path.resolve("plugins/prompt-engineering/agent-plugin/skills/skill-creator");
    const siblingRef = readContainedSkillFile(skillCreatorDir, "../prompt-creator/references/pack/gemini/core.md");
    expect(siblingRef.error).toBeUndefined();
    expect(siblingRef.content).toContain("Gemini 4");

    const escapedRef = readContainedSkillFile(skillCreatorDir, "../../meta.json");
    expect(escapedRef.content).toBeUndefined();
    expect(escapedRef.error).toBeTruthy();
  });
});
