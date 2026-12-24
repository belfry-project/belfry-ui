import {
  Authenticator,
  AuthenticatorPlugin,
  AuthenticatorPluginField,
  ENCRYPTED_VALUE,
} from '../../interfaces/Authenticator';
import { valueToText } from './loginMethodUtil';
import { HIDDEN_FIELDS, isBooleanField, isListField, isSecretField } from './loginMethodTypes';

export type ConfigurationFormValue = string | boolean;

/** What the login method form edits. Lists are one text (words separated by spaces or commas). */
export interface LoginMethodFormValues {
  name: string;
  type: string;
  enabled: boolean;
  order?: string;
  create_objects: boolean;
  remove_users: boolean;
  configuration: Record<string, ConfigurationFormValue>;
}

export function splitList(value: string): string[] {
  return value
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

function fieldToForm(field: AuthenticatorPluginField, value: unknown): ConfigurationFormValue {
  if (isBooleanField(field)) return Boolean(value ?? field.default ?? false);
  if (isSecretField(field)) return ''; // never shown, empty means: keep
  if (isListField(field)) {
    return valueToText(value ?? field.default ?? []);
  }
  return valueToText(value ?? field.default);
}

export function getDefaultFormValues(
  plugin: AuthenticatorPlugin,
  authenticator?: Authenticator
): LoginMethodFormValues {
  const configuration: Record<string, ConfigurationFormValue> = {};
  for (const field of plugin.configuration_schema) {
    if (HIDDEN_FIELDS.includes(field.name)) continue;
    configuration[field.name] = fieldToForm(field, authenticator?.configuration?.[field.name]);
  }
  return {
    name: authenticator?.name ?? '',
    type: plugin.type,
    enabled: authenticator?.enabled ?? true,
    order: authenticator?.order !== undefined ? String(authenticator.order) : '',
    create_objects: authenticator?.create_objects ?? true,
    remove_users: authenticator?.remove_users ?? true,
    configuration,
  };
}

/**
 * The body for the API. A secret that was left empty is sent as `$encrypted$`, which keeps the stored one.
 * An empty optional text is left out so the server uses its default. The API needs the whole configuration
 * on every change, so all fields of the type are sent.
 */
export function toPayload(
  values: LoginMethodFormValues,
  plugin: AuthenticatorPlugin
): Record<string, unknown> {
  const configuration: Record<string, unknown> = {};
  for (const field of plugin.configuration_schema) {
    if (HIDDEN_FIELDS.includes(field.name)) continue;
    const raw = values.configuration[field.name];
    if (isBooleanField(field)) {
      configuration[field.name] = Boolean(raw);
    } else if (isSecretField(field)) {
      configuration[field.name] = raw ? raw : ENCRYPTED_VALUE;
    } else if (isListField(field)) {
      const list = splitList(typeof raw === 'string' ? raw : '');
      if (list.length > 0) configuration[field.name] = list;
    } else if (typeof raw === 'string' && raw.trim() !== '') {
      configuration[field.name] = raw.trim();
    }
  }
  const payload: Record<string, unknown> = {
    name: values.name,
    type: values.type,
    enabled: values.enabled,
    create_objects: values.create_objects,
    remove_users: values.remove_users,
    configuration,
  };
  if (values.order !== undefined && values.order !== '') payload.order = Number(values.order);
  return payload;
}
