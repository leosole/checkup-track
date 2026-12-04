/**
 * Typed HTTP client for the CheckUpTrack API.
 *
 * Every protected call attaches the personal API token from
 * `CHECKUPTRACK_TOKEN`; a missing, revoked or expired token surfaces as a clear
 * message instead of a stack trace.
 */

import { API_TOKEN, API_URL, REQUEST_TIMEOUT_MS } from "./config.js";
import type {
  CalendarData,
  Exam,
  MedicationUse,
  TimeSeriesResponse,
  User,
} from "./types.js";

export const MISSING_TOKEN =
  "No API token configured. In CheckUpTrack open the profile menu → API tokens, create a token, then set it as CHECKUPTRACK_TOKEN in this MCP server's configuration.";

export const TOKEN_REJECTED =
  "CheckUpTrack rejected CHECKUPTRACK_TOKEN (it may be revoked, expired or mistyped). Create a new token under the profile menu → API tokens and update CHECKUPTRACK_TOKEN.";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface RequestOptions {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  /** Send no Authorization header (public routes). */
  public?: boolean;
  accept?: string;
  body?: unknown;
}

function buildUrl(path: string, query: RequestOptions["query"]): string {
  const url = new URL(`${API_URL}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) url.searchParams.append(key, item);
    } else {
      url.searchParams.set(key, value);
    }
  }
  return url.toString();
}

async function errorDetail(response: Response): Promise<string> {
  const raw = await response.text().catch(() => "");
  try {
    const data = JSON.parse(raw) as unknown;
    if (data && typeof data === "object" && "detail" in data) {
      return String((data as { detail: unknown }).detail);
    }
  } catch {
    // Not JSON; fall through to the raw body.
  }
  return raw.trim() || `Request failed (${response.status})`;
}

async function send(path: string, options: RequestOptions = {}): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: options.accept ?? "application/json",
  };
  if (!options.public) {
    if (!API_TOKEN) throw new ApiError(401, MISSING_TOKEN);
    headers.Authorization = `Bearer ${API_TOKEN}`;
  }

  let body: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body,
      signal: controller.signal,
    });
    if (response.status === 401) throw new ApiError(401, TOKEN_REJECTED);
    if (!response.ok) throw new ApiError(response.status, await errorDetail(response));
    return response;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) {
      throw new ApiError(
        0,
        `The CheckUpTrack API at ${API_URL} did not answer within ${Math.round(
          REQUEST_TIMEOUT_MS / 1000,
        )}s. It may be waking up after idling (Render free plan) — retry once.`,
      );
    }
    throw new ApiError(
      0,
      `Could not reach the CheckUpTrack API at ${API_URL}: ${
        error instanceof Error ? error.message : String(error)
      }. Check CHECKUPTRACK_API_URL and that the backend is running.`,
    );
  } finally {
    clearTimeout(timer);
  }
}

async function getJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (await send(path, options)).json() as Promise<T>;
}

async function getText(path: string, accept: string): Promise<string> {
  return (await send(path, { accept })).text();
}

async function getBytes(path: string, accept: string): Promise<Uint8Array> {
  return new Uint8Array(await (await send(path, { accept })).arrayBuffer());
}

export const api = {
  me(): Promise<User> {
    return getJson("/api/auth/me");
  },

  exams(): Promise<Exam[]> {
    return getJson("/api/exams");
  },

  async exam(id: number): Promise<Exam> {
    // The API has no single-exam GET route, so resolve it from the user's list.
    const exams = await getJson<Exam[]>("/api/exams");
    const exam = exams.find((entry) => entry.id === id);
    if (!exam) throw new ApiError(404, `Exam #${id} was not found for this account.`);
    return exam;
  },

  searchExams(q: string): Promise<Exam[]> {
    return getJson("/api/exams/search", { query: { q } });
  },

  medications(): Promise<MedicationUse[]> {
    return getJson("/api/medications");
  },

  calendar(): Promise<CalendarData> {
    return getJson("/api/calendar");
  },

  timeSeries(specs: string[], start?: string, end?: string): Promise<TimeSeriesResponse> {
    return getJson("/api/analytics/time-series", {
      query: { specs, start_date: start, end_date: end },
    });
  },

  examMarkdown(id: number): Promise<string> {
    return getText(`/api/exams/${id}/markdown`, "text/markdown");
  },

  examPdf(id: number): Promise<Uint8Array> {
    return getBytes(`/api/exams/${id}/pdf`, "application/pdf,image/*");
  },
};
