/**
 * The MCP App view for `plot_biomarkers`.
 *
 * It reuses the same geometry and SVG renderer as the server-rendered PNG, and
 * adds what a picture cannot do: hover values, legend toggles, an
 * out-of-range-only marker filter, and range buttons that ask the server for
 * fresh data through the app-only `chart_data` tool.
 */

import { App } from "@modelcontextprotocol/ext-apps";

import {
  buildChartGeometry,
  type ChartGeometry,
  type ChartSeriesInput,
} from "../../charts/layout.js";
import { renderChartSvg } from "../../charts/svg.js";
import { formatNumber, percentChange } from "../../format.js";

type RangeKey = "1y" | "3y" | "all";

interface ChartPayload {
  title?: string;
  width?: number;
  height?: number;
  series: Array<ChartSeriesInput & { color?: string }>;
}

const app = new App({ name: "CheckUpTrack biomarker chart", version: "1.0.0" });

const title_el = document.getElementById("title") as HTMLHeadingElement;
const subtitle_el = document.getElementById("subtitle") as HTMLParagraphElement;
const chart_el = document.getElementById("chart") as HTMLDivElement;
const plot_el = document.getElementById("plot") as HTMLDivElement;
const tooltip_el = document.getElementById("tooltip") as HTMLDivElement;
const legend_el = document.getElementById("legend") as HTMLDivElement;
const stats_el = document.getElementById("stats") as HTMLDivElement;

let payload: ChartPayload | null = null;
let geometry: ChartGeometry | null = null;
const hidden = new Set<string>();
let abnormal_only = false;
let range: RangeKey = "all";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function currentTheme(): "light" | "dark" {
  const context = app.getHostContext();
  if (context?.theme === "dark") return "dark";
  if (context?.theme === "light") return "light";
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function message(body: string): void {
  plot_el.innerHTML = `<p class="message">${escapeHtml(body)}</p>`;
  legend_el.innerHTML = "";
  stats_el.innerHTML = "";
  subtitle_el.textContent = "";
  tooltip_el.hidden = true;
  geometry = null;
}

function resultText(result: { content?: unknown }): string {
  const content = result.content as Array<{ type?: string; text?: string }> | undefined;
  return content?.find((item) => item.type === "text")?.text ?? "The tool returned no message.";
}

function draw(): void {
  if (!payload || payload.series.length === 0) {
    message("This result has no chart data. Call plot_biomarkers first.");
    return;
  }
  const visible = payload.series.filter((series) => !hidden.has(series.spec));
  if (visible.length === 0) {
    message("All series are hidden — click a marker below the chart to show it again.");
    drawLegend();
    return;
  }

  // Draw at the container's own width so labels stay at their designed size
  // instead of shrinking with a scaled 1100px viewBox.
  const width = Math.max(420, Math.round(chart_el.clientWidth || payload.width || 1100));
  geometry = buildChartGeometry(visible, { width, height: payload.height ?? 420 });
  plot_el.innerHTML = renderChartSvg(geometry, {
    theme: currentTheme(),
    markers: abnormal_only ? "abnormal" : "all",
  });

  title_el.textContent = payload.title ?? "Biomarker trend";
  const points = visible.reduce((total, series) => total + series.points.length, 0);
  subtitle_el.textContent = `${visible.length} marker${visible.length === 1 ? "" : "s"} · ${points} result${
    points === 1 ? "" : "s"
  }${geometry.normalized ? " · mixed units, each series scaled" : ""}`;

  drawLegend();
  drawStats();
  bindPointer();
}

function drawLegend(): void {
  legend_el.innerHTML = "";
  for (const series of payload?.series ?? []) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.setAttribute("aria-pressed", String(!hidden.has(series.spec)));

    const dot = document.createElement("span");
    dot.className = "dot";
    const line = geometry?.lines.find((entry) => entry.spec === series.spec);
    dot.style.background = line?.color ?? series.color ?? "#7c3aed";

    const label = document.createElement("span");
    label.textContent = `${series.spec}${series.unit ? ` (${series.unit})` : ""}`;

    chip.append(dot, label);
    chip.addEventListener("click", () => {
      if (hidden.has(series.spec)) hidden.delete(series.spec);
      else hidden.add(series.spec);
      draw();
    });
    legend_el.append(chip);
  }
}

