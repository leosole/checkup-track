/**
 * Chart geometry shared by the server-rendered PNG and the interactive MCP App
 * view. Pure functions only — no DOM, no Node APIs — so both sides draw the
 * same picture from the same numbers.
 */

export const SERIES_COLORS = [
  "#7c3aed",
  "#0284c7",
  "#059669",
  "#d97706",
  "#e11d48",
  "#4f46e5",
  "#0d9488",
  "#db2777",
];

export const CHART_PADDING = { top: 36, right: 24, bottom: 58, left: 64 };

export interface ChartPoint {
  date: string;
  value: number;
  is_abnormal: boolean;
  exam_title: string;
  reference_range?: string | null;
}

export interface ChartSeriesInput {
  spec: string;
  unit: string;
  points: ChartPoint[];
  color?: string;
}

export interface ChartOptions {
  width?: number;
  height?: number;
}

export interface ChartLinePoint extends ChartPoint {
  x: number;
  y: number;
}

export interface ChartLine {
  spec: string;
  unit: string;
  color: string;
  normalized: boolean;
  /** SVG path data for the line. */
  d: string;
  points: ChartLinePoint[];
}

export interface ChartBand {
  y: number;
  height: number;
  label: string;
}

export interface ChartTick {
  value: number;
  y: number;
}

export interface ChartDateTick {
  x: number;
  label: string;
}

export interface ChartYearTick {
  x: number;
  year: number;
}

export interface ChartGeometry {
  width: number;
  height: number;
  pad: typeof CHART_PADDING;
  inner_w: number;
  inner_h: number;
  normalized: boolean;
  domain: { min: number; max: number };
  x_of: (date: string) => number;
  y_of: (value: number, series_index: number) => number;
  y_ticks: ChartTick[];
  date_ticks: ChartDateTick[];
  year_ticks: ChartYearTick[];
  lines: ChartLine[];
  band?: ChartBand;
  empty: boolean;
}

const DAY_MS = 86_400_000;
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function parseIsoDate(iso: string): number {
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : Number.NaN;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Round axis ticks to 1/2/5×10ⁿ steps, matching the web dashboard. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  let low = min;
  let high = max;
  if (low === high) {
    const bump = Math.abs(low) * 0.1 || 1;
    low -= bump;
    high += bump;
  }
  const span = high - low;
  const step0 = span / Math.max(1, count - 1);
  const magnitude = 10 ** Math.floor(Math.log10(step0));
  const normalized = step0 / magnitude;
  const step =
    (normalized >= 5 ? 10 : normalized >= 2 ? 5 : normalized >= 1 ? 2 : 1) * magnitude;
  const start = Math.floor(low / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= high + step * 0.5; value += step) {
    ticks.push(Number(value.toFixed(10)));
  }
  return ticks;
}

