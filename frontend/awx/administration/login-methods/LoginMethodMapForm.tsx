import { Alert, Button } from '@patternfly/react-core';
import { MinusCircleIcon, PlusCircleIcon } from '@patternfly/react-icons';
import { useMemo } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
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
import { PageFormSingleSelect } from '../../../../framework/PageForm/Inputs/PageFormSingleSelect';
import { PageFormTextArea } from '../../../../framework/PageForm/Inputs/PageFormTextArea';
import { PageFormSection } from '../../../../framework/PageForm/Utils/PageFormSection';
import { PageFormWatch } from '../../../../framework/PageForm/Utils/PageFormWatch';
import { useGet } from '../../../common/crud/useGet';
import { usePatchRequest } from '../../../common/crud/usePatchRequest';
import { usePostRequest } from '../../../common/crud/usePostRequest';
import { awxAPI } from '../../common/api/awx-utils';
import { AwxError } from '../../common/AwxError';
import { Authenticator, AuthenticatorMap } from '../../interfaces/Authenticator';
import { AwxRoute } from '../../main/AwxRoutes';
import { GROUPS_ENTRA_HELP } from './loginMethodHints';
import { loginMethodErrorAdapter } from './loginMethodErrorAdapter';
import { ENTRA_ID_TYPE } from './loginMethodTypes';
import {
  ATTRIBUTE_OPERATORS,
  MapFormValues,
  TriggerKind,
  getDefaultMapValues,
  splitLines,
  toMapPayload,
} from './mapFormModel';

const EXAMPLE_GROUP_ID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
const EXAMPLE_GROUP_NAME = 'belfry-admins';
const EXAMPLE_CLAIM = 'department';

export function CreateLoginMethodMap() {
  return <LoginMethodMapFormPage mode="create" />;
}

export function EditLoginMethodMap() {
  return <LoginMethodMapFormPage mode="edit" />;
}

function LoginMethodMapFormPage(props: { mode: 'create' | 'edit' }) {
  const { mode } = props;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pageNavigate = usePageNavigate();
  const getPageUrl = useGetPageUrl();
  const params = useParams<{ id: string; mapId: string }>();
  const authenticatorRequest = useGet<Authenticator>(awxAPI`/authenticators/${params.id ?? ''}/`);
  const mapRequest = useGet<AuthenticatorMap>(
    mode === 'edit' ? awxAPI`/authenticator_maps/${params.mapId ?? ''}/` : ''
  );
  const postRequest = usePostRequest<Record<string, unknown>, unknown>();
  const patchRequest = usePatchRequest<Record<string, unknown>, unknown>();
  const authenticator = authenticatorRequest.data;
  const map = mapRequest.data;
  const defaultValue = useMemo(() => getDefaultMapValues(map), [map]);

  if (authenticatorRequest.error) return <AwxError error={authenticatorRequest.error} />;
  if (mapRequest.error) return <AwxError error={mapRequest.error} />;
  if (!authenticator || (mode === 'edit' && !map)) return <LoadingPage />;

  const onSubmit: PageFormSubmitHandler<MapFormValues> = async (
    values,
    _setError,
    setFieldError
  ) => {
    if (
      (values.trigger_kind === 'groups' || values.trigger_kind === 'both') &&
      !splitLines(values.has_or).length &&
      !splitLines(values.has_and).length &&
      !splitLines(values.has_not).length
    ) {
      setFieldError('has_or', { message: t('Enter at least one group.') });
      return false;
    }
    const payload = toMapPayload(values, authenticator.id);
    if (mode === 'create') {
      await postRequest(awxAPI`/authenticator_maps/`, payload);
    } else {
      await patchRequest(awxAPI`/authenticator_maps/${String(map?.id)}/`, payload);
    }
    pageNavigate(AwxRoute.LoginMethodMappings, { params: { id: authenticator.id } });
  };

  const title = mode === 'create' ? t('Create mapping') : t('Edit {{name}}', { name: map?.name });
  return (
    <PageLayout>
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: t('Login methods'), to: getPageUrl(AwxRoute.LoginMethods) },
          {
            label: authenticator.name,
            to: getPageUrl(AwxRoute.LoginMethodMappings, { params: { id: authenticator.id } }),
          },
          { label: title },
        ]}
      />
      <PageForm<MapFormValues>
        submitText={mode === 'create' ? t('Create mapping') : t('Save mapping')}
        onSubmit={onSubmit}
        cancelText={t('Cancel')}
        onCancel={() => void navigate(-1)}
        defaultValue={defaultValue}
        errorAdapter={loginMethodErrorAdapter}
      >
        <MapInputs authenticator={authenticator} savedKind={defaultValue.trigger_kind} />
      </PageForm>
    </PageLayout>
  );
}

