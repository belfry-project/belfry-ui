import { Label } from '@patternfly/react-core';
import { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

/** Name of a login method type, as the API tells it in `external_account` of a user. */
export function getExternalAccountLabel(type: string, t: TFunction): string {
  switch (type) {
    case 'okta':
      return t('Okta');
    case 'entra_id':
      return t('Microsoft Entra ID');
    case 'oidc':
      return t('OpenID Connect');
    case 'saml':
      return t('SAML');
    default:
      return type;
  }
}

export function AuthenticationType<T extends { external_account?: string | null }>(props: {
  user: T;
}) {
  const { user } = props;
  const { t } = useTranslation();
  if (user.external_account) {
    return <Label>{getExternalAccountLabel(user.external_account, t)}</Label>;
  }
  return <Label>{t('Local')}</Label>;
}
