import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NPM_TARGETS = ["earendil.pi.package", "opencode.opencode.cli"] as const;

export interface PublishOptions {
  dryRun?: boolean;
  distRoot?: string;
  plugin?: string;
  tag?: string;
  skipPublished?: boolean;
}

export function findPublishablePackages(
  distRoot = path.join(REPO_ROOT, "dist"),
  pluginFilter?: string,
): string[] {
  if (!fs.existsSync(distRoot)) {
    throw new Error(`Missing dist directory at ${distRoot}. Run \`corepack pnpm release-gate\` first.`);
  }
  const packageDirs: string[] = [];
  for (const pluginEntry of fs.readdirSync(distRoot, { withFileTypes: true })) {
    if (!pluginEntry.isDirectory()) continue;
    if (pluginFilter && pluginEntry.name !== pluginFilter) continue;
    for (const target of NPM_TARGETS) {
      const targetDir = path.join(distRoot, pluginEntry.name, target);
      if (fs.existsSync(path.join(targetDir, "package.json"))) {
        packageDirs.push(targetDir);
      }
    }
  }
  return packageDirs.sort();
}

export function isVersionPublished(name: string, version: string): boolean {
  try {
    const out = execFileSync("npm", ["view", `${name}@${version}`, "version"], {
      stdio: ["ignore", "pipe", "ignore"],
      encoding: "utf8",
    }).trim();
    return out === version;
  } catch {
    return false;
  }
}

export function publishNpmPackages(options: PublishOptions = {}): void {
  const dryRun = options.dryRun ?? false;
  const packageDirs = findPublishablePackages(options.distRoot, options.plugin);
  if (packageDirs.length === 0) {
    const scope = options.plugin ? ` for plugin "${options.plugin}"` : "";
    throw new Error(`No publishable npm packages found under dist/${scope}`);
  }

  if (options.tag !== undefined && !/^[A-Za-z0-9._-]+$/.test(options.tag)) {
    throw new Error(`Invalid npm dist-tag "${options.tag}"`);
  }

  for (const dir of packageDirs) {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")) as {
      name: string;
      version?: string;
    };
    const version = pkg.version ?? "0.0.0";
    if (!dryRun && options.skipPublished && isVersionPublished(pkg.name, version)) {
      console.log(`Skipping ${pkg.name}@${version} (already published on npm).`);
      continue;
    }

    const args = [
      "stage",
      "publish",
      "--access",
      "public",
      ...(options.tag ? ["--tag", options.tag] : []),
      ...(dryRun ? ["--dry-run"] : []),
    ];
    console.log(
      `${dryRun ? "[dry-run] " : ""}Staging ${pkg.name}@${version}${options.tag ? ` (tag: ${options.tag})` : ""} from ${path.relative(REPO_ROOT, dir)}`,
    );
    execFileSync("npm", args, { cwd: dir, stdio: "inherit" });
  }
}

export function parsePublishArgs(argv: string[]): PublishOptions {
  const options: PublishOptions = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg) continue;
    const next = argv[i + 1];
    if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--skip-published") {
      options.skipPublished = true;
    } else if (arg === "--plugin" && next) {
      options.plugin = next;
      i += 1;
    } else if (arg.startsWith("--plugin=")) {
      options.plugin = arg.slice("--plugin=".length);
    } else if (arg === "--tag" && next) {
      options.tag = next;
      i += 1;
    } else if (arg.startsWith("--tag=")) {
      options.tag = arg.slice("--tag=".length);
    }
  }
  return options;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  publishNpmPackages(parsePublishArgs(process.argv.slice(2)));
}
