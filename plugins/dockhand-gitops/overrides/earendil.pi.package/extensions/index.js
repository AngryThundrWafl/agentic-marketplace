import { registerDeclaredMcpServers } from "./mcp-runtime.js";

/**
 * Pi coding agent extension registering the dockhand MCP server from environment variables.
 *
 * @param {import("@earendil-works/pi-coding-agent").ExtensionAPI} pi
 */
export default function dockhandGitopsExtension(pi) {
  registerDeclaredMcpServers(pi, {
    dockhand: {
      type: "streamable-http",
      url: "${DOCKHAND_MCP_URL}",
      headers: {
        Authorization: "Bearer ${DOCKHAND_MCP_AUTH_TOKEN}",
      },
      exposure: "direct",
      description: "Observe and validate multi-host GitOps Docker stacks via mcp-dockhand.",
    },
  });
}
