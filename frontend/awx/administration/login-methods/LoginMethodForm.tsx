import {
  Alert,
  Card,
  CardBody,
  CardTitle,
  Gallery,
  Text,
  TextContent,
} from '@patternfly/react-core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  LoadingPage,
  PageFormSubmitHandler,
  PageFormSwitch,
  PageFormTextInput,
  PageHeader,
  PageLayout,
  useGetPageUrl,
  usePageNavigate,
} from '../../../../framework';
import { PageForm } from '../../../../framework/PageForm/PageForm';
import { PageFormExpandableSection } from '../../../../framework/PageForm/PageFormExpandableSection';
import { PageFormSingleSelect } from '../../../../framework/PageForm/Inputs/PageFormSingleSelect';
import { PageFormSection } from '../../../../framework/PageForm/Utils/PageFormSection';
import { PageFormWatch } from '../../../../framework/PageForm/Utils/PageFormWatch';
import { useGet } from '../../../common/crud/useGet';
import { usePatchRequest } from '../../../common/crud/usePatchRequest';
import { usePostRequest } from '../../../common/crud/usePostRequest';
import { awxAPI } from '../../common/api/awx-utils';
import { AwxError } from '../../common/AwxError';
import {
  Authenticator,
  AuthenticatorPlugin,
  AuthenticatorPluginField,
} from '../../interfaces/Authenticator';
import { AwxRoute } from '../../main/AwxRoutes';
import { getTypeHints, LoginMethodFieldHint } from './loginMethodHints';
import { LoginMethodFormValues, getDefaultFormValues, toPayload } from './loginMethodFormModel';
import { loginMethodErrorAdapter } from './loginMethodErrorAdapter';
import {
  HIDDEN_FIELDS,
  getLoginMethodTypeLabel,
  getShortType,
  isBooleanField,
  isChoiceField,
  isListField,
  isSecretField,
} from './loginMethodTypes';
import { useLoginMethodPlugins } from './useLoginMethodPlugins';

export function CreateLoginMethod() {
  return <LoginMethodFormPage mode="create" />;
}

export function EditLoginMethod() {
  return <LoginMethodFormPage mode="edit" />;
}

function LoginMethodFormPage(props: { mode: 'create' | 'edit' }) {
  const { mode } = props;
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const params = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const plugins = useLoginMethodPlugins();
  const authenticatorRequest = useGet<Authenticator>(
    mode === 'edit' ? awxAPI`/authenticators/${params.id ?? ''}/` : ''
  );

  const typeParam = searchParams.get('type');
  const authenticator = authenticatorRequest.data;
  const plugin = useMemo(
    () =>
      plugins.data?.authenticators.find((p) =>
        mode === 'edit'
          ? p.type === authenticator?.type
          : getShortType(p.type) === typeParam || p.type === typeParam
      ),
    [plugins.data, mode, authenticator?.type, typeParam]
  );

  if (plugins.error) return <AwxError error={plugins.error} handleRefresh={plugins.refresh} />;
  if (authenticatorRequest.error) {
    return <AwxError error={authenticatorRequest.error} />;
  }
  if (!plugins.data || (mode === 'edit' && !authenticator)) return <LoadingPage />;

  const breadcrumbs = [{ label: t('Login methods'), to: getPageUrl(AwxRoute.LoginMethods) }];

  if (mode === 'create' && !plugin) {
    return (
      <PageLayout>
        <PageHeader
          title={t('Create login method')}
          description={t('Choose the type of identity provider that your users log in with.')}
          breadcrumbs={[...breadcrumbs, { label: t('Create login method') }]}
        />
        <TypeChooser plugins={plugins.data.authenticators} />
      </PageLayout>
    );
  }

  if (!plugin) {
    return (
      <AwxError
        error={
          new Error(t('This type of login method is not supported by this version of Belfry.'))
        }
      />
    );
  }

  return (
    <LoginMethodFormInner
      mode={mode}
      plugin={plugin}
      authenticator={authenticator}
      breadcrumbs={breadcrumbs}
    />
  );
}

