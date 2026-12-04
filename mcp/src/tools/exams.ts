/** Exam tools: overview, listing, one exam, and text search. */

import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

import { api } from "../api.js";
import { formatDate, formatNumber } from "../format.js";
import type { Exam } from "../types.js";
import { READ_ONLY, run, text, type ToolResult } from "./register.js";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function abnormalCount(exam: Exam): number {
  return exam.biomarkers.filter((biomarker) => biomarker.is_abnormal).length;
}

function examLine(exam: Exam): string {
  const abnormal = abnormalCount(exam);
  const parts = [
    `#${exam.id}`,
    formatDate(exam.date_performed),
    exam.title,
    `${exam.biomarkers.length} result${exam.biomarkers.length === 1 ? "" : "s"}`,
  ];
  if (abnormal > 0) parts.push(`${abnormal} out of range`);
  if (exam.laboratory) parts.push(exam.laboratory);
  if (exam.processing && exam.processing.status === "failed") parts.push("extraction failed");
  return `- ${parts.join(" · ")}`;
}

function examResults(exam: Exam): string {
  if (exam.biomarkers.length === 0) {
    return "No results stored for this exam.";
  }
  const rows = exam.biomarkers.map((biomarker) => {
    const value = `${formatNumber(biomarker.value)}${biomarker.unit ? ` ${biomarker.unit}` : ""}`;
    const range = biomarker.reference_range ? ` (ref ${biomarker.reference_range})` : "";
    const flag = biomarker.is_abnormal ? " **out of range**" : "";
    return `- ${biomarker.biomarker_name}: ${value}${range}${flag}`;
  });
  return rows.join("\n");
}

async function overview(): Promise<ToolResult> {
  const [exams, medications] = await Promise.all([api.exams(), api.medications()]);
  if (exams.length === 0 && medications.length === 0) {
    return text(
      "No exams or medications stored yet. Upload a lab report in the CheckUpTrack web app first.",
    );
  }

  const ordered = [...exams].sort((a, b) => a.date_performed.localeCompare(b.date_performed));
  const latest = ordered.at(-1);
  const today = todayIso();
  const active = medications.filter(
    (medication) =>
      medication.start_date <= today && (!medication.end_date || medication.end_date >= today),
  );
  const abnormal = exams.flatMap((exam) =>
    exam.biomarkers
      .filter((biomarker) => biomarker.is_abnormal)
      .map((biomarker) => ({ exam, biomarker })),
  );

  const lines = [
    "# CheckUpTrack overview",
    `- Exams: ${exams.length}${
      ordered.length > 0
        ? ` (${formatDate(ordered[0].date_performed)} → ${formatDate(ordered[ordered.length - 1].date_performed)})`
        : ""
    }`,
  ];
  if (latest) {
    lines.push(
      `- Latest exam: ${latest.title} on ${formatDate(latest.date_performed)} — ${latest.biomarkers.length} results, ${abnormalCount(latest)} out of range`,
    );
  }
  lines.push(
    `- Medications: ${medications.length} course${medications.length === 1 ? "" : "s"}, ${active.length} active today`,
    `- Out-of-range results across all exams: ${abnormal.length}`,
  );

  if (active.length > 0) {
    lines.push("", "## Active medications");
    for (const medication of active) {
      lines.push(
        `- ${medication.name} ${medication.dosage}, ${medication.frequency_per_day}×/day since ${formatDate(medication.start_date)}${medication.end_date ? ` (until ${formatDate(medication.end_date)})` : ""}`,
      );
    }
  }

  if (abnormal.length > 0) {
    lines.push("", "## Most recent out-of-range results");
    const recent = abnormal
      .sort((a, b) => b.exam.date_performed.localeCompare(a.exam.date_performed))
      .slice(0, 12);
    for (const { exam, biomarker } of recent) {
      lines.push(
        `- ${biomarker.biomarker_name}: ${formatNumber(biomarker.value)} ${biomarker.unit}${
          biomarker.reference_range ? ` (ref ${biomarker.reference_range})` : ""
        } — ${formatDate(exam.date_performed)}, ${exam.title}`,
      );
    }
    if (abnormal.length > recent.length) {
      lines.push(`- …and ${abnormal.length - recent.length} more (see list_exams).`);
    }
  }

  lines.push(
    "",
    "Next: `list_exams`, `get_exam`, `list_biomarkers`, `plot_biomarkers`, `list_medications`, `get_calendar`.",
  );
  return text(lines.join("\n"));
}

