/** Document tools: parsed Markdown into context, and PDF downloads. */

import { mkdir, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

import { api } from "../api.js";
import { DOWNLOADS_DIR, MARKDOWN_DEFAULT_CHARS } from "../config.js";
import { formatDate, slugify } from "../format.js";
import { READ_ONLY, run, text, type ToolResult } from "./register.js";

export function registerDocumentTools(server: McpServer): void {
  server.registerTool(
    "get_exam_markdown",
    {
      title: "Get parsed exam text",
      description:
        "Return the Markdown produced when the PDF was parsed (tables, raw values, notes). Long reports are returned in windows: " +
        "use offset and max_chars to page through them. Fails with 410 when the server no longer stores the parsed text — use download_exam_pdf then.",
      inputSchema: z.object({
        exam_id: z.number().int().positive().describe("Exam id from list_exams"),
        offset: z.number().int().min(0).optional().describe("Character offset to start at (default 0)"),
        max_chars: z
          .number()
          .int()
          .min(200)
          .max(200_000)
          .optional()
          .describe(`Characters to return (default ${MARKDOWN_DEFAULT_CHARS})`),
      }),
      annotations: READ_ONLY,
    },
    async ({ exam_id, offset, max_chars }) =>
      run(async () => {
        const limit = max_chars ?? MARKDOWN_DEFAULT_CHARS;
        const start = offset ?? 0;
        const markdown = await api.examMarkdown(exam_id);
        if (!markdown.trim()) {
          return text(`Exam #${exam_id} has parsed text but it is empty.`);
        }

        const window = markdown.slice(start, start + limit);
        const remaining = markdown.length - (start + window.length);
        const header = `# Parsed text, exam #${exam_id} (${markdown.length} characters)`;
        if (!window) {
          return text(
            `${header}\n\nOffset ${start} is past the end of the document.`,
          );
        }
        const footer =
          remaining > 0
            ? `\n\n[truncated: ${remaining} characters remain. Call get_exam_markdown with offset=${
                start + window.length
              } to continue.]`
            : start > 0
              ? "\n\n[end of document]"
              : "";
        return text(`${header}\n\n${window}${footer}`);
      }),
  );

  server.registerTool(
    "download_exam_pdf",
    {
      title: "Download exam PDF",
      description:
        "Download an exam's stored PDF (or image) to this machine and return its absolute path. " +
        `Defaults to ${DOWNLOADS_DIR}; pass directory or save_path to choose another location.`,
      inputSchema: z.object({
        exam_id: z.number().int().positive().describe("Exam id from list_exams"),
        directory: z.string().optional().describe("Directory to write into"),
        save_path: z.string().optional().describe("Exact file path to write"),
      }),
      annotations: READ_ONLY,
    },
    async ({ exam_id, directory, save_path }) => {
      const exam = await api.exam(exam_id);
      const bytes = await api.examPdf(exam_id);
      const target_dir = save_path
        ? dirname(save_path)
        : (directory ?? DOWNLOADS_DIR);
      const filename = save_path
        ? basename(save_path)
        : `${exam.date_performed}-${slugify(exam.title) || `exam-${exam.id}`}.pdf`;
      const path = join(target_dir, filename);

      await mkdir(target_dir, { recursive: true });
      await writeFile(path, bytes);

      const result: ToolResult = text(
        [
          `Saved “${exam.title}” (${formatDate(exam.date_performed)}) to ${path} (${Math.round(bytes.length / 1024)} KB).`,
          "Open it with the usual PDF viewer; the file stays on this machine.",
        ].join("\n"),
      );
      result.content.push({
        type: "resource_link",
        uri: pathToFileURL(path).href,
        name: filename,
        mimeType: "application/pdf",
      });
      return result;
    },
  );
}
