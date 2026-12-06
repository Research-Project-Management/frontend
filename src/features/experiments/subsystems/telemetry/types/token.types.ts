export interface IngestionTokenItem {
  id: string;
  spaceId: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface IssuedTokenResponse {
  id: string;
  name: string;
  prefix: string;
  token: string;
  createdAt: string;
}