function TypeChooser(props: { plugins: AuthenticatorPlugin[] }) {
  const { t } = useTranslation();
  return (
    <div style={{ padding: 24 }}>
      <Gallery hasGutter>
        {props.plugins.map((plugin) => (
          <Card key={plugin.type} isFlat data-cy={`type-${getShortType(plugin.type)}`}>
            <CardTitle>
              <Link to={`?type=${getShortType(plugin.type)}`}>
                {getLoginMethodTypeLabel(plugin.type, t, plugin.display_name)}
              </Link>
            </CardTitle>
            <CardBody>{getTypeDescription(plugin.type, t)}</CardBody>
          </Card>
        ))}
      </Gallery>
    </div>
  );
}

function getTypeDescription(type: string, t: (key: string) => string): string {
  switch (getShortType(type)) {
    case 'entra_id':
      return t('Log in with accounts of a Microsoft Entra ID (Azure AD) tenant.');
    case 'okta':
      return t('Log in with Okta.');
    case 'oidc':
      return t('Log in with any identity provider that supports OpenID Connect.');
    case 'saml':
      return t('Log in with any identity provider that supports SAML 2.0.');
    default:
      return '';
  }
}

function LoginMethodFormInner(props: {
  mode: 'create' | 'edit';
  plugin: AuthenticatorPlugin;
  authenticator?: Authenticator;
  breadcrumbs: { label: string; to?: string }[];
}) {
  const { mode, plugin, authenticator, breadcrumbs } = props;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pageNavigate = usePageNavigate();
  const postRequest = usePostRequest<Record<string, unknown>, { id: number }>();
  const patchRequest = usePatchRequest<Record<string, unknown>, { id: number }>();
  const hints = getTypeHints(plugin.type, t);
  const typeLabel = getLoginMethodTypeLabel(plugin.type, t, plugin.display_name);

  const defaultValue = useMemo(
    () => getDefaultFormValues(plugin, authenticator),
    [plugin, authenticator]
  );

  const onSubmit: PageFormSubmitHandler<LoginMethodFormValues> = async (values) => {
    const payload = toPayload(values, plugin);
    let id = authenticator?.id;
    if (mode === 'create') {
      const created = await postRequest(awxAPI`/authenticators/`, payload);
      id = created.id;
    } else {
      // The type can not be changed afterwards
      delete payload.type;
      await patchRequest(awxAPI`/authenticators/${String(authenticator?.id)}/`, payload);
    }
    pageNavigate(AwxRoute.LoginMethodDetails, { params: { id } });
  };

  const fields = plugin.configuration_schema.filter((field) => !HIDDEN_FIELDS.includes(field.name));
  const basicNames = hints.basic ?? fields.filter((field) => field.required).map((f) => f.name);
  const basicFields = basicNames
    .map((name) => fields.find((field) => field.name === name))
    .filter((field): field is AuthenticatorPluginField => field !== undefined);
  const advancedFields = fields.filter((field) => !basicNames.includes(field.name));
  const title =
    mode === 'create'
      ? t('Create {{type}} login method', { type: typeLabel })
      : t('Edit {{name}}', { name: authenticator?.name ?? '' });

  return (
    <PageLayout>
      <PageHeader
        title={title}
        breadcrumbs={[
          ...breadcrumbs,
          { label: mode === 'create' ? t('Create login method') : t('Edit login method') },
        ]}
      />
      <PageForm<LoginMethodFormValues>
        submitText={mode === 'create' ? t('Create login method') : t('Save login method')}
        onSubmit={onSubmit}
        cancelText={t('Cancel')}
        onCancel={() => void navigate(-1)}
        defaultValue={defaultValue}
        errorAdapter={loginMethodErrorAdapter}
      >
        <PageFormTextInput<LoginMethodFormValues>
          name="name"
          label={t('Name')}
          labelHelp={t(
            'The name on the button of the login page. Choose something your users recognise, for example the name of your company.'
          )}
          placeholder={t('Enter a name')}
          isRequired
          maxLength={255}
        />
        {basicFields.map((field) => (
          <ConfigField
            key={field.name}
            field={field}
            hint={hints.fields[field.name]}
            isEdit={mode === 'edit'}
          />
        ))}
        <PageFormSwitch<LoginMethodFormValues>
          name="enabled"
          label={t('Enabled')}
          labelHelp={t(
            'When off, nobody can log in with this login method and its button is hidden.'
          )}
        />
        <PageFormExpandableSection singleColumn>
          {advancedFields.map((field) => (
            <ConfigField
              key={field.name}
              field={field}
              hint={hints.fields[field.name]}
              isEdit={mode === 'edit'}
            />
          ))}
          <PageFormTextInput<LoginMethodFormValues>
            name="order"
            type="number"
            label={t('Order')}
            labelHelp={t(
              'Login methods are shown in this order on the login page, lowest first. Leave empty to let the server choose.'
            )}
            min={0}
          />
          <PageFormSwitch<LoginMethodFormValues>
            name="create_objects"
            label={t('Create organizations and teams')}
            labelHelp={t(
              'When a mapping gives a role in an organization or team that does not exist yet, create it at login.'
            )}
          />
          <PageFormSwitch<LoginMethodFormValues>
            name="remove_users"
            label={t('Remove access when no longer matching')}
            labelHelp={t(
              'Take back the access that mappings gave a user when the user no longer matches, at the next login. A mapping can override this.'
            )}
          />
        </PageFormExpandableSection>
        {hints.groupsHelp && (
          <PageFormSection singleColumn>
            <TextContent>
              <Text component="small">{hints.groupsHelp}</Text>
            </TextContent>
          </PageFormSection>
        )}
      </PageForm>
    </PageLayout>
  );
}

