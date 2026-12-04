export type ApiTokenStatus = "active" | "expired" | "revoked";

export interface ApiToken {
  id: number;
  name: string;
  prefix: string;
  created_at: string;
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  status: ApiTokenStatus;
}

/** The creation response: the only time the token itself is returned. */
export interface ApiTokenCreated extends ApiToken {
  token: string;
}