function drawStats(): void {
  stats_el.innerHTML = "";
  for (const series of payload?.series ?? []) {
    if (hidden.has(series.spec) || series.points.length === 0) continue;
    const values = series.points.map((point) => point.value);
    const first = values[0];
    const last = values[values.length - 1];
    const change = percentChange(first, last);
    const abnormal = series.points.filter((point) => point.is_abnormal).length;

    const stat = document.createElement("div");
    stat.className = "stat";
    const heading = document.createElement("span");
    heading.textContent = series.spec;
    const value = document.createElement("b");
    value.textContent = `${formatNumber(last)}${series.unit ? ` ${series.unit}` : ""}`;
    const detail = document.createElement("span");
    detail.textContent = [
      change === null ? "" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`,
      `${formatNumber(Math.min(...values))}–${formatNumber(Math.max(...values))}`,
      abnormal > 0 ? `${abnormal} out of range` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    stat.append(heading, value, detail);
    stats_el.append(stat);
  }
}

function bindPointer(): void {
  const svg = plot_el.querySelector("svg");
  if (!svg || !geometry) return;
  const current = geometry;

  svg.addEventListener("pointermove", (event) => {
    const target = event.currentTarget as SVGSVGElement;
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * current.width;
    const y = ((event.clientY - rect.top) / rect.height) * current.height;

    let best:
      | { distance: number; line: ChartGeometry["lines"][number]; point: ChartGeometry["lines"][number]["points"][number] }
      | null = null;
    for (const line of current.lines) {
      for (const point of line.points) {
        const distance = Math.hypot(point.x - x, point.y - y);
        if (distance < 26 && (!best || distance < best.distance)) {
          best = { distance, line, point };
        }
      }
    }

    if (!best) {
      tooltip_el.hidden = true;
      return;
    }

    const container = chart_el.getBoundingClientRect();
    tooltip_el.innerHTML = [
      `<b>${escapeHtml(best.line.spec)}</b>`,
      `${formatNumber(best.point.value)}${best.line.unit ? ` ${escapeHtml(best.line.unit)}` : ""}`,
      `${escapeHtml(best.point.date)}`,
      `<span class="muted">Range: ${escapeHtml(best.point.reference_range ?? "not reported")}</span>`,
      `<span class="${best.point.is_abnormal ? "abnormal" : "muted"}">${
        best.point.is_abnormal ? "Out of range" : "In range"
      }</span>`,
      `<span class="muted">${escapeHtml(best.point.exam_title)}</span>`,
    ].join("<br />");
    tooltip_el.hidden = false;
    tooltip_el.style.left = `${Math.min(event.clientX - container.left + 14, container.width - 250)}px`;
    tooltip_el.style.top = `${Math.max(event.clientY - container.top - 12, 0)}px`;
  });

  svg.addEventListener("pointerleave", () => {
    tooltip_el.hidden = true;
  });
}

function rangeStart(key: RangeKey, today = new Date()): string | undefined {
  if (key === "all") return undefined;
  const days = key === "1y" ? 365 : 3 * 365;
  return new Date(today.getTime() - days * 86_400_000).toISOString().slice(0, 10);
}

function syncControls(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-range]")) {
    button.setAttribute("aria-pressed", String(button.dataset.range === range));
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-marker]")) {
    button.setAttribute("aria-pressed", String(abnormal_only));
  }
}

async function changeRange(next: RangeKey): Promise<void> {
  range = next;
  syncControls();
  if (!payload) return;
  const specs = payload.series.map((series) => series.spec);
  if (specs.length === 0) return;

  subtitle_el.textContent = "Loading…";
  try {
    const result = await app.callServerTool({
      name: "chart_data",
      arguments: { specs, start_date: rangeStart(next) },
    });
    if (result.isError) {
      message(resultText(result));
      return;
    }
    const data = result.structuredContent as ChartPayload | undefined;
    if (!data || !Array.isArray(data.series) || data.series.length === 0) {
      message("No results in that range.");
      return;
    }
    payload = { ...data, title: payload.title };
    hidden.clear();
    draw();
  } catch (error) {
    message(error instanceof Error ? error.message : String(error));
  }
}

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-range]")) {
  button.addEventListener("click", () => {
    const next = button.dataset.range as RangeKey | undefined;
    if (next) void changeRange(next);
  });
}

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-marker]")) {
  button.addEventListener("click", () => {
    abnormal_only = !abnormal_only;
    syncControls();
    draw();
  });
}

app.ontoolresult = (result) => {
  if (result.isError) {
    message(resultText(result));
    return;
  }
  const data = result.structuredContent as ChartPayload | undefined;
  if (!data || !Array.isArray(data.series) || data.series.length === 0) {
    message("This result has no chart data. Call plot_biomarkers first.");
    return;
  }
  payload = data;
  hidden.clear();
  range = "all";
  syncControls();
  draw();
};

app.onhostcontextchanged = () => {
  draw();
};

// Re-layout when the host resizes the panel; the SVG is drawn at CSS pixels.
let last_width = 0;
new ResizeObserver(() => {
  const width = chart_el.clientWidth;
  if (Math.abs(width - last_width) < 24) return;
  last_width = width;
  draw();
}).observe(chart_el);

void app.connect().catch((error: unknown) => {
  message(
    `Could not connect to the host: ${error instanceof Error ? error.message : String(error)}`,
  );
});
