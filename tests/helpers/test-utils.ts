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
  return cachedRegistry;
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
      for (const dir of dirs.splice(0)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}

export function readPluginVersion(pluginName: string): string {
  const pluginJsonPath = path.join(REPO_ROOT, "plugins", pluginName, "agent-plugin/plugin.json");
  const parsed = JSON.parse(fs.readFileSync(pluginJsonPath, "utf8")) as { version?: unknown };
  if (typeof parsed.version !== "string" || parsed.version.length === 0) {
    throw new Error(`Missing or invalid version in ${pluginJsonPath}`);
  }
  return parsed.version;
}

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

  return {
    ...process.env,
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
