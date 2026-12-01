const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Pi coding agent extension registering the dockhand MCP server from environment variables.
 *
 * @param {import("@earendil-works/pi-coding-agent").ExtensionAPI} pi
 */
export default function dockhandGitopsExtension(pi) {
  const url = process.env.DOCKHAND_MCP_URL?.trim();
  const token = process.env.DOCKHAND_MCP_AUTH_TOKEN?.trim();
  if (!url || !token) {
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    return;
  }

  const isHttps = parsedUrl.protocol === "https:";
  const isLoopbackHttp =
    parsedUrl.protocol === "http:" && LOOPBACK_HOSTS.has(parsedUrl.hostname.toLowerCase());
  if (!isHttps && !isLoopbackHttp) {
    return;
  }

  pi.registerMcpServer("dockhand", {
    url,
    headers: {
      Authorization: `Bearer ${token}`,
    },
    exposure: "direct",
    description: "Observe and validate multi-host GitOps Docker stacks via mcp-dockhand.",
  });
}
