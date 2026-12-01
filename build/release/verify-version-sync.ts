import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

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

function extractFrontmatter(markdown: string): Record<string, unknown> | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown);
  const body = match?.[1];
  if (!body) return null;
  return YAML.parse(body) as Record<string, unknown>;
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
      const fm = extractFrontmatter(fs.readFileSync(skillMdPath, "utf8"));
      const meta = (fm?.metadata as Record<string, unknown> | undefined) ?? {};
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

function main(): void {
  const args = process.argv.slice(2);
  let plugin: string | undefined;
  let version: string | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const next = args[i + 1];
    if (args[i] === "--tag" && next) {
      const parsed = parsePluginTag(next);
      plugin = parsed.plugin;
      version = parsed.version;
      i += 1;
    } else if (args[i] === "--plugin" && next) {
      plugin = next;
      i += 1;
    } else if (args[i] === "--version" && next) {
      version = next;
      i += 1;
    }
  }

  if (!plugin || !version) {
    throw new Error("Usage: verify-version-sync.ts --tag <plugin>@v<semver> | --plugin <name> --version <semver>");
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
