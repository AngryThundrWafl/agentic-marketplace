import fs from "node:fs";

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

const permissionMatrixCache = new Map<
  string,
  { mtimeMs: number; result: { ok: boolean; errors: string[] } }
>();

export function verifyPermissionMatrix(permissionsMdPath: string): { ok: boolean; errors: string[] } {
  if (!fs.existsSync(permissionsMdPath)) {
    return { ok: false, errors: [`Missing permissions.md at ${permissionsMdPath}`] };
  }

  const mtimeMs = fs.statSync(permissionsMdPath).mtimeMs;
  const cached = permissionMatrixCache.get(permissionsMdPath);
  if (cached && cached.mtimeMs === mtimeMs) {
    return { ok: cached.result.ok, errors: [...cached.result.errors] };
  }

  const errors: string[] = [];
  const lines = fs.readFileSync(permissionsMdPath, "utf8").split(/\r?\n/);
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
  permissionMatrixCache.set(permissionsMdPath, {
    mtimeMs,
    result: { ok: result.ok, errors: [...result.errors] },
  });
  return result;
}
