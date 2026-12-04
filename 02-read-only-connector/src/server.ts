import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { READ_ONLY_ANNOTATIONS, resultSchema, tools } from "./tools.js";

export const SERVER_NAME = "ridgeline-bouldering-demo";

export function createServer(): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: "0.1.0" });

  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        outputSchema: resultSchema,
        annotations: { title: tool.title, ...READ_ONLY_ANNOTATIONS },
      },
      (args: unknown) => {
        const result = tool.execute(args);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result) }],
          structuredContent: result,
        };
      },
    );
  }

  return server;
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const server = createServer();
  await server.connect(new StdioServerTransport());
  // stdout carries the protocol only; anything human-readable goes to stderr.
  console.error(`${SERVER_NAME} is running on stdio`);
}
