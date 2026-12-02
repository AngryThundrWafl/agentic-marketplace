import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { verifyPermissionMatrix } from "./permissions.ts";
import { createTempDirTracker, REPO_ROOT } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("permission matrices", () => {
  it("verifies permission matrices for all adapters and rejects privilege escalation", () => {
    for (const target of [
      "github.copilot.cli",
      "anthropic.claude-code.cli",
      "google.antigravity.app",
      "opencode.opencode.cli",
      "earendil.pi.package",
    ]) {
      const p = path.join(REPO_ROOT, "build/adapters", target, "permissions.md");
      const res = verifyPermissionMatrix(p);
      expect(res.errors).toEqual([]);
      expect(res.ok).toBe(true);
    }

    const badMatrixDir = temp.makeTempDir("bad-perm-");
    const badPath = path.join(badMatrixDir, "permissions.md");
    fs.writeFileSync(
      badPath,
      [
        "| Canonical | Level | Native | Notes |",
        "|---|---|---|---|",
        "| `read-only` | 1 | `Bash(*)` | bad |",
        "| `restricted-shell` | 2 | `Bash(*)` | bad |",
        "| `approval-required` | 2 | `prompt` | ok |",
        "| `tool-exclusion` | 1 | `disallow` | ok |",
        "| `auth-required` | 2 | `env` | ok |",
      ].join("\n"),
    );
    const badRes = verifyPermissionMatrix(badPath);
    expect(badRes.ok).toBe(false);
    expect(badRes.errors.some((e) => e.includes("Permission escalation"))).toBe(true);
  });

  it("fails closed on malformed permission matrix rows (3-column rows and non-positive or non-numeric levels)", () => {
    const dir = temp.makeTempDir("malformed-perm-");

    const threeColPath = path.join(dir, "three-col.md");
    fs.writeFileSync(
      threeColPath,
      [
        "| Canonical | Level | Native |",
        "|---|---|---|",
        "| `read-only` | 1 | `Read` |",
        "| `restricted-shell` | 2 | `Shell` | ok |",
        "| `approval-required` | 3 | `prompt` | ok |",
        "| `tool-exclusion` | 4 | `disallow` | ok |",
        "| `auth-required` | 5 | `env` | ok |",
      ].join("\n"),
    );
    const threeColRes = verifyPermissionMatrix(threeColPath);
    expect(threeColRes.ok).toBe(false);
    expect(threeColRes.errors.some((e) => e.includes("at least 4 columns"))).toBe(true);

    const invalidLevelPath = path.join(dir, "invalid-level.md");
    fs.writeFileSync(
      invalidLevelPath,
      [
        "| Canonical | Level | Native | Notes |",
        "|---|---|---|---|",
        "| `read-only` | abc | `Read` | bad NaN |",
        "| `restricted-shell` | 0 | `Shell` | bad zero |",
        "| `approval-required` | 2 | `prompt` | ok |",
        "| `tool-exclusion` | 3 | `disallow` | ok |",
        "| `auth-required` | 4 | `env` | ok |",
      ].join("\n"),
    );
    const invalidLevelRes = verifyPermissionMatrix(invalidLevelPath);
    expect(invalidLevelRes.ok).toBe(false);
    expect(invalidLevelRes.errors.some((e) => e.includes('row "read-only"') && e.includes("invalid privilegeLevel"))).toBe(
      true,
    );
    expect(
      invalidLevelRes.errors.some((e) => e.includes('row "restricted-shell"') && e.includes("invalid privilegeLevel")),
    ).toBe(true);
  });
});
