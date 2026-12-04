import { Card } from "../ui/badge";
import { Button } from "../ui/button";
import { expiryLabel } from "./format";
import type { CreatedTokenProps } from "./types";

/** Banner revealing a token that was just created; the only time it is shown. */
export function CreatedToken({
  token,
  copied,
  on_copy,
  on_dismiss,
}: CreatedTokenProps) {
  return (
    <Card className="border border-brand-200 p-5 dark:border-brand-500/30">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">
            {token.name}
          </p>
          <p className="mt-2 break-all font-mono text-sm font-semibold text-gray-900 dark:text-white">
            {token.token}
          </p>
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            {expiryLabel(token)} · read-only access to your records
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={on_copy}>
            {copied ? "Copied" : "Copy token"}
          </Button>
          <Button size="sm" variant="ghost" onClick={on_dismiss}>
            Dismiss
          </Button>
        </div>
      </div>
      <p className="mt-4 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600 dark:bg-gray-800/60 dark:text-gray-300">
        This is the only time the token is shown. Paste it into the MCP server's{" "}
        <span className="font-mono text-xs">CHECKUPTRACK_TOKEN</span> setting now.
        If you lose it, revoke it and create a new one.
      </p>
    </Card>
  );
}
