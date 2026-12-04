/** Chart tools: the PNG/AI-view plot, plus the view's own data refresh. */

import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

import { api } from "../api.js";
import { buildChartGeometry, SERIES_COLORS, type ChartSeriesInput } from "../charts/layout.js";
import { saveChartPngBytes, saveChartSvg, svgToPng } from "../charts/render.js";
import { renderChartSvg } from "../charts/svg.js";
import { availableSpecs, resolveSpecs } from "../format.js";
import type { TimeSeries } from "../types.js";
import { seriesSummaryText } from "./biomarkers.js";
import { failure, READ_ONLY, run, type ContentBlock, type ToolResult } from "./register.js";

export const CHART_RESOURCE_URI = "ui://checkuptrack/biomarker-chart.html";

const CHART_WIDTH = 1100;
const CHART_HEIGHT = 420;

interface ChartPayload {
  title: string;
  width: number;
  height: number;
  normalized: boolean;
  series: Array<ChartSeriesInput & { color: string }>;
}

const SPECS_SCHEMA = z
  .array(z.string().min(1))
  .min(1)
  .describe("Biomarker names, e.g. ['Glucose','HbA1c'] — see list_biomarkers");
const START_SCHEMA = z.string().optional().describe("Earliest date, YYYY-MM-DD");
const END_SCHEMA = z.string().optional().describe("Latest date, YYYY-MM-DD");

async function loadChart(
  specs: string[],
  start_date?: string,
  end_date?: string,
  title?: string,
): Promise<{ payload: ChartPayload; note: string }> {
  const exams = await api.exams();
  const names = availableSpecs(exams);
  if (names.length === 0) {
    throw new Error("No biomarker results stored yet. Upload a lab report in the web app first.");
  }

  const { matched, missing } = resolveSpecs(specs, names);
  if (matched.length === 0) {
    throw new Error(
      `No biomarker matched ${specs.map((spec) => `“${spec}”`).join(", ")}. Available: ${names.join(", ")}`,
    );
  }

  const response = await api.timeSeries(matched, start_date, end_date);
  const series = response.series
    .filter((entry) => entry.points.length > 0)
    .map((entry, index) => ({
      spec: entry.spec,
      unit: entry.unit,
      points: entry.points,
      color: SERIES_COLORS[index % SERIES_COLORS.length],
    }));

  if (series.length === 0) {
    throw new Error(
      `No ${matched.join(", ")} results between ${start_date ?? "the first exam"} and ${
        end_date ?? "today"
      }.`,
    );
  }

  const geometry = buildChartGeometry(series, { width: CHART_WIDTH, height: CHART_HEIGHT });
  return {
    payload: {
      title: title?.trim() || series.map((entry) => entry.spec).join(" · "),
      width: CHART_WIDTH,
      height: CHART_HEIGHT,
      normalized: geometry.normalized,
      series,
    },
    note: missing.length > 0 ? `Ignored unknown biomarker names: ${missing.join(", ")}.` : "",
  };
}

async function plot(input: {
  specs: string[];
  start_date?: string;
  end_date?: string;
  title?: string;
}): Promise<{ payload: ChartPayload; content: ContentBlock[] }> {
  const { payload, note } = await loadChart(
    input.specs,
    input.start_date,
    input.end_date,
    input.title,
  );
  const geometry = buildChartGeometry(payload.series, {
    width: payload.width,
    height: payload.height,
  });
  const svg = renderChartSvg(geometry, {
    theme: "light",
    title: payload.title,
    legend: true,
  });

  const content: ContentBlock[] = [];
  const notes = [note];

  try {
    const png = svgToPng(svg);
    content.push({ type: "image", data: png.toString("base64"), mimeType: "image/png" });
    notes.push(`Chart image saved to ${await saveChartPngBytes(png, payload.title)}.`);
  } catch (error) {
    const path = await saveChartSvg(svg, payload.title);
    notes.push(
      `PNG rendering failed on this machine (${
        error instanceof Error ? error.message : String(error)
      }); the chart was saved as ${path}.`,
    );
  }

  const summary = seriesSummaryText(payload.series as TimeSeries[]);
  content.push({
    type: "text",
    text: [
      summary,
      notes.filter(Boolean).join(" "),
      "The image above is drawn from the API's own values; quote numbers from this summary, not from the picture.",
      "Hosts that support MCP Apps show the same chart as an interactive view.",
    ]
      .filter(Boolean)
      .join("\n\n"),
  });

  return { payload, content };
}

export function registerChartTools(server: McpServer): void {
  registerAppTool(
    server,
    "plot_biomarkers",
    {
      title: "Plot biomarker trends",
      description:
        "Chart one or more biomarkers over time and return the image plus per-series statistics (first/last, min/max, change, out-of-range count). " +
        "Values come straight from the API. Use list_biomarkers for exact names.",
      inputSchema: z.object({
        specs: SPECS_SCHEMA,
        start_date: START_SCHEMA,
        end_date: END_SCHEMA,
        title: z.string().max(120).optional().describe("Optional chart title"),
      }),
      annotations: READ_ONLY,
      _meta: { ui: { resourceUri: CHART_RESOURCE_URI } },
    },
    async (input) =>
      run(async () => {
        const { payload, content } = await plot(input);
        const result: ToolResult = {
          content,
          structuredContent: payload as unknown as Record<string, unknown>,
        };
        return result;
      }),
  );

  registerAppTool(
    server,
    "chart_data",
    {
      title: "Chart data (view)",
      description:
        "Refresh the plot's series for a different date range. Used by the chart view's range buttons; not shown to the model.",
      inputSchema: z.object({
        specs: SPECS_SCHEMA,
        start_date: START_SCHEMA,
        end_date: END_SCHEMA,
      }),
      annotations: READ_ONLY,
      _meta: { ui: { resourceUri: CHART_RESOURCE_URI, visibility: ["app"] } },
    },
    async (input) =>
      run(async () => {
        try {
          const { payload } = await loadChart(input.specs, input.start_date, input.end_date);
          return {
            content: [
              {
                type: "text" as const,
                text: `${payload.series.length} series, ${payload.series.reduce(
                  (total, entry) => total + entry.points.length,
                  0,
                )} points.`,
              },
            ],
            structuredContent: payload as unknown as Record<string, unknown>,
          };
        } catch (error) {
          return failure(error);
        }
      }),
  );
}
