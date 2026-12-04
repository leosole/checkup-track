import type { ApiToken, ApiTokenCreated } from "../../types";

export interface CreateTokenFormProps {
  name: string;
  expires_in_days: number | null;
  creating: boolean;
  on_name_change: (value: string) => void;
  on_expiry_change: (value: number | null) => void;
  on_submit: () => void;
}

export interface CreatedTokenProps {
  token: ApiTokenCreated;
  copied: boolean;
  on_copy: () => void;
  on_dismiss: () => void;
}

export interface TokenListProps {
  tokens: ApiToken[];
  loading: boolean;
  revoking_id: number | null;
  on_revoke: (token: ApiToken) => void;
}
