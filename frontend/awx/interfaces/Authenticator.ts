/** One field of the form of a login method type, from GET /api/v2/authenticator_plugins/ */
export interface AuthenticatorPluginField {
  name: string;
  required: boolean;
  default: unknown;
  type: string;
  ui_field_label?: string;
  help_text?: string;
  /** The allowed values: a map of value to text (as the API sends it), or a list. */
  choices?: Record<string, string> | string[] | { value: string }[];
}

export interface AuthenticatorPlugin {
  type: string;
  display_name: string;
  configuration_schema: AuthenticatorPluginField[];
}

/** The value the API shows (and accepts back as "keep") for a secret. */
export const ENCRYPTED_VALUE = '$encrypted$';

export type AuthenticatorConfiguration = Record<string, unknown>;

export interface Authenticator {
  id: number;
  url: string;
  related: { authenticator_maps?: string; users?: string };
  name: string;
  enabled: boolean;
  create_objects: boolean;
  remove_users: boolean;
  order: number;
  type: string;
  slug: string;
  sso_login_url?: string;
  auto_migrate_users_to: number | null;
  configuration: AuthenticatorConfiguration;
  created: string;
  modified: string;
  summary_fields?: {
    created_by?: { id: number; username: string };
    modified_by?: { id: number; username: string };
  };
}

export type AuthenticatorMapType = 'is_superuser' | 'allow' | 'team' | 'organization' | 'role';

export interface AuthenticatorMap {
  id: number;
  url: string;
  name: string;
  authenticator: number;
  map_type: AuthenticatorMapType;
  role: string | null;
  organization: string | null;
  team: string | null;
  revoke: boolean;
  order: number;
  triggers: AuthenticatorTriggers;
  created?: string;
  modified?: string;
}

export type AuthenticatorTriggers = {
  groups?: { has_or?: string[]; has_and?: string[]; has_not?: string[] };
  attributes?: Record<string, unknown> & { join_condition?: 'and' | 'or' };
  always?: Record<string, never>;
  never?: Record<string, never>;
};

/** Answer of the public GET /api/v2/ui_auth/ */
export interface UiAuth {
  passwords?: { name: string }[];
  ssos: { name: string; login_url: string; type: string }[];
  show_login_form?: boolean;
  login_redirect_override?: string;
  custom_login_info?: string;
  custom_logo?: string;
  managed_cloud_install?: boolean;
}
