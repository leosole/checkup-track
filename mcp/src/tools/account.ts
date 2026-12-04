/** Account tool: which account the configured API token belongs to. */

import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

import { api } from "../api.js";
import { API_URL } from "../config.js";
import { READ_ONLY, run, text, type ToolResult } from "./register.js";

async function whoami(): Promise<ToolResult> {
  const user = await api.me();
  return text(
    [
      `CHECKUPTRACK_TOKEN belongs to ${user.name} <${user.email}> on ${API_URL}.`,
      "Access is read-only: this server exposes no tools that change records.",
    ].join("\n"),
  );
}

export function registerAccountTools(server: McpServer): void {
  server.registerTool(
    "whoami",
    {
      title: "Who am I",
      description:
        "Show which CheckUpTrack account the configured API token belongs to.",
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    async () => run(whoami),
  );
}
