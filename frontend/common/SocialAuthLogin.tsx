import { Button, Stack, Title } from '@patternfly/react-core';
import { AzureIcon, KeyIcon, UserCircleIcon } from '@patternfly/react-icons';
import { useTranslation } from 'react-i18next';

export type AuthOption = {
  name?: string;
  login_url: string;
  /** Short type of the login method: okta, entra_id, oidc, saml */
  type: string;
};

type SocialAuthLoginProps = {
  options?: AuthOption[];
  /** Where to go after the login, a path on this site. Handed to the server as ?next= */
  nextPath?: string | null;
};

export function SocialAuthLogin(props: SocialAuthLoginProps) {
  const { options, nextPath } = props;
  const { t } = useTranslation();

  if (!options || options.length === 0) {
    return null;
  }

  return (
    <>
      <Title headingLevel="h3">{t`Log in with`}</Title>
      <Stack style={{ width: '100%' }} hasGutter>
        {options.map((option) => (
          <SocialAuthLink key={option.login_url} option={option} nextPath={nextPath} />
        ))}
      </Stack>
    </>
  );
}

/** The login URL of a login method, with the page to return to. Only paths on this site are handed on. */
export function getSocialLoginUrl(loginUrl: string, nextPath?: string | null) {
  if (!nextPath || !nextPath.startsWith('/') || nextPath.startsWith('//')) {
    return loginUrl;
  }
  return `${loginUrl}${loginUrl.includes('?') ? '&' : '?'}next=${encodeURIComponent(nextPath)}`;
}

const icons: { [key: string]: typeof KeyIcon } = {
  entra_id: AzureIcon,
  okta: KeyIcon,
  oidc: UserCircleIcon,
  saml: UserCircleIcon,
};

function SocialAuthLink(props: { option: AuthOption; nextPath?: string | null }) {
  const { option, nextPath } = props;
  const { t } = useTranslation();

  const labels: { [key: string]: string } = {
    entra_id: t('Microsoft Entra ID'),
    okta: t('Okta'),
    oidc: t('OpenID Connect'),
    saml: t('SAML'),
  };

  const Icon = icons[option.type] ?? UserCircleIcon;
  const label = option.name || labels[option.type] || t('Single sign-on');

  // A plain link: the login is a full page navigation, never a fetch.
  return (
    <Button
      data-cy={`social-auth-${option.type}`}
      component="a"
      href={getSocialLoginUrl(option.login_url, nextPath)}
      variant="secondary"
      icon={<Icon />}
      isBlock
      style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}
    >
      {label}
    </Button>
  );
}