function ConfigField(props: {
  field: AuthenticatorPluginField;
  hint?: LoginMethodFieldHint;
  isEdit: boolean;
}) {
  const { field, hint, isEdit } = props;
  const { t } = useTranslation();
  const name: `configuration.${string}` = `configuration.${field.name}`;
  const label = hint?.label ?? field.ui_field_label ?? field.name;
  const help = hint?.help ?? field.help_text;

  if (isBooleanField(field)) {
    return (
      <>
        <PageFormSwitch<LoginMethodFormValues> name={name} label={label} labelHelp={help} />
        {field.name === 'LINK_EXISTING_USERS' && (
          <PageFormWatch<LoginMethodFormValues, typeof name, boolean> watch={name}>
            {(value) =>
              value ? (
                <PageFormSection singleColumn>
                  <Alert
                    isInline
                    variant="warning"
                    title={t('Existing users can be taken over by this login method')}
                    data-cy="link-existing-users-warning"
                  >
                    {t(
                      'A user who logs in with a matching username or email becomes the existing user, with all its access. This only happens for users without a password who are not system administrators or auditors. Do not turn this on for an identity provider where people can register themselves or choose their own username or email address. Turn it on to move existing users to this login method, and turn it off again afterwards.'
                    )}
                  </Alert>
                </PageFormSection>
              ) : null
            }
          </PageFormWatch>
        )}
      </>
    );
  }

  if (isChoiceField(field)) {
    const values = getChoiceValues(field);
    return (
      <PageFormSingleSelect<LoginMethodFormValues>
        name={name}
        label={label}
        labelHelp={help}
        isRequired={field.required}
        placeholder={t('Select')}
        disableSortOptions
        options={values.map((value) => ({
          value,
          label: hint?.choices?.[value] ?? value,
        }))}
      />
    );
  }

  if (isSecretField(field)) {
    return (
      <PageFormTextInput<LoginMethodFormValues>
        name={name}
        type="password"
        label={label}
        labelHelp={help}
        placeholder={isEdit ? t('Unchanged (the stored secret is never shown)') : undefined}
        helperText={isEdit ? t('Leave empty to keep the current secret.') : undefined}
        isRequired={field.required && !isEdit}
        autoComplete="new-password"
      />
    );
  }

  return (
    <PageFormTextInput<LoginMethodFormValues>
      name={name}
      type={field.type === 'URLField' ? 'url' : 'text'}
      label={label}
      labelHelp={
        isListField(field)
          ? [help ?? '', t('Separate several values with spaces.')].filter(Boolean)
          : help
      }
      placeholder={hint?.placeholder}
      isRequired={field.required}
    />
  );
}

function getChoiceValues(field: AuthenticatorPluginField): string[] {
  const choices = field.choices ?? [];
  if (!Array.isArray(choices)) return Object.keys(choices);
  return choices.map((choice) => (typeof choice === 'string' ? choice : String(choice.value)));
}
