import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parseMarkdownFrontmatter } from "../lib/frontmatter.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export interface VersionSyncResult {
  ok: boolean;
  errors: string[];
}

export function parsePluginTag(tag: string): { plugin: string; version: string; isPrerelease: boolean } {
  const match = /^([a-z0-9][a-z0-9-]*)@v(\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?)$/.exec(tag);
  const plugin = match?.[1];
  const version = match?.[2];
  if (!plugin || !version) {
    throw new Error(`Invalid plugin release tag "${tag}". Expected "<plugin>@v<semver>".`);
  }
  return {
    plugin,
    version,
    isPrerelease: version.includes("-"),
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function verifyPluginVersionSync(
  pluginName: string,
  expectedVersion: string,
  repoRoot = REPO_ROOT,
): VersionSyncResult {
  const errors: string[] = [];
  const pluginDir = path.join(repoRoot, "plugins", pluginName);
  if (!fs.existsSync(pluginDir)) {
    return { ok: false, errors: [`Plugin directory not found: plugins/${pluginName}`] };
  }

  const pluginJsonPath = path.join(pluginDir, "agent-plugin/plugin.json");
  if (!fs.existsSync(pluginJsonPath)) {
    errors.push(`Missing ${path.relative(repoRoot, pluginJsonPath)}`);
  } else {
    const pkg = JSON.parse(fs.readFileSync(pluginJsonPath, "utf8")) as { version?: string };
    if (pkg.version !== expectedVersion) {
      errors.push(`agent-plugin/plugin.json version "${pkg.version ?? "missing"}" !== "${expectedVersion}"`);
    }
  }

  const agyJsonPath = path.join(pluginDir, "overrides/google.antigravity.app/.antigravity-plugin/plugin.json");
  if (fs.existsSync(agyJsonPath)) {
    const agyPkg = JSON.parse(fs.readFileSync(agyJsonPath, "utf8")) as { version?: string };
    if (agyPkg.version !== expectedVersion) {
      errors.push(`.antigravity-plugin/plugin.json version "${agyPkg.version ?? "missing"}" !== "${expectedVersion}"`);
    }
  }

  const skillsDir = path.join(pluginDir, "agent-plugin/skills");
  if (fs.existsSync(skillsDir)) {
    for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skillMdPath = path.join(skillsDir, entry.name, "SKILL.md");
      if (!fs.existsSync(skillMdPath)) continue;
      const parsed = parseMarkdownFrontmatter(fs.readFileSync(skillMdPath, "utf8"));
      const rawMetadata = parsed?.meta.metadata;
      const meta =
        rawMetadata && typeof rawMetadata === "object"
          ? (rawMetadata as Record<string, unknown>)
          : {};
      const skillVersion = typeof meta.version === "string" ? meta.version : undefined;
      if (skillVersion !== expectedVersion) {
        errors.push(`skills/${entry.name}/SKILL.md metadata.version "${skillVersion ?? "missing"}" !== "${expectedVersion}"`);
      }
    }
  }

  const changelogPath = path.join(pluginDir, "CHANGELOG.md");
  if (!fs.existsSync(changelogPath)) {
    errors.push(`Missing ${path.relative(repoRoot, changelogPath)}`);
  } else {
    const changelog = fs.readFileSync(changelogPath, "utf8");
    const headingRegex = new RegExp(`^##\\s+v?${escapeRegExp(expectedVersion)}(?:\\b|\\s|$)`, "m");
    if (!headingRegex.test(changelog)) {
      errors.push(`CHANGELOG.md does not contain a "## ${expectedVersion}" release heading`);
    }
  }

  return { ok: errors.length === 0, errors };
}

export function verifyAllPluginsVersionSync(repoRoot = REPO_ROOT): VersionSyncResult {
  const pluginsDir = path.join(repoRoot, "plugins");
  if (!fs.existsSync(pluginsDir)) {
    return { ok: false, errors: [`Plugins directory not found: ${pluginsDir}`] };
  }

  const errors: string[] = [];
  const entries = fs
    .readdirSync(pluginsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const pluginJsonPath = path.join(pluginsDir, entry.name, "agent-plugin/plugin.json");
    if (!fs.existsSync(pluginJsonPath)) {
      errors.push(`${entry.name}: missing agent-plugin/plugin.json`);
      continue;
    }
    const pkg = JSON.parse(fs.readFileSync(pluginJsonPath, "utf8")) as { version?: string };
    if (typeof pkg.version !== "string" || pkg.version.length === 0) {
      errors.push(`${entry.name}: missing version in agent-plugin/plugin.json`);
      continue;
    }
    const res = verifyPluginVersionSync(entry.name, pkg.version, repoRoot);
    if (!res.ok) {
      for (const err of res.errors) {
        errors.push(`${entry.name}@${pkg.version}: ${err}`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

function main(): void {
  const rawArgs = process.argv.slice(2);
  const { values } = parseArgs({
    args: rawArgs[0] === "--" ? rawArgs.slice(1) : rawArgs,
    options: {
      tag: { type: "string" },
      plugin: { type: "string" },
      version: { type: "string" },
      all: { type: "boolean" },
    },
    strict: true,
  });

  if (values.all) {
    const res = verifyAllPluginsVersionSync();
    if (!res.ok) {
      console.error("Version sync check FAILED across plugins:");
      for (const err of res.errors) {
        console.error(`  - ${err}`);
      }
      process.exit(1);
    }
    console.log("Version sync check PASSED for all plugins.");
    return;
  }

  let plugin = values.plugin;
  let version = values.version;

  if (values.tag) {
    const parsed = parsePluginTag(values.tag);
    plugin = parsed.plugin;
    version = parsed.version;
  }

  if (!plugin || !version) {
    throw new Error(
      "Usage: verify-version-sync.ts --all | --tag <plugin>@v<semver> | --plugin <name> --version <semver>",
    );
  }

  const res = verifyPluginVersionSync(plugin, version);
  if (!res.ok) {
    console.error(`Version sync check FAILED for ${plugin}@${version}:`);
    for (const err of res.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
  console.log(`Version sync check PASSED for ${plugin}@${version}.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