/** Parse `3.9-5.5`, `< 5`, `> 1.2`, `10 to 15` into bounds. */
export function parseReferenceRange(
  text?: string | null,
): { low?: number; high?: number } | null {
  if (!text) return null;
  const cleaned = text.replace(/,/g, ".").trim();
  if (!cleaned) return null;

  const between = cleaned.match(/(-?\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(-?\d+(?:\.\d+)?)/i);
  if (between) {
    const first = Number(between[1]);
    const second = Number(between[2]);
    if (Number.isFinite(first) && Number.isFinite(second)) {
      return first <= second ? { low: first, high: second } : { low: second, high: first };
    }
  }

  const upper = cleaned.match(/<=?\s*(-?\d+(?:\.\d+)?)/);
  if (upper) return { high: Number(upper[1]) };

  const lower = cleaned.match(/>=?\s*(-?\d+(?:\.\d+)?)/);
  if (lower) return { low: Number(lower[1]) };

  return null;
}

function dateLabel(ms: number, span_days: number): string {
  const date = new Date(ms);
  const month = MONTHS[date.getUTCMonth()];
  if (span_days > 240) return `${month} ${date.getUTCFullYear()}`;
  return `${month} ${date.getUTCDate()}`;
}

export function buildChartGeometry(
  input: ChartSeriesInput[],
  options: ChartOptions = {},
): ChartGeometry {
  const width = options.width ?? 1100;
  const height = options.height ?? 420;
  const pad = CHART_PADDING;
  const inner_w = Math.max(40, width - pad.left - pad.right);
  const inner_h = Math.max(40, height - pad.top - pad.bottom);

  const rows = input
    .map((series, index) => ({
      ...series,
      color: series.color ?? SERIES_COLORS[index % SERIES_COLORS.length],
      points: [...series.points]
        .filter((point) => Number.isFinite(point.value) && Number.isFinite(parseIsoDate(point.date)))
        .sort((a, b) => parseIsoDate(a.date) - parseIsoDate(b.date)),
    }))
    .filter((series) => series.points.length > 0);

  const all_dates = rows.flatMap((series) => series.points.map((point) => parseIsoDate(point.date)));
  const min_date = all_dates.length ? Math.min(...all_dates) : Date.now();
  const max_date = all_dates.length ? Math.max(...all_dates) : Date.now() + DAY_MS;
  const span = Math.max(max_date - min_date, DAY_MS);
  const span_days = span / DAY_MS;

  const x_of = (date: string): number => {
    const ms = parseIsoDate(date);
    if (!Number.isFinite(ms)) return pad.left;
    return pad.left + ((ms - min_date) / span) * inner_w;
  };

  const units = new Set(
    rows.map((series) => (series.unit || "").trim().toLowerCase()).filter(Boolean),
  );
  const normalized = units.size > 1;

  const values = rows.flatMap((series) => series.points.map((point) => point.value));
  let y_min = values.length ? Math.min(...values) : 0;
  let y_max = values.length ? Math.max(...values) : 1;
  if (y_min === y_max) {
    const bump = Math.abs(y_min) * 0.1 || 1;
    y_min -= bump;
    y_max += bump;
  }
  const domain_min = normalized ? 0 : y_min - (y_max - y_min) * 0.08;
  const domain_max = normalized ? 100 : y_max + (y_max - y_min) * 0.08;

  const y_global = (value: number): number =>
    pad.top + inner_h - ((value - domain_min) / (domain_max - domain_min || 1)) * inner_h;

  const bounds = (points: ChartPoint[]): { low: number; high: number } => {
    const numbers = points.map((point) => point.value);
    const low = Math.min(...numbers);
    const high = Math.max(...numbers);
    return low === high ? { low: low - (Math.abs(low) * 0.1 || 1), high: high + (Math.abs(high) * 0.1 || 1) } : { low, high };
  };

  const series_bounds = rows.map((series) => bounds(series.points));

  const y_of = (value: number, series_index: number): number => {
    if (!normalized) return y_global(value);
    const { low, high } = series_bounds[series_index] ?? { low: 0, high: 100 };
    const padding = (high - low) * 0.08;
    return pad.top + inner_h - ((value - (low - padding)) / (high - low + padding * 2)) * inner_h;
  };

  const lines: ChartLine[] = rows.map((series, index) => {
    const points = series.points.map((point) => ({
      ...point,
      x: x_of(point.date),
      y: y_of(point.value, index),
    }));
    const d = points
      .map((point, position) => `${position === 0 ? "M" : "L"}${round(point.x)},${round(point.y)}`)
      .join(" ");
    return {
      spec: series.spec,
      unit: series.unit,
      color: series.color,
      normalized,
      d,
      points,
    };
  });

  const y_ticks: ChartTick[] = normalized
    ? [0, 25, 50, 75, 100].map((value) => ({ value, y: y_global(value) }))
    : niceTicks(domain_min, domain_max).map((value) => ({ value, y: y_global(value) }));

  const date_ticks: ChartDateTick[] = [0, 1 / 3, 2 / 3, 1].map((fraction) => {
    const ms = min_date + span * fraction;
    return { x: pad.left + inner_w * fraction, label: dateLabel(ms, span_days) };
  });

  const year_ticks: ChartYearTick[] = [];
  const first_year = new Date(min_date).getUTCFullYear();
  const last_year = new Date(max_date).getUTCFullYear();
  for (let year = first_year; year <= last_year; year += 1) {
    const ms = Date.UTC(year, 0, 1);
    if (ms < min_date || ms > max_date) continue;
    year_ticks.push({ x: pad.left + ((ms - min_date) / span) * inner_w, year });
  }

  let band: ChartBand | undefined;
  if (!normalized && rows.length > 0) {
    const reference = [...rows[0].points]
      .reverse()
      .map((point) => parseReferenceRange(point.reference_range))
      .find((parsed): parsed is { low?: number; high?: number } => parsed !== null);
    if (reference) {
      const top = y_global(reference.high ?? domain_max);
      const bottom = y_global(reference.low ?? domain_min);
      band = {
        y: Math.max(pad.top, Math.min(top, bottom)),
        height: Math.abs(bottom - top),
        label:
          reference.low !== undefined && reference.high !== undefined
            ? `Reference ${reference.low}–${reference.high}`
            : reference.high !== undefined
              ? `Reference < ${reference.high}`
              : `Reference > ${reference.low ?? ""}`,
      };
    }
  }

  return {
    width,
    height,
    pad,
    inner_w,
    inner_h,
    normalized,
    domain: { min: domain_min, max: domain_max },
    x_of,
    y_of,
    y_ticks,
    date_ticks,
    year_ticks,
    lines,
    band,
    empty: lines.length === 0,
  };
}