export function registerExamTools(server: McpServer): void {
  server.registerTool(
    "get_health_overview",
    {
      title: "Health overview",
      description:
        "One-call summary of the signed-in user's data: exam count and date span, latest exam, active medications and the most recent out-of-range results.",
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    async () => run(overview),
  );

  server.registerTool(
    "list_exams",
    {
      title: "List exams",
      description:
        "List the user's lab exams, newest first, with date, number of results and how many are out of range. Use get_exam for one exam's results.",
      inputSchema: z.object({
        since: z.string().optional().describe("Earliest exam date, YYYY-MM-DD"),
        until: z.string().optional().describe("Latest exam date, YYYY-MM-DD"),
        abnormal_only: z
          .boolean()
          .optional()
          .describe("Only exams that contain at least one out-of-range result"),
        limit: z.number().int().min(1).max(200).optional().describe("Maximum exams to return (default 25)"),
      }),
      annotations: READ_ONLY,
    },
    async (input) =>
      run(async () => {
        const exams = await api.exams();
        const filtered = exams
          .filter((exam) => !input.since || exam.date_performed >= input.since)
          .filter((exam) => !input.until || exam.date_performed <= input.until)
          .filter((exam) => !input.abnormal_only || abnormalCount(exam) > 0)
          .sort((a, b) => b.date_performed.localeCompare(a.date_performed));

        if (filtered.length === 0) return text("No exams match those filters.");

        const limit = input.limit ?? 25;
        const shown = filtered.slice(0, limit);
        const lines = [
          `# ${filtered.length} exam${filtered.length === 1 ? "" : "s"}${
            shown.length < filtered.length ? ` (showing ${shown.length})` : ""
          }`,
          ...shown.map(examLine),
        ];
        return text(lines.join("\n"));
      }),
  );

  server.registerTool(
    "get_exam",
    {
      title: "Get exam results",
      description:
        "Return one exam's details and every biomarker result, including units, reference ranges and out-of-range flags.",
      inputSchema: z.object({
        exam_id: z.number().int().positive().describe("Exam id from list_exams"),
      }),
      annotations: READ_ONLY,
    },
    async ({ exam_id }) =>
      run(async () => {
        const exam = await api.exam(exam_id);
        const header = [
          `# ${exam.title}`,
          `- Date: ${formatDate(exam.date_performed)}`,
          exam.laboratory ? `- Laboratory: ${exam.laboratory}` : "",
          `- Results: ${exam.biomarkers.length} (${abnormalCount(exam)} out of range)`,
          exam.extraction_error ? `- Extraction warning: ${exam.extraction_error}` : "",
          "",
          "## Results",
        ]
          .filter((line) => line !== "")
          .join("\n");
        return text(`${header}\n${examResults(exam)}`);
      }),
  );

  server.registerTool(
    "search_exams",
    {
      title: "Search exams",
      description:
        "Full-text search across exam titles, laboratories and biomarker names/values. Returns matching exams with result counts.",
      inputSchema: z.object({
        query: z.string().min(1).describe("Text to look for, e.g. 'glucose' or 'thyroid'"),
      }),
      annotations: READ_ONLY,
    },
    async ({ query }) =>
      run(async () => {
        const exams = await api.searchExams(query.trim());
        if (exams.length === 0) return text(`No exams match “${query}”.`);
        return text(
          [`# ${exams.length} match${exams.length === 1 ? "" : "es"} for “${query}”`, ...exams.map(examLine)].join(
            "\n",
          ),
        );
      }),
  );
}
