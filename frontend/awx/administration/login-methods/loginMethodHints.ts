import { TFunction } from 'i18next';
import { ENTRA_ID_TYPE, OIDC_TYPE, OKTA_TYPE } from './loginMethodTypes';

export interface LoginMethodFieldHint {
  label?: string;
  help?: string;
  placeholder?: string;
  /** Texts for the values of a choice field */
  choices?: Record<string, string>;
}

export interface LoginMethodTypeHints {
  /** Fields that come first. All other fields go under "Advanced". Without this, the required fields come first. */
  basic?: string[];
  fields: Record<string, LoginMethodFieldHint>;
  /** Where to register the callback URL, for the text next to it */
  callbackHelp: string;
  /** What to tell about the groups an identity provider sends */
  groupsHelp?: string;
}

export const GROUPS_ENTRA_HELP = (t: TFunction) =>
  t(
    'Microsoft Entra ID sends the object IDs of groups (GUIDs such as 3f2504e0-4f89-11d3-9a0c-0305e82c3301), not their names, unless the app registration is set up to send names. Use the IDs in the mappings.'
  );

function commonFields(t: TFunction): Record<string, LoginMethodFieldHint> {
  return {
    SCOPE: {
      label: t('Scopes'),
      help: t(
        'What the identity provider is asked for, separated by spaces. To use groups, the scope that sends them has to be in this list.'
      ),
    },
    USERNAME_KEY: {
      label: t('Username claim'),
      help: t(
        'The claim in the identity token that becomes the username of a new user, for example preferred_username or email.'
      ),
    },
    JWT_ALGORITHMS: {
      label: t('Accepted signing algorithms'),
      help: t('Algorithms accepted for the signature of the identity token, separated by spaces.'),
    },
    GROUPS_CLAIM: {
      label: t('Groups claim'),
      placeholder: 'groups',
      help: t(
        'The claim in the identity token that holds the groups of the user. Mappings that trigger on groups use this claim.'
      ),
    },
    LINK_EXISTING_USERS: {
      label: t('Link to existing users'),
      help: t(
        'Off: the first login always creates a new user. On: a login can take over an existing user whose username or email matches exactly. See the warning when you turn it on.'
      ),
    },
  };
}

export function getTypeHints(type: string, t: TFunction): LoginMethodTypeHints {
  switch (type) {
    case ENTRA_ID_TYPE:
      return {
        basic: ['TENANT_ID', 'KEY', 'SECRET'],
        callbackHelp: t(
          'In the Azure portal: App registrations, your app, Authentication, Add a platform, Web. Paste this URL as the redirect URI.'
        ),
        groupsHelp: GROUPS_ENTRA_HELP(t),
        fields: {
          ...commonFields(t),
          TENANT_ID: {
            label: t('Directory (tenant) ID'),
            help: t(
              'The ID of your Microsoft Entra tenant: the "Directory (tenant) ID" on the overview page of the app registration. Only accounts of this tenant can log in.'
            ),
            placeholder: '00000000-0000-0000-0000-000000000000',
          },
          KEY: {
            label: t('Application (client) ID'),
            help: t('The "Application (client) ID" on the overview page of the app registration.'),
            placeholder: '00000000-0000-0000-0000-000000000000',
          },
          SECRET: {
            label: t('Client secret'),
            help: t(
              'The Value of a client secret (Certificates & secrets), not its Secret ID. Entra shows it only once, when it is created.'
            ),
          },
          CLOUD: {
            label: t('Cloud'),
            help: t('Use "Public" unless your tenant is in a national cloud.'),
            choices: {
              public: t('Public (Microsoft Azure)'),
              us_government: t('US Government'),
              china: t('China (21Vianet)'),
            },
          },
          GROUPS_CLAIM: {
            label: t('Groups claim'),
            placeholder: 'groups',
            help: GROUPS_ENTRA_HELP(t),
          },
          LINK_EXISTING_USERS: {
            label: t('Link to existing users'),
            help: t(
              'Off: the first login always creates a new user. On: a login can take over an existing user without a password whose username or email matches exactly. Guest accounts are never linked.'
            ),
          },
        },
      };
    case OKTA_TYPE:
      return {
        basic: ['ISSUER', 'KEY', 'SECRET'],
        callbackHelp: t(
          'In the Okta admin console: Applications, your app, General, Sign-in redirect URIs. Add this URL.'
        ),
        groupsHelp: t(
          'Okta only sends groups when a groups claim is added to the authorization server (Security, API, Claims). Use the name of the claim as Groups claim.'
        ),
        fields: {
          ...commonFields(t),
          ISSUER: {
            label: t('Issuer URL'),
            help: t(
              'The issuer of your Okta authorization server, for example https://example.okta.com/oauth2/default. It has to be exactly the iss of the identity tokens, also a trailing slash.'
            ),
            placeholder: 'https://example.okta.com/oauth2/default',
          },
          KEY: { label: t('Client ID'), help: t('The client ID of the Okta application.') },
          SECRET: {
            label: t('Client secret'),
            help: t('The client secret of the Okta application.'),
          },
        },
      };
    case OIDC_TYPE:
      return {
        basic: ['ISSUER', 'KEY', 'SECRET'],
        callbackHelp: t(
          'Register this URL as the redirect URI (callback URL) of the application at your identity provider.'
        ),
        fields: {
          ...commonFields(t),
          ISSUER: {
            label: t('Issuer URL'),
            help: t(
              'The issuer of the identity provider. It has to be exactly the iss of the identity tokens, also a trailing slash.'
            ),
          },
          KEY: { label: t('Client ID') },
          SECRET: { label: t('Client secret') },
        },
      };
    default:
      return {
        callbackHelp: t(
          'Register this URL at your identity provider as the address the user returns to after the login.'
        ),
        fields: {},
      };
  }
}
