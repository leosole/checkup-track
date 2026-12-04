import { Badge, Card, EmptyState, Spinner } from "../ui/badge";
import { Button } from "../ui/button";
import {
  STATUS_TONES,
  expiryLabel,
  formatTimestamp,
  lastUsedLabel,
} from "./format";
import type { TokenListProps } from "./types";

/** Every token the user has created, with the option to revoke active ones. */
export function TokenList({
  tokens,
  loading,
  revoking_id,
  on_revoke,
}: TokenListProps) {
  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (tokens.length === 0) {
    return (
      <EmptyState
        title="No API tokens yet"
        hint="Create one above and paste it into your MCP client."
      />
    );
  }

  return (
    <Card>
      <ol className="divide-y divide-gray-200 px-4 dark:divide-gray-800 sm:px-6">
        {tokens.map((token) => (
          <li
            key={token.id}
            className="flex flex-wrap items-start justify-between gap-3 py-4"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                  {token.name}
                </p>
                <Badge tone={STATUS_TONES[token.status]}>{token.status}</Badge>
              </div>
              <p className="mt-1 font-mono text-xs text-gray-500 dark:text-gray-400">
                {token.prefix}…
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Created {formatTimestamp(token.created_at)} ·{" "}
                {expiryLabel(token)} · {lastUsedLabel(token)}
              </p>
            </div>
            {token.status === "active" && (
              <Button
                variant="secondary"
                size="sm"
                loading={revoking_id === token.id}
                onClick={() => on_revoke(token)}
              >
                Revoke
              </Button>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}
