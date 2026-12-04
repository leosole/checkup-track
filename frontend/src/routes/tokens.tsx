import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { api } from "../api-client";
import { CreateTokenForm } from "../components/api-tokens/create-form";
import { CreatedToken } from "../components/api-tokens/created-token";
import { TokenList } from "../components/api-tokens/token-list";
import { useDashboardState } from "../components/dashboard/provider";
import { Spinner } from "../components/ui/badge";
import { notify } from "../components/ui/toast";
import type { ApiToken, ApiTokenCreated } from "../types";

function TokensPage() {
  const navigate = useNavigate();
  const dash = useDashboardState();
  const [tokens, set_tokens] = useState<ApiToken[]>([]);
  const [loading, set_loading] = useState(true);
  const [name, set_name] = useState("");
  const [expires_in_days, set_expires_in_days] = useState<number | null>(90);
  const [creating, set_creating] = useState(false);
  const [created, set_created] = useState<ApiTokenCreated | null>(null);
  const [copied, set_copied] = useState(false);
  const [revoking_id, set_revoking_id] = useState<number | null>(null);
  const [error, set_error] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void api
      .listApiTokens()
      .then((items) => {
        if (active) set_tokens(items);
      })
      .catch((err: unknown) => {
        if (active) {
          set_error(
            err instanceof Error ? err.message : "Could not load API tokens.",
          );
        }
      })
      .finally(() => {
        if (active) set_loading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function createToken() {
    if (!name.trim() || creating) return;
    set_creating(true);
    set_error(null);
    try {
      const token = await api.createApiToken(name.trim(), expires_in_days);
      set_tokens((current) => [token, ...current]);
      set_created(token);
      set_copied(false);
      set_name("");
      notify.success("API token created.");
    } catch (err) {
      set_error(
        err instanceof Error ? err.message : "Could not create the token.",
      );
    } finally {
      set_creating(false);
    }
  }

  async function copyToken() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.token);
      set_copied(true);
      notify.success("Token copied.");
    } catch {
      set_error("Could not copy the token. Select it and copy it by hand.");
    }
  }

  async function revokeToken(token: ApiToken) {
    if (
      !window.confirm(
        `Revoke “${token.name}”? Anything using this token stops working immediately.`,
      )
    )
      return;
    set_revoking_id(token.id);
    set_error(null);
    try {
      await api.revokeApiToken(token.id);
      set_tokens((current) =>
        current.map((item) =>
          item.id === token.id
            ? {
                ...item,
                status: "revoked" as const,
                revoked_at: new Date().toISOString(),
              }
            : item,
        ),
      );
      notify.success("API token revoked.");
    } catch (err) {
      set_error(
        err instanceof Error ? err.message : "Could not revoke the token.",
      );
    } finally {
      set_revoking_id(null);
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Back to dashboard"
          title="Back to dashboard"
          onClick={() => void navigate({ to: "/" })}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M17 10a.75.75 0 01-.75.75H5.56l3.22 3.22a.75.75 0 11-1.06 1.06l-4.5-4.5a.75.75 0 010-1.06l4.5-4.5a.75.75 0 111.06 1.06l-3.22 3.22h10.69A.75.75 0 0117 10z"
              clipRule="evenodd"
            />
          </svg>
        </button>
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-white">
            API tokens
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Personal tokens for the MCP server and other API clients
          </p>
        </div>
      </div>

      {dash.loading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-8 w-8" />
        </div>
      ) : (
        <>
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            A token acts as you. Treat it like a password: anyone who has it can
            read your records. Revoke a token to end its access immediately.
          </p>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          {created && (
            <CreatedToken
              token={created}
              copied={copied}
              on_copy={() => void copyToken()}
              on_dismiss={() => {
                set_created(null);
                set_copied(false);
              }}
            />
          )}

          <CreateTokenForm
            name={name}
            expires_in_days={expires_in_days}
            creating={creating}
            on_name_change={set_name}
            on_expiry_change={set_expires_in_days}
            on_submit={() => void createToken()}
          />

          <TokenList
            tokens={tokens}
            loading={loading}
            revoking_id={revoking_id}
            on_revoke={(token) => void revokeToken(token)}
          />
        </>
      )}
    </main>
  );
}

export const Route = createFileRoute("/tokens")({
  component: TokensPage,
});
