import { TFunction } from 'i18next';

/**
 * Text for the `auth_failed=<code>` the server puts in the address when a login through an external login method fails.
 * Unknown codes get the generic text.
 */
export function getAuthFailedMessage(code: string | null | undefined, t: TFunction): string {
  switch (code) {
    case 'authenticator_disabled':
      return t(
        'This login method is turned off. Use another login method or ask an administrator.'
      );
    case 'invalid_token':
      return t(
        'The identity provider sent a login that could not be accepted. Try again, and ask an administrator to check the login method if it keeps failing.'
      );
    case 'invalid_state':
      return t('The login took too long or was interrupted. Please try again.');
    case 'canceled':
      return t('The login was canceled at the identity provider.');
    case 'wrong_tenant':
      return t(
        'This account does not belong to the Microsoft Entra ID tenant that is set up for this login method.'
      );
    case 'groups_overage':
      return t(
        'This account is a member of too many groups for Microsoft Entra ID to send them all. An administrator has to limit the groups in the app registration.'
      );
    case 'inactive_user':
      return t('This account is disabled. Ask an administrator to turn it on.');
    case 'access_denied':
      return t('You are not allowed to log in with this login method.');
    case 'identity_changed':
      return t(
        'The settings of the login method changed since you last logged in. An administrator has to check this account.'
      );
    case 'roles_failed':
      return t(
        'Your access rights could not be updated, so you were not logged in. Try again, or tell an administrator.'
      );
    case 'provider_unavailable':
      return t('The identity provider could not be reached. Please try again later.');
    case 'provider_misconfigured':
      return t(
        'The identity provider answered with data that does not match the settings of this login method. Tell an administrator.'
      );
    case 'no_stable_identifier':
      return t(
        'The identity provider did not send a stable user identifier. Tell an administrator: the identity provider has to send a persistent NameID, or the login method needs an attribute that identifies the user.'
      );
    case 'site_url_misconfigured':
      return t(
        'The address of this site is not set up for logins yet. An administrator has to set the base URL of the service in the system settings.'
      );
    case 'federated_token_unavailable':
      return t(
        'This login method could not identify itself to Microsoft Entra ID. Tell an administrator to check its federated credential.'
      );
    case 'account_conflict':
      return t('Your account could not be created. Tell an administrator.');
    default:
      return t('The login was refused. Try again, or ask an administrator.');
  }
}
