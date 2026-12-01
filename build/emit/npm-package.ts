export const DEFAULT_NPM_SCOPE = "@angrythundrwafl";
export const DEFAULT_REPOSITORY_URL = "git+https://github.com/AngryThundrWafl/agentic-marketplace.git";

export interface SourcePluginManifest {
  name: string;
  version?: string;
  description?: string;
  author?: {
    name?: string;
    email?: string;
    url?: string;
  };
  homepage?: string;
  repository?: string;
  license?: string;
  keywords?: string[];
}

export interface BuildNpmPackageJsonParams {
  sourceManifest: SourcePluginManifest;
  packageName: string;
  keywords: string[];
  files: string[];
  extraFields?: Record<string, unknown>;
  repositoryUrl?: string;
}

export function resolveNpmScope(override?: string): string {
  const value = override ?? process.env.NPM_PACKAGE_SCOPE;
  return value && value.trim().length > 0 ? value.trim() : DEFAULT_NPM_SCOPE;
}

export function resolveRepositoryUrl(override?: string): string {
  const value = override ?? process.env.NPM_PACKAGE_REPOSITORY_URL;
  return value && value.trim().length > 0 ? value.trim() : DEFAULT_REPOSITORY_URL;
}

export function buildNpmPackageJson(params: BuildNpmPackageJsonParams): Record<string, unknown> {
  const { sourceManifest, packageName, keywords, files, extraFields, repositoryUrl } = params;
  const dedupedKeywords = Array.from(new Set([...keywords, ...(sourceManifest.keywords ?? [])]));

  return {
    name: packageName,
    ...(sourceManifest.version ? { version: sourceManifest.version } : {}),
    ...(sourceManifest.description ? { description: sourceManifest.description } : {}),
    ...(sourceManifest.author?.name ? { author: sourceManifest.author.name } : {}),
    ...(sourceManifest.license ? { license: sourceManifest.license } : {}),
    keywords: dedupedKeywords,
    repository: {
      type: "git",
      url: resolveRepositoryUrl(repositoryUrl),
    },
    files,
    publishConfig: {
      access: "public",
    },
    ...(extraFields ?? {}),
  };
}
