/** Pure formatting and biomarker-name helpers shared by the tools. */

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

/** `2026-03-04` → `Mar 4, 2026` (deterministic, locale-independent). */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day || month < 1 || month > 12) return iso;
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(3)));
}

/** Percent change between the first and last value, signed. */
export function percentChange(first: number, last: number): number | null {
  if (!Number.isFinite(first) || !Number.isFinite(last) || first === 0) return null;
  return ((last - first) / Math.abs(first)) * 100;
}

export interface SpecMatch {
  matched: string[];
  missing: string[];
}

/**
 * Match requested names to the user's biomarker names, case-insensitively and
 * ignoring surrounding whitespace. Requested names that match nothing are kept
 * in `missing` so the tool can explain what is available.
 */
export function resolveSpecs(requested: string[], available: string[]): SpecMatch {
  const by_key = new Map<string, string>();
  for (const name of available) {
    const key = name.trim().toLowerCase();
    if (key && !by_key.has(key)) by_key.set(key, name.trim());
  }

  const matched: string[] = [];
  const missing: string[] = [];
  for (const raw of requested) {
    const key = raw.trim().toLowerCase();
    if (!key) continue;
    const hit =
      by_key.get(key) ??
      available.find((name) => name.trim().toLowerCase().includes(key))?.trim();
    if (hit) {
      if (!matched.some((name) => name.toLowerCase() === hit.toLowerCase())) matched.push(hit);
    } else if (!missing.includes(raw.trim())) {
      missing.push(raw.trim());
    }
  }
  return { matched, missing };
}

/** Unique biomarker names across exams, sorted for stable presentation. */
export function availableSpecs(exams: { biomarkers: { biomarker_name: string }[] }[]): string[] {
  const names = new Map<string, string>();
  for (const exam of exams) {
    for (const biomarker of exam.biomarkers) {
      const key = biomarker.biomarker_name.trim().toLowerCase();
      if (key && !names.has(key)) names.set(key, biomarker.biomarker_name.trim());
    }
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function truncate(text: string, max_chars: number): { text: string; truncated: boolean } {
  if (text.length <= max_chars) return { text, truncated: false };
  return { text: text.slice(0, max_chars), truncated: true };
}