function MapInputs(props: { authenticator: Authenticator; savedKind: TriggerKind }) {
  const { authenticator, savedKind } = props;
  const { t } = useTranslation();
  const groupsClaim = (authenticator.configuration?.GROUPS_CLAIM as string | undefined) || 'groups';
  const isEntra = authenticator.type === ENTRA_ID_TYPE;

  return (
    <>
      <PageFormTextInput<MapFormValues>
        name="name"
        label={t('Name')}
        placeholder={t('Enter a name')}
        isRequired
        maxLength={255}
      />
      <PageFormSingleSelect<MapFormValues>
        name="map_type"
        label={t('What the mapping gives')}
        isRequired
        placeholder={t('Select')}
        disableSortOptions
        options={[
          { value: 'team', label: t('Role in a team') },
          { value: 'organization', label: t('Role in an organization') },
          { value: 'is_superuser', label: t('System administrator') },
          { value: 'allow', label: t('Permission to log in') },
          { value: 'role', label: t('Other role') },
        ]}
      />
      <PageFormWatch<MapFormValues, 'map_type'> watch="map_type">
        {(mapType) => (
          <>
            {mapType === 'allow' && (
              <PageFormSection singleColumn>
                <Alert isInline variant="info" title={t('Only matching users can log in')}>
                  {t(
                    'When this login method has a mapping that gives permission to log in, users who match none of them are refused at login.'
                  )}
                </Alert>
              </PageFormSection>
            )}
            {mapType === 'is_superuser' && (
              <PageFormSection singleColumn>
                <Alert isInline variant="info" title={t('System administrator')}>
                  {t(
                    'Matching users are system administrators. Without "Take back", the access stays after the user stops matching.'
                  )}
                </Alert>
              </PageFormSection>
            )}
            {mapType === 'team' && (
              <>
                <PageFormTextInput<MapFormValues>
                  name="team"
                  label={t('Team')}
                  labelHelp={t('The name of the team.')}
                  isRequired
                />
                <PageFormTextInput<MapFormValues>
                  name="organization"
                  label={t('Organization')}
                  labelHelp={t('The name of the organization of the team.')}
                  isRequired
                />
              </>
            )}
            {mapType === 'organization' && (
              <PageFormTextInput<MapFormValues>
                name="organization"
                label={t('Organization')}
                labelHelp={t('The name of the organization.')}
                isRequired
              />
            )}
            {mapType === 'role' && (
              <>
                <PageFormTextInput<MapFormValues>
                  name="organization"
                  label={t('Organization')}
                  labelHelp={t('Only for roles that belong to an organization.')}
                />
                <PageFormTextInput<MapFormValues>
                  name="team"
                  label={t('Team')}
                  labelHelp={t('Only for roles that belong to a team.')}
                />
              </>
            )}
            {['team', 'organization', 'role'].includes(mapType) && (
              <PageFormTextInput<MapFormValues>
                name="role"
                label={t('Role')}
                labelHelp={t(
                  'The name of the role definition, for example "Team Member", "Organization Admin" or "Platform Auditor".'
                )}
                isRequired
              />
            )}
          </>
        )}
      </PageFormWatch>
      <PageFormSingleSelect<MapFormValues>
        name="trigger_kind"
        label={t('Applies to users who')}
        isRequired
        placeholder={t('Select')}
        disableSortOptions
        options={[
          { value: 'groups', label: t('are in groups') },
          { value: 'attributes', label: t('have certain attributes (claims)') },
          { value: 'always', label: t('log in (everyone)') },
          { value: 'never', label: t('never (turned off)') },
          // only for a saved mapping that has these: the form keeps them, it does not offer to make new ones
          ...(savedKind === 'both'
            ? [{ value: 'both', label: t('are in groups and have certain attributes (as saved)') }]
            : []),
          ...(savedKind === 'custom'
            ? [{ value: 'custom', label: t('as saved (shown below, not editable here)') }]
            : []),
        ]}
      />
      <PageFormWatch<MapFormValues, 'trigger_kind'> watch="trigger_kind">
        {(kind) => (
          <>
            {(kind === 'groups' || kind === 'both') && (
              <PageFormSection singleColumn>
                <GroupTriggers groupsClaim={groupsClaim} isEntra={isEntra} />
              </PageFormSection>
            )}
            {(kind === 'attributes' || kind === 'both') && (
              <PageFormSection singleColumn>
                <AttributeTriggers />
              </PageFormSection>
            )}
            {kind === 'custom' && (
              <PageFormSection singleColumn>
                <Alert
                  isInline
                  variant="info"
                  title={t('These triggers can not be changed in this form')}
                >
                  {t(
                    'They were saved in a way this form can not show. They are kept as they are when you save. Choose another kind above to replace them.'
                  )}
                </Alert>
                <PageFormTextArea<MapFormValues>
                  name="custom_triggers"
                  label={t('Triggers')}
                  isReadOnly
                />
              </PageFormSection>
            )}
            {kind === 'always' && (
              <PageFormSection singleColumn>
                <Alert isInline variant="info" title={t('Every user who logs in matches')} />
              </PageFormSection>
            )}
          </>
        )}
      </PageFormWatch>
      <PageFormSwitch<MapFormValues>
        name="revoke"
        label={t('Take back')}
        labelHelp={t(
          'When on, the access is removed again at a later login when the user no longer matches. Access changes only when the user logs in.'
        )}
      />
      <PageFormTextInput<MapFormValues>
        name="order"
        type="number"
        label={t('Order')}
        labelHelp={t('Mappings are applied in this order, lowest first. Leave empty to use 0.')}
        min={0}
      />
    </>
  );
}

