/** Shared tool-result helpers: read-only annotations and uniform errors. */

import type { CallToolResult } from "@modelcontextprotocol/server";

import { ApiError } from "../api.js";

export type ContentBlock = CallToolResult["content"][number];
export type ToolResult = CallToolResult;

export const READ_ONLY = {
  readOnlyHint: true,
  openWorldHint: false,
  idempotentHint: true,
} as const;

export function text(body: string): ToolResult {
  return { content: [{ type: "text", text: body }] };
}

export function failure(error: unknown): ToolResult {
  const message =
    error instanceof ApiError || error instanceof Error
      ? error.message
      : String(error);
  return { isError: true, content: [{ type: "text", text: message }] };
}

/** Run a tool body, turning any failure into an `isError` result. */
export async function run(body: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await body();
  } catch (error) {
    return failure(error);
  }
}
