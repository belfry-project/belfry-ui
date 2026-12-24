import { Alert, ClipboardCopy } from '@patternfly/react-core';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router-dom';
import { DateTimeCell, PageDetail, PageDetails, Scrollable } from '../../../../../framework';
import {
  Authenticator,
  AuthenticatorPlugin,
  ENCRYPTED_VALUE,
} from '../../../interfaces/Authenticator';
import { valueToText } from '../loginMethodUtil';
import { getTypeHints } from '../loginMethodHints';
import { getLinkedUserCount } from '../loginMethodUsage';
import {
  HIDDEN_FIELDS,
  getLoginMethodTypeLabel,
  isBooleanField,
  isSecretField,
} from '../loginMethodTypes';
import { useLoginMethodPlugins } from '../useLoginMethodPlugins';

export function LoginMethodDetails() {
  const { t } = useTranslation();
  const { authenticator } = useOutletContext<{ authenticator: Authenticator }>();
  const plugins = useLoginMethodPlugins();
  const plugin: AuthenticatorPlugin | undefined = plugins.data?.authenticators.find(
    (p) => p.type === authenticator.type
  );
  const hints = getTypeHints(authenticator.type, t);
  const callbackUrl = authenticator.configuration?.CALLBACK_URL as string | undefined;
  const [linkedUsers, setLinkedUsers] = useState<number | undefined>();
  useEffect(() => {
    void getLinkedUserCount(authenticator.id).then(setLinkedUsers);
  }, [authenticator.id]);

  return (
    <Scrollable>
      <PageDetails disableScroll>
        <PageDetail label={t('Name')}>{authenticator.name}</PageDetail>
        <PageDetail label={t('Type')}>
          {getLoginMethodTypeLabel(authenticator.type, t, plugin?.display_name)}
        </PageDetail>
        <PageDetail label={t('Enabled')}>{authenticator.enabled ? t('Yes') : t('No')}</PageDetail>
        <PageDetail label={t('Order')}>{authenticator.order}</PageDetail>
        {linkedUsers !== undefined && (
          <PageDetail label={t('Linked users')}>{linkedUsers}</PageDetail>
        )}
        {plugin?.configuration_schema
          .filter((field) => !HIDDEN_FIELDS.includes(field.name))
          .map((field) => {
            const value = authenticator.configuration?.[field.name];
            const label = hints.fields[field.name]?.label ?? field.ui_field_label ?? field.name;
            let shown: string;
            if (isSecretField(field)) {
              shown = value === ENCRYPTED_VALUE ? t('Set (never shown)') : t('Not set');
            } else if (isBooleanField(field)) {
              shown = value ? t('Yes') : t('No');
            } else if (Array.isArray(value)) {
              shown = value.map(valueToText).join(', ');
            } else {
              shown = valueToText(value);
            }
            return (
              <PageDetail key={field.name} label={label} isEmpty={shown === ''}>
                {shown}
              </PageDetail>
            );
          })}
        <PageDetail label={t('Created')}>
          <DateTimeCell
            value={authenticator.created}
            author={authenticator.summary_fields?.created_by?.username}
          />
        </PageDetail>
        <PageDetail label={t('Last modified')}>
          <DateTimeCell
            value={authenticator.modified}
            author={authenticator.summary_fields?.modified_by?.username}
          />
        </PageDetail>
      </PageDetails>
      {callbackUrl && (
        <div style={{ padding: 24, maxWidth: 900 }}>
          <Alert
            isInline
            variant="info"
            title={t('Callback URL (redirect URI)')}
            data-cy="callback-url-alert"
          >
            <p style={{ marginBottom: 8 }}>{hints.callbackHelp}</p>
            <ClipboardCopy
              isReadOnly
              hoverTip={t('Copy')}
              clickTip={t('Copied')}
              aria-label={t('Callback URL')}
              data-cy="callback-url"
            >
              {callbackUrl}
            </ClipboardCopy>
          </Alert>
        </div>
      )}
    </Scrollable>
  );
}
