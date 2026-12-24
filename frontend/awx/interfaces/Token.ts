/** An API token (personal access token). The token itself is only in the answer to its creation. */
export interface Token {
  id: number;
  type: 'o_auth2_access_token' | 'Access Token';
  url: string;
  summary_fields: {
    user: {
      id: number;
      username: string;
      first_name: string;
      last_name: string;
    };
  };
  created: string;
  modified: string;
  description: string;
  user: number;
  expires: string;
  scope: string;
  /** When the token was last used, null when never */
  last_used?: string | null;
  /** The token. Only in the answer to the request that created it, afterwards a placeholder. */
  token?: string;
}
