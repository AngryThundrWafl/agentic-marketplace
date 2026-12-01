import fs from "node:fs";
import path from "node:path";

export interface ValidationIssue {
  code: string;
  message: string;
  file?: string;
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function isSuspiciousPathString(value: string): boolean {
  const decoded = decodeURIComponentSafe(value);
  if (
    value.includes("..") ||
    decoded.includes("..") ||
    path.isAbsolute(value) ||
    path.isAbsolute(decoded) ||
    /^[a-zA-Z]:[\\/]/.test(value) ||
    value.startsWith("\\\\")
  ) {
    return true;
  }
  return false;
}

export function isInsideRoot(resolvedTarget: string, resolvedRoot: string): boolean {
  const rel = path.relative(resolvedRoot, resolvedTarget);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function checkDirectoryContainment(rootDir: string, issues: ValidationIssue[], label = "root"): void {
  if (!fs.existsSync(rootDir)) return;
  const resolvedRoot = fs.realpathSync(rootDir);

  const walk = (currentDir: string): void => {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      let resolved: string;
      try {
        resolved = fs.realpathSync(fullPath);
      } catch (err) {
        issues.push({
          code: "CONTAINMENT_UNRESOLVABLE",
          message: `Unresolvable path or broken symlink in ${label}: ${fullPath} (${String(err)})`,
          file: fullPath,
        });
        continue;
      }

      if (!isInsideRoot(resolved, resolvedRoot)) {
        issues.push({
          code: "CONTAINMENT_ESCAPE",
          message: `Path escapes ${label} (${resolvedRoot}): ${fullPath} -> ${resolved}`,
          file: fullPath,
        });
        continue;
      }

      const stat = fs.lstatSync(fullPath);
      if (stat.isDirectory()) {
        walk(fullPath);
      }
    }
  };

  walk(rootDir);
}
