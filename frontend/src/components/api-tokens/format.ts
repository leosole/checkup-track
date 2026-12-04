import type { ApiToken, ApiTokenStatus } from "../../types";
import type { BadgeTone } from "../ui/types";

export const EXPIRY_OPTIONS: { label: string; value: number | null }[] = [
  { label: "30 days", value: 30 },
  { label: "90 days", value: 90 },
  { label: "1 year", value: 365 },
  { label: "Never", value: null },
];

export const STATUS_TONES: Record<ApiTokenStatus, BadgeTone> = {
  active: "success",
  expired: "gray",
  revoked: "danger",
};

export const SELECT_CLASS =
  "w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs ring-1 ring-inset " +
  "ring-gray-300 focus:ring-2 focus:ring-brand-600 dark:bg-gray-900 dark:text-gray-100 dark:ring-gray-700";

export function formatTimestamp(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function expiryLabel(token: ApiToken): string {
  return token.expires_at
    ? `Expires ${formatTimestamp(token.expires_at)}`
    : "Never expires";
}

export function lastUsedLabel(token: ApiToken): string {
  return token.last_used_at
    ? `Last used ${formatTimestamp(token.last_used_at)}`
    : "Never used";
}
