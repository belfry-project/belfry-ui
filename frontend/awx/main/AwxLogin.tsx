import { Page } from '@patternfly/react-core';
import useSWR, { mutate } from 'swr';
import { LoadingState } from '../../../framework/components/LoadingState';
import BelfryBrand from '../../assets/belfry-logo.svg';
import { AnsibleLogin } from '../../common/AnsibleLogin/AnsibleLogin';
import { requestGet } from '../../common/crud/Data';
import { UiAuth } from '../interfaces/Authenticator';
import { awxAPI } from '../common/api/awx-utils';
import { useAwxActiveUser } from '../common/useAwxActiveUser';
import { AwxConfigProvider } from '../common/useAwxConfig';
import { WebSocketProvider } from '../common/useAwxWebSocket';
import { DocsVersionProvider } from '../common/useDocsVersion';

export function AwxLogin(props: { children: React.ReactNode }) {
  const { activeAwxUser, refreshActiveAwxUser } = useAwxActiveUser();

  // The login methods (Okta, Microsoft Entra ID, ...) an administrator has turned on. The local username and
  // password form always stays. A backend without /api/v2/ui_auth/ answers with an error: then there are none.
  const uiAuth = useSWR<UiAuth>(activeAwxUser === null ? awxAPI`/ui_auth/` : null, requestGet, {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
  });

  if (activeAwxUser === undefined || (activeAwxUser === null && uiAuth.isLoading)) {
    return (
      <Page>
        <LoadingState />
      </Page>
    );
  }

  if (!activeAwxUser) {
    return (
      <AnsibleLogin
        loginApiUrl="/api/login/"
        authOptions={uiAuth.data?.ssos}
        onSuccess={() => {
          refreshActiveAwxUser?.();
          void mutate(() => true);
        }}
        brandImg={<BelfryBrand style={{ height: 64 }} aria-label={process.env.PRODUCT} />}
        brandImgAlt={process.env.PRODUCT}
      />
    );
  }

  return (
    <DocsVersionProvider version={undefined}>
      <WebSocketProvider>
        <AwxConfigProvider>{props.children}</AwxConfigProvider>
      </WebSocketProvider>
    </DocsVersionProvider>
  );
}
