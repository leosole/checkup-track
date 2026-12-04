/** Timeline tools: calendar entries and symptoms. */

import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

import { api } from "../api.js";
import { formatDate } from "../format.js";
import { READ_ONLY, run, text } from "./register.js";

export function registerTimelineTools(server: McpServer): void {
  server.registerTool(
    "get_calendar",
    {
      title: "Get calendar",
      description:
        "Exams, medication periods and symptom occurrences on one timeline. Optionally restrict to items overlapping a date range.",
      inputSchema: z.object({
        start_date: z.string().optional().describe("YYYY-MM-DD; default is no lower bound"),
        end_date: z.string().optional().describe("YYYY-MM-DD; default is no upper bound"),
      }),
      annotations: READ_ONLY,
    },
    async ({ start_date, end_date }) =>
      run(async () => {
        const calendar = await api.calendar();
        const within = (start: string, end?: string | null): boolean => {
          const last = end ?? start;
          if (start_date && last < start_date) return false;
          if (end_date && start > end_date) return false;
          return true;
        };

        const exams = calendar.exams.filter((exam) => within(exam.date));
        const medications = calendar.medications.filter((medication) =>
          within(medication.start_date, medication.end_date),
        );
        const symptoms = calendar.symptoms.filter((symptom) =>
          within(symptom.start_date, symptom.end_date),
        );

        if (exams.length + medications.length + symptoms.length === 0) {
          return text("Nothing on the calendar for that range.");
        }

        const lines = ["# Timeline"];
        if (exams.length > 0) {
          lines.push("", "## Exams");
          for (const exam of exams) {
            lines.push(`- ${exam.date} · ${exam.title} (#${exam.id})`);
          }
        }
        if (medications.length > 0) {
          lines.push("", "## Medications");
          for (const medication of medications) {
            lines.push(
              `- ${formatDate(medication.start_date)} → ${
                medication.end_date ? formatDate(medication.end_date) : "ongoing"
              } · ${medication.name} ${medication.dosage}, ${medication.frequency_per_day}×/day`,
            );
          }
        }
        if (symptoms.length > 0) {
          lines.push("", "## Symptoms");
          for (const symptom of symptoms) {
            lines.push(
              `- ${formatDate(symptom.start_date)}${
                symptom.end_date ? ` → ${formatDate(symptom.end_date)}` : ""
              } · ${symptom.title}${symptom.observation ? ` — ${symptom.observation}` : ""}`,
            );
          }
        }
        return text(lines.join("\n"));
      }),
  );

  server.registerTool(
    "list_symptoms",
    {
      title: "List symptoms",
      description:
        "Group the user's logged symptom occurrences by title, with how many times each was logged and when it last happened.",
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    async () =>
      run(async () => {
        const calendar = await api.calendar();
        if (calendar.symptoms.length === 0) {
          return text("No symptoms logged yet.");
        }

        const grouped = new Map<
          string,
          { title: string; count: number; first: string; last: string; observations: string[] }
        >();
        for (const symptom of calendar.symptoms) {
          const key = symptom.title.trim().toLowerCase();
          const entry =
            grouped.get(key) ??
            { title: symptom.title, count: 0, first: symptom.start_date, last: symptom.start_date, observations: [] };
          entry.count += 1;
          if (symptom.start_date < entry.first) entry.first = symptom.start_date;
          if (symptom.start_date > entry.last) entry.last = symptom.start_date;
          if (symptom.observation) entry.observations.push(symptom.observation);
          grouped.set(key, entry);
        }

        const lines = [`# ${grouped.size} symptom${grouped.size === 1 ? "" : "s"}`];
        for (const entry of [...grouped.values()].sort((a, b) => b.last.localeCompare(a.last))) {
          lines.push(
            `- ${entry.title}: ${entry.count} occurrence${entry.count === 1 ? "" : "s"}, ${formatDate(
              entry.first,
            )} → ${formatDate(entry.last)}${entry.observations.length > 0 ? ` · notes: ${entry.observations.slice(-3).join("; ")}` : ""}`,
          );
        }
        return text(lines.join("\n"));
      }),
  );
}
