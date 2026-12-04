/** Biomarker tools: the catalog of markers, and their values over time. */

import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

import { api } from "../api.js";
import {
  availableSpecs,
  formatDate,
  formatNumber,
  percentChange,
  resolveSpecs,
} from "../format.js";
import type { TimeSeries } from "../types.js";
import { READ_ONLY, run, text, type ToolResult } from "./register.js";

interface CatalogEntry {
  name: string;
  units: string[];
  count: number;
  abnormal_count: number;
  latest: { date: string; value: number; unit: string; reference_range: string | null } | null;
}

export function catalog(exams: Awaited<ReturnType<typeof api.exams>>): CatalogEntry[] {
  const entries = new Map<string, CatalogEntry>();
  for (const exam of exams) {
    for (const biomarker of exam.biomarkers) {
      const key = biomarker.biomarker_name.trim().toLowerCase();
      if (!key) continue;
      const entry =
        entries.get(key) ??
        ({
          name: biomarker.biomarker_name.trim(),
          units: [],
          count: 0,
          abnormal_count: 0,
          latest: null,
        } satisfies CatalogEntry);
      entry.count += 1;
      if (biomarker.is_abnormal) entry.abnormal_count += 1;
      const unit = biomarker.unit.trim();
      if (unit && !entry.units.includes(unit)) entry.units.push(unit);
      if (!entry.latest || exam.date_performed >= entry.latest.date) {
        entry.latest = {
          date: exam.date_performed,
          value: biomarker.value,
          unit,
          reference_range: biomarker.reference_range,
        };
      }
      entries.set(key, entry);
    }
  }
  return [...entries.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function seriesBlock(series: TimeSeries, limit = 40): string {
  const points = series.points;
  if (points.length === 0) return `## ${series.spec}\nNo results.`;
  const values = points.map((point) => point.value);
  const first = points[0];
  const last = points[points.length - 1];
  const change = percentChange(first.value, last.value);
  const abnormal = points.filter((point) => point.is_abnormal).length;

  const lines = [
    `## ${series.spec}${series.unit ? ` (${series.unit})` : ""}`,
    `- points: ${points.length} (${first.date} → ${last.date})`,
    `- first: ${formatNumber(first.value)}, last: ${formatNumber(last.value)}${
      change === null ? "" : ` (${change >= 0 ? "+" : ""}${change.toFixed(1)}%)`
    }`,
    `- min: ${formatNumber(Math.min(...values))}, max: ${formatNumber(Math.max(...values))}`,
    `- out of range: ${abnormal} of ${points.length}`,
  ];
  lines.push("", "| date | value | reference | exam | flag |", "| --- | --- | --- | --- | --- |");
  for (const point of points.slice(-limit)) {
    lines.push(
      `| ${point.date} | ${formatNumber(point.value)} | ${point.reference_range ?? "—"} | ${point.exam_title} | ${
        point.is_abnormal ? "out of range" : "in range"
      } |`,
    );
  }
  if (points.length > limit) {
    lines.push(`| … | ${points.length - limit} earlier points omitted | | | |`);
  }
  return lines.join("\n");
}

export function registerBiomarkerTools(server: McpServer): void {
  server.registerTool(
    "list_biomarkers",
    {
      title: "List biomarkers",
      description:
        "List every biomarker the user has results for, with units, result count, latest value and date, reference range and how often it was out of range. Use the returned names with get_biomarker_series and plot_biomarkers.",
      inputSchema: z.object({
        query: z.string().optional().describe("Only markers whose name contains this text"),
      }),
      annotations: READ_ONLY,
    },
    async ({ query }) =>
      run(async () => {
        const entries = catalog(await api.exams());
        const filter = (query ?? "").trim().toLowerCase();
        const shown = filter
          ? entries.filter((entry) => entry.name.toLowerCase().includes(filter))
          : entries;
        if (shown.length === 0) {
          return text(
            filter
              ? `No biomarker matches “${query}”.`
              : "No biomarker results yet. Upload a lab report in the web app first.",
          );
        }
        const lines = [
          `# ${shown.length} biomarker${shown.length === 1 ? "" : "s"}`,
          ...shown.map((entry) => {
            const unit = entry.units.length > 0 ? ` (${entry.units.join(" / ")})` : "";
            const latest = entry.latest
              ? `, latest ${formatNumber(entry.latest.value)}${entry.latest.unit ? ` ${entry.latest.unit}` : ""} on ${formatDate(entry.latest.date)}${
                  entry.latest.reference_range ? `, ref ${entry.latest.reference_range}` : ""
                }`
              : "";
            return `- ${entry.name}${unit}: ${entry.count} result${entry.count === 1 ? "" : "s"}${latest}, ${entry.abnormal_count} out of range`;
          }),
        ];
        return text(lines.join("\n"));
      }),
  );

  server.registerTool(
    "get_biomarker_series",
    {
      title: "Get biomarker time series",
      description:
        "Chronological values for one or more biomarkers, with reference ranges and out-of-range flags. Names are matched case-insensitively.",
      inputSchema: z.object({
        specs: z.array(z.string().min(1)).min(1).describe("Biomarker names, e.g. ['Glucose','HbA1c']"),
        start_date: z.string().optional().describe("Earliest date, YYYY-MM-DD"),
        end_date: z.string().optional().describe("Latest date, YYYY-MM-DD"),
      }),
      annotations: READ_ONLY,
    },
    async ({ specs, start_date, end_date }) =>
      run(async () => {
        const exams = await api.exams();
        const names = availableSpecs(exams);
        if (names.length === 0) return text("No biomarker results stored yet.");

        const { matched, missing } = resolveSpecs(specs, names);
        if (matched.length === 0) {
          return text(
            `No biomarker matched ${specs.map((spec) => `“${spec}”`).join(", ")}. Available markers:\n${names
              .map((name) => `- ${name}`)
              .join("\n")}`,
          );
        }

        const response = await api.timeSeries(matched, start_date, end_date);
        const blocks = response.series
          .filter((series) => series.points.length > 0)
          .map((series) => seriesBlock(series));
        const notes = [
          missing.length > 0 ? `Ignored unknown names: ${missing.join(", ")}.` : "",
          blocks.length === 0 ? "No results in that date range." : "",
        ]
          .filter(Boolean)
          .join("\n");
        return text([...blocks, notes].filter(Boolean).join("\n\n"));
      }),
  );
}

export function seriesSummaryText(series: TimeSeries[]): string {
  return series.map((entry) => seriesBlock(entry, 5)).join("\n\n");
}

export type { ToolResult };
