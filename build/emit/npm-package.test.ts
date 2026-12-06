import { afterEach, describe, expect, it } from "vitest";
import {
  buildNpmPackageJson,
  DEFAULT_NPM_SCOPE,
  DEFAULT_REPOSITORY_URL,
  resolveNpmScope,
  resolveRepositoryUrl,
} from "./npm-package.ts";

const originalScope = process.env.NPM_PACKAGE_SCOPE;
const originalRepoUrl = process.env.NPM_PACKAGE_REPOSITORY_URL;

afterEach(() => {
  if (originalScope === undefined) {
    delete process.env.NPM_PACKAGE_SCOPE;
  } else {
    process.env.NPM_PACKAGE_SCOPE = originalScope;
  }

  if (originalRepoUrl === undefined) {
    delete process.env.NPM_PACKAGE_REPOSITORY_URL;
  } else {
    process.env.NPM_PACKAGE_REPOSITORY_URL = originalRepoUrl;
  }
});

describe("npm package helpers", () => {
  it("resolves npm scope from override, env var, or default with blank-string fallback", () => {
    delete process.env.NPM_PACKAGE_SCOPE;
    expect(resolveNpmScope()).toBe(DEFAULT_NPM_SCOPE);

    process.env.NPM_PACKAGE_SCOPE = "  @env-scope  ";
    expect(resolveNpmScope()).toBe("@env-scope");
    expect(resolveNpmScope("  @override-scope  ")).toBe("@override-scope");

    process.env.NPM_PACKAGE_SCOPE = "   ";
    expect(resolveNpmScope()).toBe(DEFAULT_NPM_SCOPE);
    expect(resolveNpmScope("   ")).toBe(DEFAULT_NPM_SCOPE);
  });

  it("resolves repository URL from override, env var, or default with blank-string fallback", () => {
    delete process.env.NPM_PACKAGE_REPOSITORY_URL;
    expect(resolveRepositoryUrl()).toBe(DEFAULT_REPOSITORY_URL);

    process.env.NPM_PACKAGE_REPOSITORY_URL = "  https://github.com/example/env.git  ";
    expect(resolveRepositoryUrl()).toBe("https://github.com/example/env.git");
    expect(resolveRepositoryUrl("  https://github.com/example/override.git  ")).toBe(
      "https://github.com/example/override.git",
    );

    process.env.NPM_PACKAGE_REPOSITORY_URL = "   ";
    expect(resolveRepositoryUrl()).toBe(DEFAULT_REPOSITORY_URL);
    expect(resolveRepositoryUrl("")).toBe(DEFAULT_REPOSITORY_URL);
  });

  it("builds package.json with optional fields, deduplicated keywords, repository override, and extraFields", () => {
    delete process.env.NPM_PACKAGE_REPOSITORY_URL;

    const fullPkg = buildNpmPackageJson({
      packageName: "@scope/demo-plugin",
      sourceManifest: {
        name: "demo-plugin",
        version: "1.2.3",
        description: "Demo description",
        author: { name: "Jane Doe", email: "jane@example.com" },
        license: "MIT",
        keywords: ["alpha", "shared", "beta"],
      },
      keywords: ["pi-package", "shared"],
      files: ["dist", "README.md"],
      repositoryUrl: "git+https://github.com/org/custom.git",
      extraFields: {
        main: "dist/index.js",
        pi: { extensions: ["./extensions"] },
      },
    });

    expect(fullPkg).toEqual({
      name: "@scope/demo-plugin",
      version: "1.2.3",
      description: "Demo description",
      author: "Jane Doe",
      license: "MIT",
      keywords: ["pi-package", "shared", "alpha", "beta"],
      repository: {
        type: "git",
        url: "git+https://github.com/org/custom.git",
      },
      files: ["dist", "README.md"],
      publishConfig: {
        access: "public",
      },
      main: "dist/index.js",
      pi: { extensions: ["./extensions"] },
    });

    const minimalPkg = buildNpmPackageJson({
      packageName: "@scope/minimal",
      sourceManifest: { name: "minimal" },
      keywords: ["opencode-plugin"],
      files: ["index.js"],
    });

    expect(minimalPkg).toEqual({
      name: "@scope/minimal",
      keywords: ["opencode-plugin"],
      repository: {
        type: "git",
        url: DEFAULT_REPOSITORY_URL,
      },
      files: ["index.js"],
      publishConfig: {
        access: "public",
      },
    });
    expect("version" in minimalPkg).toBe(false);
    expect("description" in minimalPkg).toBe(false);
    expect("author" in minimalPkg).toBe(false);
    expect("license" in minimalPkg).toBe(false);
  });
});
