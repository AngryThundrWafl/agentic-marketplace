import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { ContentHashManifest } from "../emit/manifest.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export interface HashBumpViolation {
  plugin: string;
  target: string;
  version: string;
  changedOutputs: string[];
}

function hashDirectoryFiles(dir: string, baseDir = dir): Record<string, string> {
  const outputs: Record<string, string> = {};
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      Object.assign(outputs, hashDirectoryFiles(full, baseDir));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).replace(/\\/g, "/");
      outputs[rel] = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
    }
  }
  return outputs;
}

function readChannelVersion(dir: string): string {
  for (const rel of ["plugin.json", ".claude-plugin/plugin.json", ".cursor-plugin/plugin.json", ".antigravity-plugin/plugin.json", ".codex-plugin/plugin.json", "package.json"]) {
    const full = path.join(dir, rel);
    if (fs.existsSync(full)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(full, "utf8")) as { version?: string };
        if (typeof parsed.version === "string" && parsed.version.length > 0) return parsed.version;
      } catch {
        // continue
      }
    }
  }
  return "0.0.0";
}

function collectManifests(rootDir: string): Map<string, ContentHashManifest> {
  const result = new Map<string, ContentHashManifest>();
  if (!fs.existsSync(rootDir)) return result;

  for (const pluginEntry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (!pluginEntry.isDirectory()) continue;
    const pluginDir = path.join(rootDir, pluginEntry.name);
    for (const targetEntry of fs.readdirSync(pluginDir, { withFileTypes: true })) {
      if (!targetEntry.isDirectory()) continue;
      const targetDir = path.join(pluginDir, targetEntry.name);
      const manifestPath = path.join(targetDir, "manifest.json");
      if (fs.existsSync(manifestPath)) {
        let manifest: ContentHashManifest;
        try {
          manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as ContentHashManifest;
        } catch (err) {
          const reason = err instanceof Error ? err.message : String(err);
          throw new Error(`Malformed manifest JSON at ${manifestPath}: ${reason}`);
        }
        result.set(`${manifest.plugin}/${manifest.target}`, manifest);
      } else {
        result.set(`${pluginEntry.name}/${targetEntry.name}`, {
          plugin: pluginEntry.name,
          version: readChannelVersion(targetDir),
          target: targetEntry.name,
          adapterVersion: "working-tree",
          capabilityRegistryVersion: "working-tree",
          inputs: {},
          outputs: hashDirectoryFiles(targetDir),
        });
      }
    }
  }
  return result;
}

export function detectUnbumpedOutputChanges(
  currentDistDir: string,
  baselineDistDir: string,
): HashBumpViolation[] {
  const current = collectManifests(currentDistDir);
  const baseline = collectManifests(baselineDistDir);
  const violations: HashBumpViolation[] = [];

  for (const [key, cur] of current.entries()) {
    const prev = baseline.get(key);
    if (!prev) continue;
    if (cur.version !== prev.version) continue;

    const allFiles = new Set([...Object.keys(cur.outputs), ...Object.keys(prev.outputs)]);
    const changedOutputs = [...allFiles]
      .filter((file) => cur.outputs[file] !== prev.outputs[file])
      .sort();

    if (changedOutputs.length > 0) {
      violations.push({
        plugin: cur.plugin,
        target: cur.target,
        version: cur.version,
        changedOutputs,
      });
    }
  }

  return violations.sort((a, b) => `${a.plugin}/${a.target}`.localeCompare(`${b.plugin}/${b.target}`));
}

function main(): void {
  const rawArgs = process.argv.slice(2);
  const { values } = parseArgs({
    args: rawArgs[0] === "--" ? rawArgs.slice(1) : rawArgs,
    options: {
      current: { type: "string" },
      baseline: { type: "string" },
    },
    strict: true,
  });

  const currentDir = values.current ? path.resolve(values.current) : path.join(REPO_ROOT, "dist");
  const baselineDir = values.baseline ? path.resolve(values.baseline) : undefined;

  if (!baselineDir || !fs.existsSync(baselineDir)) {
    console.log("No baseline dist directory provided or present; skipping mechanical hash-bump comparison.");
    return;
  }

  const violations = detectUnbumpedOutputChanges(currentDir, baselineDir);
  if (violations.length > 0) {
    console.error("Mechanical hash-bump check FAILED: output hashes changed without a plugin version bump:");
    for (const v of violations) {
      console.error(`  - ${v.plugin} (${v.target}) @ ${v.version}: changed [${v.changedOutputs.join(", ")}]`);
    }
    process.exit(1);
  }
  console.log("Mechanical hash-bump check PASSED.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
