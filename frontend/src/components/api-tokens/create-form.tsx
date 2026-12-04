import { Card } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { EXPIRY_OPTIONS, SELECT_CLASS } from "./format";
import type { CreateTokenFormProps } from "./types";

/** Name + expiry picker for a new personal API token. */
export function CreateTokenForm({
  name,
  expires_in_days,
  creating,
  on_name_change,
  on_expiry_change,
  on_submit,
}: CreateTokenFormProps) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
        Create a token
      </h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Name it after whatever will use it. The token itself is shown once,
        right after you create it.
      </p>
      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          on_submit();
        }}
      >
        <div className="min-w-48 flex-1">
          <Input
            label="Token name"
            placeholder="Claude Desktop"
            value={name}
            maxLength={100}
            onChange={(event) => on_name_change(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="token-expiry"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            Expires
          </label>
          <select
            id="token-expiry"
            className={SELECT_CLASS}
            value={expires_in_days === null ? "never" : String(expires_in_days)}
            onChange={(event) =>
              on_expiry_change(
                event.target.value === "never"
                  ? null
                  : Number(event.target.value),
              )
            }
          >
            {EXPIRY_OPTIONS.map((option) => (
              <option
                key={option.label}
                value={option.value === null ? "never" : option.value}
              >
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" loading={creating} disabled={!name.trim()}>
          Create token
        </Button>
      </form>
    </Card>
  );
}
