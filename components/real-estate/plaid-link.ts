export const PLAID_LINK_ASSET_ID_STORAGE_KEY = "assetboard:plaid-link-asset-id";
export const PLAID_LINK_CONNECTION_ID_STORAGE_KEY =
  "assetboard:plaid-link-connection-id";
export const PLAID_LINK_MODE_STORAGE_KEY = "assetboard:plaid-link-mode";
export const PLAID_LINK_TOKEN_STORAGE_KEY = "assetboard:plaid-link-token";

export type PlaidLinkMode = "connect" | "update";

export interface PlaidLinkAccount {
  id?: string;
  account_id?: string;
}

export interface PlaidLinkMetadata {
  accounts?: PlaidLinkAccount[];
}

export interface PlaidLinkHandler {
  open: () => void;
}

export interface PlaidLinkConfig {
  token: string;
  receivedRedirectUri?: string;
  onSuccess: (publicToken: string | null, metadata: PlaidLinkMetadata) => void;
  onExit: (error: { display_message?: string; error_message?: string } | null) => void;
}

declare global {
  interface Window {
    Plaid?: {
      create: (config: PlaidLinkConfig) => PlaidLinkHandler;
    };
  }
}

export function getSelectedPlaidAccountIds(metadata: PlaidLinkMetadata): string[] {
  return (metadata.accounts ?? [])
    .map((account) => account.id ?? account.account_id ?? "")
    .filter(Boolean);
}

export function clearPlaidOAuthState() {
  window.localStorage.removeItem(PLAID_LINK_ASSET_ID_STORAGE_KEY);
  window.localStorage.removeItem(PLAID_LINK_CONNECTION_ID_STORAGE_KEY);
  window.localStorage.removeItem(PLAID_LINK_MODE_STORAGE_KEY);
  window.localStorage.removeItem(PLAID_LINK_TOKEN_STORAGE_KEY);
}
