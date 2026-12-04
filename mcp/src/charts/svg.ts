/**
 * Chart rendering to SVG. The same string is rasterized to PNG for hosts that
 * do not render MCP Apps and is injected into the interactive view for those
 * that do.
 */

import { formatDate, formatNumber } from "../format.js";
import type { ChartGeometry, ChartLine } from "./layout.js";

export interface RenderOptions {
  theme?: "light" | "dark";
  title?: string;
  /** Draw the series legend inside the image (used for PNG output). */
  legend?: boolean;
  /** `abnormal` still draws the lines but only marks out-of-range points. */
  markers?: "all" | "abnormal";
}

interface Palette {
  background: string;
  text: string;
  muted: string;
  grid: string;
  axis: string;
  title: string;
  band: string;
  abnormal: string;
}

const LIGHT: Palette = {
  background: "#ffffff",
  text: "#4b5563",
  muted: "#9ca3af",
  grid: "#e5e7eb",
  axis: "#d1d5db",
  title: "#111827",
  band: "rgba(124, 58, 237, 0.08)",
  abnormal: "#e11d48",
};

const DARK: Palette = {
  background: "#0b0f19",
  text: "#cbd5e1",
  muted: "#64748b",
  grid: "#243044",
  axis: "#334155",
  title: "#f8fafc",
  band: "rgba(124, 58, 237, 0.16)",
  abnormal: "#fb7185",
};

const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function markerTitle(line: ChartLine, point: ChartLine["points"][number]): string {
  const parts = [
    `${line.spec}: ${formatNumber(point.value)}${line.unit ? ` ${line.unit}` : ""}`,
    `on ${formatDate(point.date)}`,
  ];
  if (point.is_abnormal) parts.push("(abnormal)");
  if (point.reference_range) parts.push(`normal range ${point.reference_range}`);
  if (point.exam_title) parts.push(`— ${point.exam_title}`);
  return parts.join(", ");
}

function legendItems(geometry: ChartGeometry): string[] {
  return geometry.lines.map((line) => {
    const unit = line.unit ? ` (${line.unit})` : "";
    return `${line.spec}${unit}`;
  });
}

export function renderChartSvg(
  geometry: ChartGeometry,
  options: RenderOptions = {},
): string {
  const palette = options.theme === "dark" ? DARK : LIGHT;
  const { width, height, pad, inner_w, inner_h } = geometry;
  const out: string[] = [];

  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT}" role="img" aria-label="Biomarker trend chart">`,
  );
  out.push(`<rect width="${width}" height="${height}" fill="${palette.background}"/>`);

  if (options.title) {
    out.push(
      `<text x="${pad.left}" y="22" font-size="15" font-weight="600" fill="${palette.title}">${escapeXml(options.title)}</text>`,
    );
  }

  if (geometry.band) {
    out.push(
      `<rect x="${pad.left}" y="${geometry.band.y.toFixed(2)}" width="${inner_w}" height="${geometry.band.height.toFixed(2)}" fill="${palette.band}"/>`,
      `<text x="${pad.left + 8}" y="${(geometry.band.y + 13).toFixed(2)}" font-size="10" fill="${palette.muted}">${escapeXml(geometry.band.label)}</text>`,
    );
  }

  for (const tick of geometry.y_ticks) {
    out.push(
      `<line x1="${pad.left}" x2="${width - pad.right}" y1="${tick.y.toFixed(2)}" y2="${tick.y.toFixed(2)}" stroke="${palette.grid}" stroke-width="1"/>`,
      `<text x="${pad.left - 10}" y="${(tick.y + 3.5).toFixed(2)}" font-size="11" text-anchor="end" fill="${palette.text}">${escapeXml(formatNumber(tick.value))}</text>`,
    );
  }

  for (const tick of geometry.year_ticks) {
    out.push(
      `<line x1="${tick.x.toFixed(2)}" x2="${tick.x.toFixed(2)}" y1="${pad.top}" y2="${height - pad.bottom}" stroke="${palette.axis}" stroke-width="1.5" stroke-dasharray="4 4"/>`,
      `<text x="${(tick.x + 4).toFixed(2)}" y="${pad.top - 8}" font-size="11" font-weight="600" fill="${palette.text}">${tick.year}</text>`,
    );
  }

  for (const tick of geometry.date_ticks) {
    out.push(
      `<text x="${tick.x.toFixed(2)}" y="${height - pad.bottom + 20}" font-size="11" text-anchor="middle" fill="${palette.text}">${escapeXml(tick.label)}</text>`,
    );
  }

  out.push(
    `<line x1="${pad.left}" x2="${pad.left}" y1="${pad.top}" y2="${height - pad.bottom}" stroke="${palette.axis}" stroke-width="1"/>`,
    `<line x1="${pad.left}" x2="${width - pad.right}" y1="${height - pad.bottom}" y2="${height - pad.bottom}" stroke="${palette.axis}" stroke-width="1"/>`,
  );

  for (const line of geometry.lines) {
    out.push(
      `<path d="${line.d}" fill="none" stroke="${line.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" data-series="${escapeXml(line.spec)}"/>`,
    );
    for (const point of line.points) {
      const title = escapeXml(markerTitle(line, point));
      if (point.is_abnormal) {
        out.push(
          `<circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="4.5" fill="${palette.background}" stroke="${palette.abnormal}" stroke-width="2.5" data-point="${escapeXml(line.spec)}"><title>${title}</title></circle>`,
        );
      } else if (options.markers !== "abnormal") {
        out.push(
          `<circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="3" fill="${line.color}" data-point="${escapeXml(line.spec)}"><title>${title}</title></circle>`,
        );
      }
    }
  }

  if (geometry.empty) {
    out.push(
      `<text x="${pad.left + inner_w / 2}" y="${pad.top + inner_h / 2}" font-size="13" text-anchor="middle" fill="${palette.muted}">No results in this range</text>`,
    );
  }

  if (options.legend) {
    let x = pad.left;
    const y = height - 16;
    const note = geometry.normalized ? "mixed units · each series scaled 0–100" : "";
    if (note) {
      out.push(
        `<text x="${pad.left}" y="${y}" font-size="10" fill="${palette.muted}">${escapeXml(note)}</text>`,
      );
      x += note.length * 5.4 + 18;
    }
    for (const [index, item] of legendItems(geometry).entries()) {
      const line = geometry.lines[index];
      const item_width = item.length * 6.1 + 22;
      if (x + item_width > width - pad.right) break;
      out.push(
        `<circle cx="${x + 4}" cy="${y - 4}" r="4" fill="${line.color}"/>`,
        `<text x="${x + 14}" y="${y}" font-size="11" fill="${palette.text}">${escapeXml(item)}</text>`,
      );
      x += item_width;
    }
  }

  out.push("</svg>");
  return out.join("");
}
