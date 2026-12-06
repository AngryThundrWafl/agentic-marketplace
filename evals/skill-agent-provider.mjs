import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { getTransport, resolveProviderName } from "./transports/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

// Default turn budget for the mocked agent loop. Each turn is one model call and
// the final assistant answer consumes a turn, so sequential flows (tool error →
// retry → answer, or reference load → multiple MCP queries → answer) need
// headroom beyond the bare minimum. Override via config.maxTurns or EVAL_MAX_TURNS.
const DEFAULT_MAX_TURNS = 6;

const READ_SKILL_TOOL = {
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
  if (!fs.existsSync(resolved)) return null;
  // Resolve symlinks at both ends so a link pointing outside the root is rejected
  // before its contents are read.
  const resolvedReal = fs.realpathSync(resolved);
  const relReal = path.relative(fs.realpathSync(rootDir), resolvedReal);
  if (relReal.startsWith("..") || path.isAbsolute(relReal)) {
    return { error: `Path escapes directory: ${relPath}` };
  }
  if (fs.statSync(resolvedReal).isFile()) {
    return { content: fs.readFileSync(resolvedReal, "utf8") };
  }
  return null;
}

export function readContainedSkillFile(skillDir, relPath) {
  if (typeof relPath !== "string" || relPath.length === 0 || path.isAbsolute(relPath)) {
    return { error: `Invalid relative path: ${String(relPath)}` };
  }
  const direct = readContainedFile(skillDir, relPath);
  if (direct && !direct.error) return direct;

  // Allow relative links within the parent skills/ directory (e.g. ../prompt-creator/references/pack/...).
  // Resolve both ends through symlinks so a sibling link cannot point outside the skills root.
  const skillsRoot = fs.realpathSync(path.dirname(skillDir));
  const resolved = path.resolve(skillDir, relPath);
  if (fs.existsSync(resolved)) {
    const resolvedReal = fs.realpathSync(resolved);
    const relToSkills = path.relative(skillsRoot, resolvedReal);
    if (relToSkills.startsWith("..") || path.isAbsolute(relToSkills)) {
      return { error: `Path escapes directory: ${relPath}` };
    }
    if (fs.statSync(resolvedReal).isFile()) {
      return { content: fs.readFileSync(resolvedReal, "utf8") };
    }
  }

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
 * Promptfoo custom provider for evaluating agentic skills across OpenAI-compatible,
 * Anthropic Claude, and GitHub Copilot transports, with optional per-plugin MCP mocks.
 */
export default class SkillAgentProvider {
  constructor(options = {}) {
    this.providerId = options.id || "skill-agent";
    this.config = options.config || {};
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt, context = {}) {
    const providerName = resolveProviderName(this.config);
    const transport = getTransport(providerName);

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

    const rawMaxTurns = this.config.maxTurns ?? process.env.EVAL_MAX_TURNS;
    const parsedMaxTurns =
      rawMaxTurns !== undefined && rawMaxTurns !== "" ? Number(rawMaxTurns) : DEFAULT_MAX_TURNS;
    const maxTurns =
      Number.isFinite(parsedMaxTurns) && parsedMaxTurns > 0
        ? Math.max(1, Math.floor(parsedMaxTurns))
        : DEFAULT_MAX_TURNS;
    const tempEnv = process.env.EVAL_TEMPERATURE ?? process.env.OPENAI_TEMPERATURE;
    const temperature =
      typeof this.config.temperature === "number"
        ? this.config.temperature
        : tempEnv !== undefined && tempEnv !== ""
          ? Number(tempEnv)
          : undefined;

    const systemPrompt = [
      "You are an AI assistant executing an agentic skill.",
      "Follow the active skill instructions below. Use `read_skill_file` to load referenced files on demand when needed.",
      "",
      skillContent,
    ].join("\n");

    const toolCalls = [];
    const filesRead = [];

    async function executeTool(fnName, args) {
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
      return result;
    }

    let loopResult;
    try {
      if (mcpSession) {
        const listed = await mcpSession.client.listTools();
        for (const tool of listed.tools ?? []) {
          mcpToolNames.add(tool.name);
          tools.push({
            name: tool.name,
            description: tool.description ?? "",
            parameters: tool.inputSchema ?? { type: "object", properties: {} },
          });
        }
      }

      loopResult = await transport.runAgentLoop({
        config: this.config,
        systemPrompt,
        userPrompt: String(prompt),
        tools,
        executeTool,
        maxTurns,
        temperature,
      });
    } finally {
      if (mcpSession) {
        await mcpSession.close();
      }
    }

    const metadata = {
      provider: providerName,
      model: loopResult.model,
      turns: loopResult.turns,
      toolCalls,
      filesRead,
    };

    if (!loopResult.completed) {
      return {
        error: `Agent exhausted maxTurns (${maxTurns}) without producing a final assistant response.`,
        tokenUsage: loopResult.tokenUsage,
        metadata,
      };
    }

    if (!loopResult.output.trim()) {
      return {
        error: "Model ended without tool calls and returned an empty assistant response.",
        tokenUsage: loopResult.tokenUsage,
        metadata,
      };
    }

    return {
      output: loopResult.output,
      tokenUsage: loopResult.tokenUsage,
      metadata,
    };
  }
}
