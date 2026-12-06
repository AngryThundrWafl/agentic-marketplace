import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect } from "vitest";
import type { HarnessAdapter } from "../../build/adapters/types.ts";
import { loadCapabilityRegistry, type CapabilityRegistry } from "../../build/capabilities/registry.ts";
import type { ContentHashManifest } from "../../build/emit/manifest.ts";
import { normalizePlugin } from "../../build/model/normalize.ts";
import type { TranslationPlan } from "../../build/translate/plan.ts";
import { loadPluginValidators, type PluginValidators } from "../../build/validate-plugins.ts";

export const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
export const PINNED_REGISTRY_DATE = new Date("2026-11-25T12:00:00Z");

let cachedValidators: PluginValidators | undefined;
let cachedRegistry: CapabilityRegistry | undefined;

export function getTestValidators(): PluginValidators {
  cachedValidators ??= loadPluginValidators(REPO_ROOT);
  return cachedValidators;
}

export function getTestRegistry(): CapabilityRegistry {
  cachedRegistry ??= loadCapabilityRegistry(REPO_ROOT, getTestValidators().capability, PINNED_REGISTRY_DATE);
  return structuredClone(cachedRegistry);
}

export interface TempDirTracker {
  makeTempDir(prefix: string): string;
  track(dir: string): string;
  cleanup(): void;
}

export function createTempDirTracker(): TempDirTracker {
  const dirs: string[] = [];
  return {
    makeTempDir(prefix: string): string {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
      dirs.push(dir);
      return dir;
    },
    track(dir: string): string {
      dirs.push(dir);
      return dir;
    },
    cleanup(): void {
      const errors: unknown[] = [];
      for (const dir of dirs.splice(0)) {
        try {
          fs.rmSync(dir, { recursive: true, force: true });
        } catch (err) {
          errors.push(err);
        }
      }
      if (errors.length === 1) {
        throw errors[0];
      }
      if (errors.length > 1) {
        throw new AggregateError(errors, "Failed to remove one or more temporary directories");
      }
    },
  };
}

export interface TempSkillFixture {
  name: string;
  description?: string;
  version?: string;
  compatibility?: string;
  frontmatterLines?: string[];
  body?: string;
  omitSkillMd?: boolean;
}

export interface TempPluginFixtureOptions {
  prefix?: string;
  name?: string;
  version?: string;
  description?: string;
  pluginJson?: Record<string, unknown> | null;
  skills?: TempSkillFixture[];
  mcpJson?: Record<string, unknown> | string | null;
  mcpSpecJson?: Record<string, unknown> | string | null;
  metaJson?: Record<string, unknown> | string | null;
  targets?: Array<Record<string, unknown>>;
  components?: Array<Record<string, unknown>>;
  sharedReferences?: Array<Record<string, unknown>>;
  developmentOnly?: boolean;
  extraFiles?: Record<string, string>;
}

/**
 * Declarative temp-plugin fixture builder for unit and adapter tests.
 * Never auto-infers meta.json components from disk skills/MCP so negative
 * validation tests remain explicit.
 */
