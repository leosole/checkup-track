/** Medication tools. */

import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

import { api } from "../api.js";
import { formatDate } from "../format.js";
import { READ_ONLY, run, text } from "./register.js";

export function registerMedicationTools(server: McpServer): void {
  server.registerTool(
    "list_medications",
    {
      title: "List medications",
      description:
        "List the user's medication courses (name, dosage, doses per day, start and end dates). Optionally only those active on a given date.",
      inputSchema: z.object({
        active_on: z
          .string()
          .optional()
          .describe("YYYY-MM-DD; only courses covering that day (defaults to all)"),
      }),
      annotations: READ_ONLY,
    },
    async ({ active_on }) =>
      run(async () => {
        const medications = await api.medications();
        const day = active_on ?? null;
        const shown = day
          ? medications.filter(
              (medication) =>
                medication.start_date <= day && (!medication.end_date || medication.end_date >= day),
            )
          : medications;

        if (shown.length === 0) {
          return text(
            day
              ? `No medication courses cover ${day}.`
              : "No medications stored yet. Add them in the CheckUpTrack web app.",
          );
        }

        const today = new Date().toISOString().slice(0, 10);
        const lines = [
          `# ${shown.length} medication course${shown.length === 1 ? "" : "s"}${day ? ` active on ${day}` : ""}`,
          ...shown.map((medication) => {
            const active =
              medication.start_date <= today &&
              (!medication.end_date || medication.end_date >= today);
            return `- ${medication.name} · ${medication.dosage} · ${medication.frequency_per_day}×/day · ${formatDate(
              medication.start_date,
            )} → ${medication.end_date ? formatDate(medication.end_date) : "ongoing"}${
              active ? " · active" : ""
            } (use id ${medication.id})`;
          }),
        ];
        return text(lines.join("\n"));
      }),
  );
}
