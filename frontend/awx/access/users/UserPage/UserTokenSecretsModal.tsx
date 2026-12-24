import { Alert, Button, ClipboardCopy, ClipboardCopyVariant, Modal } from '@patternfly/react-core';
import { SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { PageDetail, PageDetails } from '../../../../../framework';
import { formatDateString } from '../../../../../framework/utils/formatDateString';
import { Token } from '../../../interfaces/Token';

/** Shows the new token. It is only known right after it was created and can not be shown again. */
export function UserTokenSecretsModal(props: {
  onClose: (value: SetStateAction<Token | undefined>) => void;
  newToken: Token;
}) {
  const { t } = useTranslation();
  const { token } = props.newToken;
  const close = () => props.onClose(undefined);
  return (
    <Modal
      aria-label={t('Your new API token')}
      isOpen
      variant="medium"
      position="top"
      title={t('Your new API token')}
      onClose={close}
      hasNoBodyWrapper
      actions={[
        <Button key="close" variant="primary" onClick={close} data-cy="token-modal-close">
          {t('I have copied the token')}
        </Button>,
      ]}
    >
      <Alert
        isInline
        variant="warning"
        title={t('Copy the token now. It is shown only once and can not be shown again.')}
        data-cy="token-once-notice"
      >
        {t(
          'Belfry only keeps a fingerprint of the token. If you lose it, revoke it and create a new one. Keep it secret like a password.'
        )}
      </Alert>
      <PageDetails numberOfColumns="single">
        <PageDetail label={t('Token')}>
          <ClipboardCopy
            isReadOnly
            variant={ClipboardCopyVariant.expansion}
            hoverTip={t('Copy')}
            clickTip={t('Copied')}
            data-cy="token-value"
          >
            {token ?? ''}
          </ClipboardCopy>
        </PageDetail>
        <PageDetail label={t('Access')}>
          {props.newToken.scope === 'read' ? t('Read only') : t('Read and write')}
        </PageDetail>
        <PageDetail label={t('Expires')}>{formatDateString(props.newToken.expires)}</PageDetail>
        <PageDetail label={t('How to use it')}>
          <ClipboardCopy isReadOnly hoverTip={t('Copy')} clickTip={t('Copied')}>
            {`curl -H "Authorization: Bearer ${token ?? ''}" ${window.location.origin}/api/v2/me/`}
          </ClipboardCopy>
        </PageDetail>
      </PageDetails>
    </Modal>
  );
}
