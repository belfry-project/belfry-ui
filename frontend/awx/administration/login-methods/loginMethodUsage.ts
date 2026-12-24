import { requestGet } from '../../../common/crud/Data';
import { AwxItemsResponse } from '../../common/AwxItemsResponse';
import { awxAPI } from '../../common/api/awx-utils';
import { Authenticator } from '../../interfaces/Authenticator';
import { AwxUser } from '../../interfaces/User';

/** How many users log in through this login method. `undefined` when the API can not tell. */
export async function getLinkedUserCount(authenticatorId: number): Promise<number | undefined> {
  try {
    const response = await requestGet<AwxItemsResponse<AwxUser>>(
      awxAPI`/users/?authenticator_users__provider__id=${String(authenticatorId)}&page_size=1`
    );
    return typeof response.count === 'number' ? response.count : undefined;
  } catch {
    return undefined;
  }
}

/** True when local username and password login is turned off (setting DISABLE_LOCAL_AUTH). */
export async function isLocalLoginDisabled(): Promise<boolean> {
  try {
    const settings = await requestGet<{ DISABLE_LOCAL_AUTH?: boolean }>(
      awxAPI`/settings/authentication/`
    );
    return settings.DISABLE_LOCAL_AUTH === true;
  } catch {
    return false;
  }
}

/** Number of enabled login methods, excluding the given ones. */
export async function countEnabledOthers(excludeIds: number[]): Promise<number> {
  const response = await requestGet<AwxItemsResponse<Authenticator>>(
    awxAPI`/authenticators/?enabled=true&page_size=200`
  );
  return response.results.filter((a) => !excludeIds.includes(a.id)).length;
}
