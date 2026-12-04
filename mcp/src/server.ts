/** Builds the MCP server: read-only tools plus the MCP App chart resource. */

import { readFile } from "node:fs/promises";

import { registerAppResource, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";

import { CHART_HTML_PATH } from "./config.js";
import { registerAccountTools } from "./tools/account.js";
import { registerBiomarkerTools } from "./tools/biomarkers.js";
import { CHART_RESOURCE_URI, registerChartTools } from "./tools/charts.js";
import { registerDocumentTools } from "./tools/documents.js";
import { registerExamTools } from "./tools/exams.js";
import { registerMedicationTools } from "./tools/medications.js";
import { registerTimelineTools } from "./tools/timeline.js";

async function chartHtml(): Promise<string> {
  try {
    return await readFile(CHART_HTML_PATH, "utf8");
  } catch {
    throw new Error(
      `The chart view is missing (${CHART_HTML_PATH}). Run "npm --prefix mcp run build" to bundle it.`,
    );
  }
}

export function createServer(): McpServer {
  const server = new McpServer({ name: "checkuptrack", version: "1.0.0" });

  registerAccountTools(server);
  registerExamTools(server);
  registerDocumentTools(server);
  registerBiomarkerTools(server);
  registerMedicationTools(server);
  registerTimelineTools(server);
  registerChartTools(server);

  registerAppResource(
    server,
    "CheckUpTrack biomarker chart",
    CHART_RESOURCE_URI,
    {
      description: "Interactive biomarker trend chart used by plot_biomarkers.",
      _meta: {
        ui: {
          prefersBorder: true,
          csp: { connectDomains: [], resourceDomains: [] },
        },
      },
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: RESOURCE_MIME_TYPE,
          text: await chartHtml(),
        },
      ],
    }),
  );

  return server;
}
