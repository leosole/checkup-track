/** Runtime configuration: API location, local paths and timeouts. */

import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

function env(name: string): string {
  return (process.env[name] ?? "").trim();
}

export const API_URL = (env("CHECKUPTRACK_API_URL") || "http://127.0.0.1:8000").replace(
  /\/+$/,
  "",
);

/** Personal API token created in the app (profile menu → API tokens). */
export const API_TOKEN = env("CHECKUPTRACK_TOKEN");

export const REQUEST_TIMEOUT_MS = Number(env("CHECKUPTRACK_TIMEOUT_MS") || 90_000);
export const MARKDOWN_DEFAULT_CHARS = 20_000;

const cache_home = env("XDG_CACHE_HOME") || join(homedir(), ".cache");

export const PLOTS_DIR = join(cache_home, "checkuptrack-mcp", "plots");
export const DOWNLOADS_DIR =
  env("CHECKUPTRACK_DOWNLOAD_DIR") || join(homedir(), "Downloads", "CheckUpTrack");

/** The bundled MCP App view, written next to the compiled server by the build. */
export const CHART_HTML_PATH = fileURLToPath(new URL("./ui/chart.html", import.meta.url));
