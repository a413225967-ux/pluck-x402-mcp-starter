// Prints the official MCP server wiring in the three shapes people actually paste.
import { MCP } from "../src/pluck.mjs";
console.log("Claude Code / Claude CLI:");
console.log("  " + MCP.claudeCli);
console.log("\nClaude Desktop / Cursor (mcpServers json):");
console.log(JSON.stringify(MCP.json, null, 2));
console.log("\nRaw endpoint: " + MCP.url + " (Streamable HTTP, server name com.plucklive/pluck)");
