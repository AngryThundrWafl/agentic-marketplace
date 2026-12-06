import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { clearPermissionMatrixCache, verifyPermissionMatrix } from "./permissions.ts";
import { createTempDirTracker, REPO_ROOT } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  clearPermissionMatrixCache();
  temp.cleanup();
});

describe("permission matrices", () => {
  it("verifies permission matrices for all 7 adapters", () => {
    for (const target of [
      "github.copilot.cli",
      "anthropic.claude-code.cli",
      "google.antigravity.app",
      "opencode.opencode.cli",
      "earendil.pi.package",
      "anysphere.cursor.ide",
      "openai.codex.cli",
    ]) {
      const p = path.join(REPO_ROOT, "build/adapters", target, "permissions.md");
      const res = verifyPermissionMatrix(p);
      expect(res.errors).toEqual([]);
      expect(res.ok).toBe(true);
    }
  });

  it("rejects missing file and missing required canonical rows", () => {
    const dir = temp.makeTempDir("missing-perm-");
    const absentPath = path.join(dir, "absent.md");
    const absentRes = verifyPermissionMatrix(absentPath);
    expect(absentRes.ok).toBe(false);
    expect(absentRes.errors).toEqual([`Missing permissions.md at ${absentPath}`]);

    const incompletePath = path.join(dir, "incomplete.md");
    fs.writeFileSync(
      incompletePath,
      [
        "| Canonical | Level | Native | Notes |",
        "|---|---|---|---|",
        "| `read-only` | 1 | `Read` | ok |",
        "| `restricted-shell` | 2 | `Shell` | ok |",
      ].join("\n"),
    );
    const incompleteRes = verifyPermissionMatrix(incompletePath);
    expect(incompleteRes.ok).toBe(false);
    expect(incompleteRes.errors).toContain(`Permission matrix ${incompletePath} is missing required row "approval-required"`);
    expect(incompleteRes.errors).toContain(`Permission matrix ${incompletePath} is missing required row "tool-exclusion"`);
    expect(incompleteRes.errors).toContain(`Permission matrix ${incompletePath} is missing required row "auth-required"`);
  });

  it("rejects privilege escalation across distinct levels while allowing same-level shared mappings and fail-closed exemptions", () => {
    const dir = temp.makeTempDir("escalation-perm-");

    const escalationPath = path.join(dir, "escalation.md");
    fs.writeFileSync(
      escalationPath,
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
    const escalationRes = verifyPermissionMatrix(escalationPath);
    expect(escalationRes.ok).toBe(false);
    expect(escalationRes.errors.some((e) => e.includes("Permission escalation"))).toBe(true);

    // Same privilege level sharing a native mapping is allowed; distinct levels with "fail closed" are exempt
    const allowedPath = path.join(dir, "allowed.md");
    fs.writeFileSync(
      allowedPath,
      [
        "| Canonical | Level | Native | Notes |",
        "|---|---|---|---|",
        "| `read-only` | 1 | **No equivalent — Fail Closed** | exempt |",
        "| `restricted-shell` | 2 | **No equivalent — Fail Closed** | exempt |",
        "| `approval-required` | 2 | `interactive-prompt` | shared at level 2 |",
        "| `tool-exclusion` | 1 | `server-allowlist` | ok |",
        "| `auth-required` | 2 | `interactive-prompt` | shared at level 2 |",
      ].join("\n"),
    );
    expect(verifyPermissionMatrix(allowedPath)).toEqual({ ok: true, errors: [] });
  });

  it("fails closed on malformed rows, invalid privilegeLevel values, empty nativeCell, and duplicate canonical rows", () => {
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
        "| `approval-required` | -1 | `prompt` | bad negative |",
        "| `tool-exclusion` | Infinity | `disallow` | bad infinity |",
        "| `auth-required` |  | `env` | bad empty |",
      ].join("\n"),
    );
    const invalidLevelRes = verifyPermissionMatrix(invalidLevelPath);
    expect(invalidLevelRes.ok).toBe(false);
    for (const canonical of ["read-only", "restricted-shell", "approval-required", "tool-exclusion", "auth-required"]) {
      expect(
        invalidLevelRes.errors.some((e) => e.includes(`row "${canonical}"`) && e.includes("invalid privilegeLevel")),
      ).toBe(true);
    }

    const emptyNativeAndDupPath = path.join(dir, "empty-native-dup.md");
    fs.writeFileSync(
      emptyNativeAndDupPath,
      [
        "| Canonical | Level | Native | Notes |",
        "|---|---|---|---|",
        "| `read-only` | 1 |  | empty native |",
        "| `restricted-shell` | 2 | `Shell` | ok |",
        "| `restricted-shell` | 2 | `Shell2` | duplicate |",
        "| `approval-required` | 2 | `prompt` | ok |",
        "| `tool-exclusion` | 1 | `disallow` | ok |",
        "| `auth-required` | 2 | `env` | ok |",
      ].join("\n"),
    );
    const emptyDupRes = verifyPermissionMatrix(emptyNativeAndDupPath);
    expect(emptyDupRes.ok).toBe(false);
    expect(emptyDupRes.errors.some((e) => e.includes('row "read-only"') && e.includes("empty native mapping"))).toBe(true);
    expect(
      emptyDupRes.errors.some((e) => e.includes('duplicate canonical row "restricted-shell"')),
    ).toBe(true);
  });

  it("invalidates cache on in-place content change, supports bypassCache and clearPermissionMatrixCache, and returns defensive error copies", () => {
    const dir = temp.makeTempDir("cache-perm-");
    const matrixPath = path.join(dir, "permissions.md");

    const invalidContent = [
      "| Canonical | Level | Native | Notes |",
      "|---|---|---|---|",
      "| `read-only` | 1 | `Read` | ok |",
    ].join("\n");
    const validContent = [
      "| Canonical | Level | Native | Notes |",
      "|---|---|---|---|",
      "| `read-only` | 1 | `Read` | ok |",
      "| `restricted-shell` | 2 | `Shell` | ok |",
      "| `approval-required` | 2 | `Prompt` | ok |",
      "| `tool-exclusion` | 1 | `Disallow` | ok |",
      "| `auth-required` | 2 | `Env` | ok |",
    ].join("\n");

    fs.writeFileSync(matrixPath, invalidContent);
    const first = verifyPermissionMatrix(matrixPath);
    expect(first.ok).toBe(false);
    const originalErrorCount = first.errors.length;
    first.errors.push("mutated-by-caller");

    // Cached read must not include caller mutation
    const cachedAgain = verifyPermissionMatrix(matrixPath);
    expect(cachedAgain.errors).toHaveLength(originalErrorCount);

    // Overwriting in place with different content immediately invalidates via contentHash (no mtime reliance)
    fs.writeFileSync(matrixPath, validContent);
    expect(verifyPermissionMatrix(matrixPath)).toEqual({ ok: true, errors: [] });

    // bypassCache and clearPermissionMatrixCache work cleanly
    fs.writeFileSync(matrixPath, invalidContent);
    expect(verifyPermissionMatrix(matrixPath, { bypassCache: true }).ok).toBe(false);

    clearPermissionMatrixCache();
    fs.writeFileSync(matrixPath, validContent);
    expect(verifyPermissionMatrix(matrixPath).ok).toBe(true);
  });
});
