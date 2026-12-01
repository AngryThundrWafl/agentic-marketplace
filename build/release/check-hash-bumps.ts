import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ContentHashManifest } from "../emit/manifest.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export interface HashBumpViolation {
  plugin: string;
  target: string;
  version: string;
  changedOutputs: string[];
}

function collectManifests(rootDir: string): Map<string, ContentHashManifest> {
  const result = new Map<string, ContentHashManifest>();
  if (!fs.existsSync(rootDir)) return result;

  for (const pluginEntry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (!pluginEntry.isDirectory()) continue;
    const pluginDir = path.join(rootDir, pluginEntry.name);
    for (const targetEntry of fs.readdirSync(pluginDir, { withFileTypes: true })) {
      if (!targetEntry.isDirectory()) continue;
      const manifestPath = path.join(pluginDir, targetEntry.name, "manifest.json");
      if (!fs.existsSync(manifestPath)) continue;
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as ContentHashManifest;
      result.set(`${manifest.plugin}/${manifest.target}`, manifest);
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
  const args = process.argv.slice(2);
  let currentDir = path.join(REPO_ROOT, "dist");
  let baselineDir: string | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const next = args[i + 1];
    if (args[i] === "--current" && next) {
      currentDir = path.resolve(next);
      i += 1;
    } else if (args[i] === "--baseline" && next) {
      baselineDir = path.resolve(next);
      i += 1;
    }
  }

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
