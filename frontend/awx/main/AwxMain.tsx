import '@patternfly/patternfly/patternfly-addons.css';
import '@patternfly/patternfly/patternfly-base.css';
import '@patternfly/patternfly/patternfly-charts.css';

import '@patternfly/patternfly/patternfly-charts-theme-dark.css';

import { Page } from '@patternfly/react-core';
import { Suspense } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { PageFramework } from '../../../framework';
import { LoadingState } from '../../../framework/components/LoadingState';
import '../../common/i18n';
import { AwxActiveUserProvider } from '../common/useAwxActiveUser';
import { AwxApp } from './AwxApp';
import { AwxLogin } from './AwxLogin';

// eslint-disable-next-line no-restricted-exports
export default function AwxMain() {
  return (
    <BrowserRouter>
      <PageFramework defaultRefreshInterval={10}>
        <AwxActiveUserProvider>
          {/* A component waits (suspends) while its translations are loading. Without this boundary React ends with
              an error and an empty page when that happens in an update, for example when the answer of the API
              shows the login form before the translations are there. */}
          <Suspense
            fallback={
              <Page>
                <LoadingState />
              </Page>
            }
          >
            <AwxLogin>
              <AwxApp />
            </AwxLogin>
          </Suspense>
        </AwxActiveUserProvider>
      </PageFramework>
    </BrowserRouter>
  );
}
