import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import {
  LoadingPage,
  PageFormSelect,
  PageFormSubmitHandler,
  PageFormTextInput,
  PageHeader,
  PageLayout,
  useGetPageUrl,
  usePageNavigate,
} from '../../../../framework';
import { PageFormSection } from '../../../../framework/PageForm/Utils/PageFormSection';
import { usePostRequest } from '../../../common/crud/usePostRequest';
import { awxAPI } from '../../common/api/awx-utils';
import { AwxPageForm } from '../../common/AwxPageForm';
import { useAwxActiveUser } from '../../common/useAwxActiveUser';
import { Token } from '../../interfaces/Token';
import { AwxUser } from '../../interfaces/User';
import { AwxRoute } from '../../main/AwxRoutes';
import { ExternalUserTokenNotice } from './UserPage/UserTokens';

export function CreateUserToken(props: { onSuccessfulCreate: (newToken: Token) => void }) {
  const params = useParams<{ id: string }>();
  const { activeAwxUser } = useAwxActiveUser();
  const pageNavigate = usePageNavigate();

  useEffect(() => {
    if (activeAwxUser === undefined || activeAwxUser?.id.toString() !== params.id) {
      // tokens can only be created for yourself: back to the details of the active user
      pageNavigate(AwxRoute.UserDetails, { params: { id: activeAwxUser?.id } });
    }
  }, [activeAwxUser, params.id, pageNavigate]);

  if (!activeAwxUser) return <LoadingPage breadcrumbs tabs />;

  return activeAwxUser?.id.toString() === params.id ? (
    <CreateUserTokenInternal user={activeAwxUser} onCreate={props.onSuccessfulCreate} />
  ) : (
    <></>
  );
}

function CreateUserTokenInternal(props: { user: AwxUser; onCreate: (newToken: Token) => void }) {
  const { user } = props;
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const navigate = useNavigate();
  const postRequest = usePostRequest<Partial<Token>, Token>();
  const pageNavigate = usePageNavigate();

  const onCancel = () => void navigate(-1);
  const onSubmit: PageFormSubmitHandler<Partial<Token>> = async (tokenInput) => {
    const newToken = await postRequest(awxAPI`/tokens/`, tokenInput);
    props.onCreate(newToken);
    pageNavigate(AwxRoute.UserTokenDetails, { params: { id: user.id, tokenid: newToken.id } });
  };

  return (
    <PageLayout>
      <PageHeader
        title={t('Create API token')}
        description={t(
          'The token is shown once, right after it is created. Use it in the header "Authorization: Bearer <token>".'
        )}
        breadcrumbs={[
          { label: t('Users'), to: getPageUrl(AwxRoute.Users) },
          {
            label: user.username,
            to: getPageUrl(AwxRoute.UserDetails, { params: { id: user.id } }),
          },
          {
            label: t('API tokens'),
            to: getPageUrl(AwxRoute.UserTokens, { params: { id: user.id } }),
          },
          { label: t('Create API token') },
        ]}
      />
      <PageFormSection singleColumn>
        <ExternalUserTokenNotice user={user} />
      </PageFormSection>
      <AwxPageForm<Partial<Token>>
        submitText={t('Create token')}
        onSubmit={onSubmit}
        cancelText={t('Cancel')}
        onCancel={onCancel}
      >
        <UserTokenFormInputs />
      </AwxPageForm>
    </PageLayout>
  );
}

function UserTokenFormInputs() {
  const { t } = useTranslation();
  return (
    <>
      <PageFormTextInput<Partial<Token>>
        name="description"
        label={t('Description')}
        labelHelp={t('What the token is used for, so you know later which one to revoke.')}
        placeholder={t('Enter token description')}
        isRequired={false}
      />
      <PageFormSelect<Partial<Token>>
        name="scope"
        label={t('Access')}
        labelHelp={t(
          'Read only: the token can only look at things. It is refused for everything that changes something, including launching jobs. Read and write: the token can do everything you can.'
        )}
        placeholderText={t('Select the access of the token')}
        options={[
          { label: t('Read only'), value: 'read' },
          { label: t('Read and write'), value: 'write' },
        ]}
        isRequired
      />
    </>
  );
}