export function createTempPluginFixture(
  temp: TempDirTracker,
  options: TempPluginFixtureOptions = {},
): string {
  const name = options.name ?? "demo-plugin";
  const version = options.version ?? "1.0.0";
  const root = temp.makeTempDir(options.prefix ?? `${name}-`);
  const portableRoot = path.join(root, "agent-plugin");
  fs.mkdirSync(portableRoot, { recursive: true });

  if (options.pluginJson !== null) {
    const manifest = options.pluginJson ?? {
      $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
      name,
      version,
      description: options.description ?? `${name} description`,
    };
    fs.writeFileSync(path.join(portableRoot, "plugin.json"), JSON.stringify(manifest, null, 2));
  }

  for (const skill of options.skills ?? []) {
    const skillDir = path.join(portableRoot, "skills", skill.name);
    fs.mkdirSync(skillDir, { recursive: true });
    if (skill.omitSkillMd) continue;

    const fmLines = skill.frontmatterLines ?? [
      `name: ${skill.name}`,
      `description: ${skill.description ?? `Skill ${skill.name}`}`,
      ...(skill.compatibility ? [`compatibility: ${skill.compatibility}`] : []),
      "metadata:",
      `  version: ${skill.version ?? version}`,
    ];
    const body = skill.body ?? `# ${skill.name}\n\nInstructions.\n`;
    const skillContent = fmLines.length > 0 ? `---\n${fmLines.join("\n")}\n---\n${body}` : body;
    fs.writeFileSync(path.join(skillDir, "SKILL.md"), skillContent);
  }

  if (options.mcpJson !== undefined && options.mcpJson !== null) {
    const raw = typeof options.mcpJson === "string" ? options.mcpJson : JSON.stringify(options.mcpJson, null, 2);
    fs.writeFileSync(path.join(portableRoot, "mcp.json"), raw);
  }

  if (options.mcpSpecJson !== undefined && options.mcpSpecJson !== null) {
    const raw =
      typeof options.mcpSpecJson === "string"
        ? options.mcpSpecJson
        : JSON.stringify(options.mcpSpecJson, null, 2);
    fs.writeFileSync(path.join(root, "mcp.spec.json"), raw);
  }

  if (options.metaJson !== null) {
    const metaRaw =
      options.metaJson !== undefined
        ? typeof options.metaJson === "string"
          ? options.metaJson
          : JSON.stringify(options.metaJson, null, 2)
        : JSON.stringify(
            {
              $schema: "../../schemas/internal/meta.schema.json",
              ...(options.developmentOnly !== undefined
                ? { developmentOnly: options.developmentOnly }
                : {}),
              targets: options.targets ?? [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
              components: options.components ?? [],
              ...(options.sharedReferences ? { sharedReferences: options.sharedReferences } : {}),
            },
            null,
            2,
          );
    fs.writeFileSync(path.join(root, "meta.json"), metaRaw);
  }

  for (const [relPath, content] of Object.entries(options.extraFiles ?? {})) {
    const full = path.join(root, relPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }

  return root;
}

export function readPluginVersion(pluginName: string): string {
  const pluginJsonPath = path.join(REPO_ROOT, "plugins", pluginName, "agent-plugin/plugin.json");
  const parsed = JSON.parse(fs.readFileSync(pluginJsonPath, "utf8")) as { version?: unknown };
  if (typeof parsed.version !== "string" || parsed.version.length === 0) {
    throw new Error(`Missing or invalid version in ${pluginJsonPath}`);
  }
  return parsed.version;
}

const AMBIENT_CLI_ENV_KEYS = [
  "DOCKHAND_MCP_URL",
  "DOCKHAND_MCP_AUTH_TOKEN",
  "NPM_PACKAGE_SCOPE",
  "NPM_PACKAGE_REPOSITORY_URL",
  "PLUGIN_ROOT",
  "PLUGIN_DATA",
  "MARKETPLACE_RELEASE_BUNDLE",
  "MARKETPLACE_RELEASE_REFS",
  "MARKETPLACE_REPOSITORY",
  "MARKETPLACE_PRESERVE_EXISTING_REFS",
];

export function createIsolatedCliEnv(
  baseDir: string,
  extra?: Record<string, string>,
): NodeJS.ProcessEnv {
  const home = path.join(baseDir, "home");
  const xdgConfig = path.join(baseDir, "xdg-config");
  const xdgCache = path.join(baseDir, "xdg-cache");
  const xdgData = path.join(baseDir, "xdg-data");
  const piAgent = path.join(baseDir, "pi-agent");

  for (const dir of [home, xdgConfig, xdgCache, xdgData, piAgent]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of AMBIENT_CLI_ENV_KEYS) {
    delete env[key];
  }

  return {
    ...env,
    HOME: home,
    XDG_CONFIG_HOME: xdgConfig,
    XDG_CACHE_HOME: xdgCache,
    XDG_DATA_HOME: xdgData,
    PI_CODING_AGENT_DIR: piAgent,
    ...extra,
  };
}

export interface DeterministicEmissionResult {
  pluginDir: string;
  out1: string;
  out2: string;
  plan: TranslationPlan;
  manifest: ContentHashManifest;
}

export async function assertDeterministicEmission(
  adapter: HarnessAdapter,
  pluginName: string,
  outRoot1: string,
  outRoot2: string,
): Promise<DeterministicEmissionResult> {
  const validators = getTestValidators();
  const registry = getTestRegistry();
  const pluginDir = path.join(REPO_ROOT, "plugins", pluginName);
  const plugin = normalizePlugin(pluginDir, validators);
  const target = plugin.targets.find((t) => t.id === adapter.id);
  if (!target) {
    throw new Error(`Plugin "${pluginName}" does not declare target "${adapter.id}"`);
  }

  const plan = adapter.plan(plugin, target, registry);
  const out1 = path.join(outRoot1, pluginName, adapter.id);
  const out2 = path.join(outRoot2, pluginName, adapter.id);
  await adapter.emit(plan, pluginDir, out1);
  await adapter.emit(plan, pluginDir, out2);

  const verifyRes = await adapter.verify(out1);
  expect(verifyRes.errors).toEqual([]);
  expect(verifyRes.ok).toBe(true);

  const m1 = JSON.parse(fs.readFileSync(path.join(out1, "manifest.json"), "utf8")) as ContentHashManifest;
  const m2 = JSON.parse(fs.readFileSync(path.join(out2, "manifest.json"), "utf8")) as ContentHashManifest;
  expect(m1.outputs).toEqual(m2.outputs);
  expect(m1.inputs).toEqual(m2.inputs);

  return { pluginDir, out1, out2, plan, manifest: m1 };
}
