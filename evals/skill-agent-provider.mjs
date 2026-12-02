import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { callChatCompletions, resolveOpenAIConfigAsync } from "./openai-client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const READ_SKILL_TOOL = {
  type: "function",
  function: {
    name: "read_skill_file",
    description:
      "Read a relative file inside the active skill directory (for example references/checklist.md).",
    parameters: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "Relative path inside the skill directory.",
        },
      },
      required: ["path"],
      additionalProperties: false,
    },
  },
};

function resolveContainedPath(rootDir, relPath) {
  if (typeof relPath !== "string" || relPath.length === 0 || path.isAbsolute(relPath)) {
    throw new Error(`Invalid relative path: ${String(relPath)}`);
  }
  const resolved = path.resolve(rootDir, relPath);
  const rel = path.relative(rootDir, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path escapes directory: ${relPath}`);
  }
  return resolved;
}

async function openPluginMcpSession(pluginName, vars) {
  if (!vars.mcpFixture && !vars.mcpServer) {
    return null;
  }
  const pluginEvalsDir = path.join(REPO_ROOT, "plugins", String(pluginName), "evals");
  const mockServerRel = vars.mcpServer ? String(vars.mcpServer) : "mcp/mock-server.mjs";
  const mockServerPath = resolveContainedPath(pluginEvalsDir, mockServerRel);
  const mod = await import(pathToFileURL(mockServerPath).href);
  const fixtureName = String(vars.mcpFixture || "baseline");

  if (vars.mcpTransport === "http") {
    const authToken = "PLACEHOLDER_EVAL_TOKEN";
    const httpServer = await mod.startHttpMcpServer({ fixtureName, authToken });
    const client = new Client({ name: "eval-mcp-client", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(httpServer.url), {
      requestInit: {
        headers: { Authorization: `Bearer ${authToken}` },
      },
    });
    await client.connect(transport);
    return {
      client,
      async close() {
        await client.close();
        await httpServer.close();
      },
    };
  }

  return mod.createInMemoryMcpSession(fixtureName);
}

function readContainedFile(rootDir, relPath) {
  const resolved = path.resolve(rootDir, relPath);
  const rel = path.relative(rootDir, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return { error: `Path escapes directory: ${relPath}` };
  }
  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
    return { content: fs.readFileSync(resolved, "utf8") };
  }
  return null;
}

function readContainedSkillFile(skillDir, relPath) {
  if (typeof relPath !== "string" || relPath.length === 0 || path.isAbsolute(relPath)) {
    return { error: `Invalid relative path: ${String(relPath)}` };
  }
  const direct = readContainedFile(skillDir, relPath);
  if (direct) return direct;

  // Fall back to plugin-root sharedReferences declared in meta.json
  const skillName = path.basename(skillDir);
  const pluginDir = path.resolve(skillDir, "../../..");
  const metaPath = path.join(pluginDir, "meta.json");
  if (fs.existsSync(metaPath)) {
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    const normalizedRel = relPath.replace(/\\/g, "/");
    for (const mapping of meta.sharedReferences ?? []) {
      const prefix = `skills/${skillName}/`;
      for (const target of mapping.targets ?? []) {
        if (!target.startsWith(prefix)) continue;
        const targetUnderSkill = `${target.slice(prefix.length)}/`;
        if (normalizedRel.startsWith(targetUnderSkill)) {
          const sharedRel = normalizedRel.slice(targetUnderSkill.length);
          const sharedRoot = path.resolve(pluginDir, mapping.source);
          const sharedRes = readContainedFile(sharedRoot, sharedRel);
          if (sharedRes) return sharedRes;
        }
      }
    }
  }

  return { error: `File not found: ${relPath}` };
}

/**
 * Promptfoo custom provider for evaluating agentic skills against any
 * OpenAI-compatible `/v1/chat/completions` endpoint, with optional per-plugin MCP mocks.
 */
export default class SkillAgentProvider {
  constructor(options = {}) {
    this.providerId = options.id || "openai-compatible-skill-agent";
    this.config = options.config || {};
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt, context = {}) {
    const { baseUrl, apiKey, model, timeoutMs } = await resolveOpenAIConfigAsync(this.config);
    const vars = context.vars || {};
    const pluginName = vars.plugin;
    const skillName = vars.skill;
    if (!pluginName || !skillName) {
      throw new Error("Test vars must specify both `plugin` and `skill`.");
    }

    const skillDir = path.join(
      REPO_ROOT,
      "plugins",
      String(pluginName),
      "agent-plugin",
      "skills",
      String(skillName),
    );
    const skillMdPath = path.join(skillDir, "SKILL.md");
    const skillContent = fs.readFileSync(skillMdPath, "utf8");

    const tools = [READ_SKILL_TOOL];
    const mcpToolNames = new Set();
    const mcpSession = await openPluginMcpSession(pluginName, vars);

    const maxTurns = Number(this.config.maxTurns ?? process.env.EVAL_MAX_TURNS ?? 12);
    const tempEnv = process.env.OPENAI_TEMPERATURE;
    const temperature =
      typeof this.config.temperature === "number"
        ? this.config.temperature
        : tempEnv !== undefined && tempEnv !== ""
          ? Number(tempEnv)
          : undefined;

    const messages = [
      {
        role: "system",
        content: [
          "You are an AI assistant executing an agentic skill.",
          "Follow the active skill instructions below. Use `read_skill_file` to load referenced files on demand when needed.",
          "",
          skillContent,
        ].join("\n"),
      },
      { role: "user", content: prompt },
    ];

    const toolCalls = [];
    const filesRead = [];
    const totalUsage = { prompt: 0, completion: 0, total: 0 };
    let finalOutput = "";
    let completed = false;
    let turns = 0;

    try {
      if (mcpSession) {
        const listed = await mcpSession.client.listTools();
        for (const tool of listed.tools ?? []) {
          mcpToolNames.add(tool.name);
          tools.push({
            type: "function",
            function: {
              name: tool.name,
              description: tool.description ?? "",
              parameters: tool.inputSchema ?? { type: "object", properties: {} },
            },
          });
        }
      }

      for (let turn = 0; turn < maxTurns; turn += 1) {
        turns += 1;
        const { message, tokenUsage } = await callChatCompletions({
          baseUrl,
          apiKey,
          model,
          messages,
          tools,
          temperature,
          timeoutMs,
        });

        totalUsage.prompt += tokenUsage.prompt;
        totalUsage.completion += tokenUsage.completion;
        totalUsage.total += tokenUsage.total;

        messages.push(message);
        const pendingCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];

        if (pendingCalls.length === 0) {
          finalOutput = typeof message.content === "string" ? message.content : "";
          completed = true;
          break;
        }

        for (const call of pendingCalls) {
          const fnName = call?.function?.name;
          let args = {};
          try {
            args = call?.function?.arguments ? JSON.parse(call.function.arguments) : {};
          } catch {
            args = { raw: call?.function?.arguments };
          }

          let result;
          let isError = false;
          const startedAt = Date.now();

          if (fnName === "read_skill_file") {
            result = readContainedSkillFile(skillDir, args.path);
            isError = Boolean(result?.error);
            if (!isError && typeof args.path === "string") {
              filesRead.push(args.path);
            }
          } else if (mcpSession && mcpToolNames.has(fnName)) {
            try {
              const mcpRes = await mcpSession.client.callTool({
                name: fnName,
                arguments: args,
              });
              isError = Boolean(mcpRes.isError);
              const text = (mcpRes.content ?? [])
                .map((item) => (typeof item.text === "string" ? item.text : JSON.stringify(item)))
                .join("\n");
              try {
                result = JSON.parse(text);
              } catch {
                result = isError ? { error: text } : { text };
              }
            } catch (err) {
              isError = true;
              result = { error: err instanceof Error ? err.message : String(err) };
            }
          } else {
            isError = true;
            result = { error: `Unknown tool: ${fnName}` };
          }

          const durationMs = Date.now() - startedAt;
          toolCalls.push({ name: fnName, args, result, isError, durationMs });
          messages.push({
            role: "tool",
            tool_call_id: call.id,
            content: JSON.stringify(result),
          });
        }
      }
    } finally {
      if (mcpSession) {
        await mcpSession.close();
      }
    }

    const metadata = {
      model,
      turns,
      toolCalls,
      filesRead,
    };

    if (!completed) {
      return {
        error: `Agent exhausted maxTurns (${maxTurns}) without producing a final assistant response.`,
        tokenUsage: totalUsage,
        metadata,
      };
    }

    if (!finalOutput.trim()) {
      return {
        error: "Model ended without tool calls and returned an empty assistant response.",
        tokenUsage: totalUsage,
        metadata,
      };
    }

    return {
      output: finalOutput,
      tokenUsage: totalUsage,
      metadata,
    };
  }
}
