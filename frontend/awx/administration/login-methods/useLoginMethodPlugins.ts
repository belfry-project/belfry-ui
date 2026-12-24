import { useGet } from '../../../common/crud/useGet';
import { awxAPI } from '../../common/api/awx-utils';
import { AuthenticatorPlugin } from '../../interfaces/Authenticator';

/** The types of login methods and the fields of their forms (superusers only). */
export function useLoginMethodPlugins() {
  return useGet<{ authenticators: AuthenticatorPlugin[] }>(awxAPI`/authenticator_plugins/`);
}
