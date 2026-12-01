import YAML from "yaml";

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n([\s\S]*))?$/;

export function parseMarkdownFrontmatter(
  content: string,
): { meta: Record<string, unknown>; bodyLines: number } | null {
  const match = content.match(FRONTMATTER_RE);
  if (!match) return null;

  const rawYaml = match[1] ?? "";
  const body = match[2] ?? "";
  const bodyLines = body === "" ? 0 : body.split(/\r?\n/).length;

  if (rawYaml.trim() === "") {
    return { meta: {}, bodyLines };
  }

  let parsed: unknown;
  try {
    parsed = YAML.parse(rawYaml);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  return {
    meta: parsed as Record<string, unknown>,
    bodyLines,
  };
}
