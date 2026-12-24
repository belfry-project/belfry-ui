import { TFunction } from 'i18next';
import { AuthenticatorMapType, AuthenticatorPluginField } from '../../interfaces/Authenticator';

export const PLUGIN_PREFIX = 'awx.external_auth.plugins.';
export const ENTRA_ID_TYPE = `${PLUGIN_PREFIX}entra_id`;
export const OKTA_TYPE = `${PLUGIN_PREFIX}okta`;
export const OIDC_TYPE = `${PLUGIN_PREFIX}oidc`;
export const SAML_TYPE = `${PLUGIN_PREFIX}saml`;

/** `awx.external_auth.plugins.okta` -> `okta` */
export function getShortType(type: string): string {
  return type.split('.').pop() ?? type;
}

export function getLoginMethodTypeLabel(type: string, t: TFunction, displayName?: string): string {
  switch (type) {
    case OKTA_TYPE:
      return t('Okta');
    case ENTRA_ID_TYPE:
      return t('Microsoft Entra ID');
    case OIDC_TYPE:
      return t('OpenID Connect (generic)');
    case SAML_TYPE:
      return t('SAML');
    default:
      return displayName ?? getShortType(type);
  }
}

export function getMapTypeLabel(mapType: AuthenticatorMapType, t: TFunction): string {
  switch (mapType) {
    case 'allow':
      return t('Allow login');
    case 'is_superuser':
      return t('System administrator');
    case 'organization':
      return t('Organization role');
    case 'team':
      return t('Team role');
    case 'role':
      return t('Role');
    default:
      return mapType;
  }
}

/** Fields the form never asks for: the server fills them in. */
export const HIDDEN_FIELDS = ['CALLBACK_URL'];

export function isSecretField(field: AuthenticatorPluginField): boolean {
  return /(SECRET|PASSWORD|PRIVATE_KEY)$/.test(field.name);
}

export function isListField(field: AuthenticatorPluginField): boolean {
  return field.type === 'ListField';
}

export function isBooleanField(field: AuthenticatorPluginField): boolean {
  return field.type === 'BooleanField';
}

export function isChoiceField(field: AuthenticatorPluginField): boolean {
  return field.type === 'ChoiceField' || field.choices !== undefined;
}
