import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const execFileAsync = promisify(execFile);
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
  distRoot = path.join(REPO_ROOT, "out-npm"),
  pluginFilter?: string,
): string[] {
  if (!fs.existsSync(distRoot)) {
    throw new Error(`Missing npm package output directory at ${distRoot}. Run \`corepack pnpm build\` first.`);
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

export async function isVersionPublishedAsync(name: string, version: string): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync("npm", ["view", `${name}@${version}`, "version"], {
      encoding: "utf8",
    });
    return stdout.trim() === version;
  } catch {
    return false;
  }
}

export async function publishNpmPackages(options: PublishOptions = {}): Promise<void> {
  const dryRun = options.dryRun ?? false;
  const packageDirs = findPublishablePackages(options.distRoot, options.plugin);
  if (packageDirs.length === 0) {
    const scope = options.plugin ? ` for plugin "${options.plugin}"` : "";
    throw new Error(`No publishable npm packages found under ${options.distRoot ?? "out-npm/"}${scope}`);
  }

  if (options.tag !== undefined && !/^[A-Za-z0-9._-]+$/.test(options.tag)) {
    throw new Error(`Invalid npm dist-tag "${options.tag}"`);
  }

  const packages = packageDirs.map((dir) => {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")) as {
      name: string;
      version?: string;
    };
    return { dir, name: pkg.name, version: pkg.version ?? "0.0.0" };
  });

  const publishedStatuses =
    !dryRun && options.skipPublished
      ? await Promise.all(packages.map((p) => isVersionPublishedAsync(p.name, p.version)))
      : packages.map(() => false);

  for (let i = 0; i < packages.length; i += 1) {
    const pkg = packages[i];
    if (!pkg) continue;
    if (publishedStatuses[i]) {
      console.log(`Skipping ${pkg.name}@${pkg.version} (already published on npm).`);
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
      `${dryRun ? "[dry-run] " : ""}Staging ${pkg.name}@${pkg.version}${options.tag ? ` (tag: ${options.tag})` : ""} from ${path.relative(REPO_ROOT, pkg.dir)}`,
    );
    execFileSync("npm", args, { cwd: pkg.dir, stdio: "inherit" });
  }
}

export function parsePublishArgs(argv: string[]): PublishOptions {
  const normalizedArgv = argv[0] === "--" ? argv.slice(1) : argv;
  const { values } = parseArgs({
    args: normalizedArgv,
    options: {
      "dry-run": { type: "boolean" },
      "skip-published": { type: "boolean" },
      plugin: { type: "string" },
      tag: { type: "string" },
    },
    strict: true,
  });

  const options: PublishOptions = {};
  if (values["dry-run"] !== undefined) options.dryRun = values["dry-run"];
  if (values["skip-published"] !== undefined) options.skipPublished = values["skip-published"];
  if (values.plugin !== undefined) options.plugin = values.plugin;
  if (values.tag !== undefined) options.tag = values.tag;
  return options;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  publishNpmPackages(parsePublishArgs(process.argv.slice(2))).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
