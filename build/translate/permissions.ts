import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const REQUIRED_CANONICAL_PERMISSIONS = [
  "read-only",
  "restricted-shell",
  "approval-required",
  "tool-exclusion",
  "auth-required",
] as const;

export interface PermissionRow {
  canonical: string;
  privilegeLevel: number;
  nativeMapping: string;
}

export interface VerifyPermissionMatrixOptions {
  bypassCache?: boolean;
}

const permissionMatrixCache = new Map<
  string,
  { contentHash: string; result: { ok: boolean; errors: string[] } }
>();

export function clearPermissionMatrixCache(): void {
  permissionMatrixCache.clear();
}

export function verifyPermissionMatrix(
  permissionsMdPath: string,
  options: VerifyPermissionMatrixOptions = {},
): { ok: boolean; errors: string[] } {
  if (!fs.existsSync(permissionsMdPath)) {
    return { ok: false, errors: [`Missing permissions.md at ${permissionsMdPath}`] };
  }

  const resolvedPath = path.resolve(permissionsMdPath);
  const rawContent = fs.readFileSync(resolvedPath, "utf8");
  const contentHash = crypto.createHash("sha256").update(rawContent).digest("hex");
  if (!options.bypassCache) {
    const cached = permissionMatrixCache.get(resolvedPath);
    if (cached && cached.contentHash === contentHash) {
      return { ok: cached.result.ok, errors: [...cached.result.errors] };
    }
  }

  const errors: string[] = [];
  const lines = rawContent.split(/\r?\n/);
  const rows: PermissionRow[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    if (!line.startsWith("|")) continue;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells.length === 0) continue;
    const first = cells[0]?.replace(/`/g, "") ?? "";
    if (!REQUIRED_CANONICAL_PERMISSIONS.includes(first as (typeof REQUIRED_CANONICAL_PERMISSIONS)[number])) {
      continue;
    }
    if (seen.has(first)) {
      errors.push(`Permission matrix ${permissionsMdPath} has duplicate canonical row "${first}"`);
      continue;
    }
    seen.add(first);
    if (cells.length < 4) {
      errors.push(
        `Permission matrix ${permissionsMdPath} row "${first}" must have at least 4 columns (got ${cells.length})`,
      );
      continue;
    }
    const levelCell = Number(cells[1]);
    if (!Number.isFinite(levelCell) || levelCell <= 0) {
      errors.push(
        `Permission matrix ${permissionsMdPath} row "${first}" has invalid privilegeLevel "${cells[1] ?? ""}" (must be a positive number)`,
      );
      continue;
    }
    const nativeCell = cells[2] ?? "";
    if (nativeCell.length === 0) {
      errors.push(
        `Permission matrix ${permissionsMdPath} row "${first}" has empty native mapping`,
      );
      continue;
    }
    rows.push({
      canonical: first,
      privilegeLevel: levelCell,
      nativeMapping: nativeCell,
    });
  }

  for (const req of REQUIRED_CANONICAL_PERMISSIONS) {
    if (!seen.has(req)) {
      errors.push(`Permission matrix ${permissionsMdPath} is missing required row "${req}"`);
    }
  }

  // Check that two distinct privilege levels do not collapse to the same non-fail-closed native mapping
  const byNative = new Map<string, PermissionRow[]>();
  for (const row of rows) {
    if (row.nativeMapping.toLowerCase().includes("fail closed")) continue;
    const list = byNative.get(row.nativeMapping) ?? [];
    list.push(row);
    byNative.set(row.nativeMapping, list);
  }
  for (const [nativeMapping, grouped] of byNative.entries()) {
    const levels = new Set(grouped.map((g) => g.privilegeLevel));
    if (levels.size > 1) {
      errors.push(
        `Permission escalation in ${permissionsMdPath}: distinct privilege levels map to "${nativeMapping}"`,
      );
    }
  }

  const result = { ok: errors.length === 0, errors };
  permissionMatrixCache.set(resolvedPath, {
    contentHash,
    result: { ok: result.ok, errors: [...result.errors] },
  });
  return result;
}