function GroupTriggers(props: { groupsClaim: string; isEntra: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <p style={{ marginBottom: 8 }}>
        {t(
          'The groups come from the claim "{{claim}}" of this login method. One group per line; a comma is part of the name.',
          {
            claim: props.groupsClaim,
          }
        )}
      </p>
      {props.isEntra && (
        <Alert
          isInline
          variant="warning"
          title={t('Microsoft Entra ID sends group IDs, not names')}
          style={{ marginBottom: 16 }}
          data-cy="entra-groups-warning"
        >
          {GROUPS_ENTRA_HELP(t)}
        </Alert>
      )}
      <div style={{ display: 'grid', gap: 16 }}>
        <PageFormTextArea<MapFormValues>
          name="has_or"
          label={t('In any of these groups')}
          labelHelp={t('The user matches when in at least one of these groups.')}
          placeholder={props.isEntra ? EXAMPLE_GROUP_ID : EXAMPLE_GROUP_NAME}
        />
        <PageFormTextArea<MapFormValues>
          name="has_and"
          label={t('In all of these groups')}
          labelHelp={t('The user matches only when in every one of these groups.')}
        />
        <PageFormTextArea<MapFormValues>
          name="has_not"
          label={t('In none of these groups')}
          labelHelp={t('The user does not match when in one of these groups.')}
        />
      </div>
    </>
  );
}

function AttributeTriggers() {
  const { t } = useTranslation();
  const { control, getValues } = useFormContext<MapFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'attributes' });
  return (
    <>
      <p style={{ marginBottom: 8 }}>
        {t(
          'Match on other claims of the identity token, for example department or email. For "is one of", put one value per line.'
        )}
      </p>
      <PageFormSingleSelect<MapFormValues>
        name="join_condition"
        label={t('A user matches when')}
        placeholder={t('Select')}
        disableSortOptions
        options={[
          { value: 'or', label: t('any of the attributes match') },
          { value: 'and', label: t('all of the attributes match') },
        ]}
      />
      {fields.map((field, index) => (
        <div
          key={field.id}
          data-cy={`attribute-row-${index}`}
          style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 12 }}
        >
          <div style={{ flex: 1 }}>
            <PageFormTextInput<MapFormValues>
              name={`attributes.${index}.claim`}
              label={t('Claim')}
              placeholder={EXAMPLE_CLAIM}
              isRequired
            />
          </div>
          <div style={{ flex: 1 }}>
            <PageFormSingleSelect<MapFormValues>
              name={`attributes.${index}.operator`}
              label={t('Condition')}
              placeholder={t('Select')}
              disableSortOptions
              options={ATTRIBUTE_OPERATORS.map((operator) => ({
                value: operator,
                label: {
                  equals: t('equals'),
                  contains: t('contains'),
                  matches: t('matches (regular expression)'),
                  ends_with: t('ends with'),
                  in: t('is one of'),
                }[operator],
              }))}
            />
          </div>
          <div style={{ flex: 1 }}>
            {/* A text area, so that "is one of" can hold a value on each line; it is as high as its text */}
            <PageFormTextArea<MapFormValues>
              name={`attributes.${index}.value`}
              label={t('Value')}
              isRequired
              validate={(value: string) =>
                getValues(`attributes.${index}.operator`) === 'in' || splitLines(value).length <= 1
                  ? undefined
                  : t('Enter one value, or choose "is one of" for a list.')
              }
            />
          </div>
          <Button
            variant="plain"
            aria-label={t('Remove attribute {{number}}', { number: index + 1 })}
            onClick={() => remove(index)}
            isDisabled={fields.length === 1}
            // next to the fields, below the height of their labels
            style={{ marginTop: 28 }}
          >
            <MinusCircleIcon />
          </Button>
        </div>
      ))}
      <Button
        variant="link"
        icon={<PlusCircleIcon />}
        onClick={() => append({ claim: '', operator: 'equals', value: '' })}
        style={{ marginTop: 8 }}
      >
        {t('Add attribute')}
      </Button>
    </>
  );
}
