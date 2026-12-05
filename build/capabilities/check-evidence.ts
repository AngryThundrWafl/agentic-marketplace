import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadCapabilityRegistry } from "./registry.ts";
import { loadPluginValidators } from "../validate-plugins.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function main(): void {
  const rawArgs = process.argv.slice(2);
  const { values } = parseArgs({
    args: rawArgs[0] === "--" ? rawArgs.slice(1) : rawArgs,
    options: {
      strict: { type: "boolean" },
    },
    strict: true,
  });

  const validators = loadPluginValidators(REPO_ROOT);
  const registry = loadCapabilityRegistry(REPO_ROOT, validators.capability);

  if (registry.staleEvidence.length === 0) {
    console.log(`Capability evidence freshness check PASSED (${registry.evidence.length} files within 90 days).`);
    return;
  }

  const staleNames = registry.staleEvidence
    .map((e) => `${e.targetId}:${e.featureId} (${e.lastVerifiedDate})`)
    .join(", ");
  const msg = `Stale capability evidence (> 90 days): ${staleNames}`;
  if (values.strict) {
    console.error(msg);
    process.exit(1);
  }
  console.warn(`WARNING: ${msg}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
