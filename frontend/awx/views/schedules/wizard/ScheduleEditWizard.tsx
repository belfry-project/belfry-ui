import { DateTime } from 'luxon';
import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import {
  PageHeader,
  PageLayout,
  PageWizard,
  PageWizardStep,
  usePageNavigate,
} from '../../../../../framework';
import { useGetPageUrl } from '../../../../../framework/PageNavigation/useGetPageUrl';
import { AwxRoute } from '../../../main/AwxRoutes';
import { RuleFields, ScheduleFormWizard, schedulePageUrl } from '../types';
import { awxErrorAdapter } from '../../../common/adapters/awxErrorAdapter';
import { RulesStep } from './RulesStep';
import { RRuleSet, rrulestr } from 'rrule';
import { ExceptionsStep } from './ExceptionsStep';
import { SurveyStep } from '../../../common/SurveyStep';
import { NodePromptsStep as PromptsStep } from '../../../resources/templates/WorkflowVisualizer/wizard/NodePromptsStep';
import { WizardFormValues } from '../../../resources/templates/WorkflowVisualizer/types';
import { shouldHideOtherStep } from '../../../resources/templates/WorkflowVisualizer/wizard/helpers';
import { useGet, useGetItem } from '../../../../common/crud/useGet';
import { AwxItemsResponse } from '../../../common/AwxItemsResponse';
import { LaunchConfiguration } from '../../../interfaces/LaunchConfiguration';
import { Survey } from '../../../interfaces/Survey';
import { ScheduleOriginal, getInitialPrompt, getSavedSurveyAnswers } from '../hooks/scheduleValues';
import { Schedule } from '../../../interfaces/Schedule';
import { Credential } from '../../../interfaces/Credential';
import { InstanceGroup } from '../../../interfaces/InstanceGroup';
import { Label } from '../../../interfaces/Label';
import { JobTemplate } from '../../../interfaces/JobTemplate';
import { WorkflowJobTemplate } from '../../../interfaces/WorkflowJobTemplate';
import { awxAPI } from '../../../common/api/awx-utils';
import { RULES_DEFAULT_VALUES } from './constants';
import { ScheduleSelectStep } from './ScheduleSelectStep';
import { ScheduleReviewStep } from './ScheduleReviewStep';
import { StandardizedFormData } from './ScheduleAddWizard';
import { useProcessSchedule } from '../hooks/useProcessSchedules';
import { useGetScheduleUrl } from '../hooks/useGetScheduleUrl';
import { RequestError } from '../../../../common/crud/RequestError';
import { postRequest } from '../../../../common/crud/Data';
import { useSetRRuleItemToRuleSet } from '../hooks/useSetRRuleItemToRuleSet';

/**
 *
 * @param {string} resourceEndPoint - This is passed down to the <ScheduleSelectStep/> so it can fetch the resource
 * to which the schedule belongs
 */
export function ScheduleEditWizard(props: { resourceEndPoint: string }) {
  const { resourceEndPoint } = props;
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const navigate = useNavigate();
  const pageNavigate = usePageNavigate();
  const processSchedules = useProcessSchedule();
  const getScheduleUrl = useGetScheduleUrl();
  const getRuleSet = useSetRRuleItemToRuleSet();
  const params = useParams<{ id?: string; schedule_id?: string }>();

  const { data: schedule } = useGetItem<Schedule>(awxAPI`/schedules/`, params.schedule_id);
  const scheduleUrl = (related: string) =>
    schedule ? awxAPI`/schedules/${schedule.id.toString()}/${related}/` : undefined;
  const listQuery = { page_size: 200 };
  // These are read once. A failed request is not retried, the wizard must not start over.
  const once = { shouldRetryOnError: false, revalidateOnFocus: false };
  const credentials = useGet<AwxItemsResponse<Credential>>(
    scheduleUrl('credentials'),
    listQuery,
    once
  );
  const labels = useGet<AwxItemsResponse<Label>>(scheduleUrl('labels'), listQuery, once);
  const instanceGroups = useGet<AwxItemsResponse<InstanceGroup>>(
    scheduleUrl('instance_groups'),
    listQuery,
    once
  );
  // Only job templates and workflow job templates have prompts and a survey.
  const templateType = getTemplateType(schedule);
  const templateUrl =
    schedule && templateType
      ? `${templateType === 'job_template' ? awxAPI`/job_templates/` : awxAPI`/workflow_job_templates/`}${schedule.unified_job_template.toString()}`
      : undefined;
  const template = useGet<JobTemplate | WorkflowJobTemplate>(
    templateUrl && `${templateUrl}/`,
    undefined,
    once
  );
  const launch = useGet<LaunchConfiguration>(
    templateUrl && `${templateUrl}/launch/`,
    undefined,
    once
  );
  const survey = useGet<Survey>(
    launch.data?.survey_enabled ? `${templateUrl ?? ''}/survey_spec/` : undefined,
    undefined,
    once
  );

  const handleSubmit = async (formValues: ScheduleFormWizard, original: ScheduleOriginal) => {
    const { rules, exceptions, ...rest } = formValues;
    const ruleset = getRuleSet(rules, exceptions);

    const data: StandardizedFormData = {
      rrule: ruleset.toString().split('\n').join(' '),
      ...rest,
    };

    try {
      const {
        schedule,
      }: {
        schedule: Schedule;
      } = await processSchedules(data, original);
      const pageUrl = getScheduleUrl('details', schedule) as schedulePageUrl;
      return pageNavigate(pageUrl.pageId, { params: pageUrl.params });
    } catch (error) {
      const { fieldErrors } = awxErrorAdapter(error);
      const missingResource = fieldErrors.find((err) => err?.name === 'resources_needed_to_start');
      if (missingResource) {
        const errors = {
          __all__: [missingResource.message],
        };
        throw new RequestError('', '', 400, '', errors);
      }
    }
  };

  const onCancel = () => void navigate(-1);

  const steps: PageWizardStep[] = useMemo(() => {
    return [
      {
        id: 'details',
        label: t('Details'),
        inputs: <ScheduleSelectStep resourceEndPoint={resourceEndPoint} />,
      },
      {
        id: 'promptStep',
        label: t('Prompts'),
        inputs: <PromptsStep />,
        hidden: (wizardData: Partial<ScheduleFormWizard>) => {
          const { launch_config, resource, schedule_type } = wizardData;
          if (
            (schedule_type === 'workflow_job' || schedule_type === 'job') &&
            resource &&
            launch_config
          ) {
            return shouldHideOtherStep(launch_config);
          }
          return true;
        },
      },
      {
        id: 'survey',
        label: t('Survey'),
        inputs: <SurveyStep />,
        hidden: (wizardData: Partial<WizardFormValues>) => {
          if (Object.keys(wizardData).length === 0) {
            return true;
          }
          if (wizardData.launch_config?.survey_enabled) {
            return false;
          }
          return true;
        },
      },
      {
        id: 'rules',
        label: t('Rules'),
        inputs: <RulesStep />,
        validate: (formData: Partial<RuleFields>) => {
          if (!formData?.rules?.length) {
            const errors = {
              __all__: [t('Schedules must have at least one rule.')],
            };

            throw new RequestError('', '', 400, '', errors);
          }
        },
      },
      {
        id: 'exceptions',
        label: t('Exceptions'),
        inputs: <ExceptionsStep />,
      },
      {
        id: 'review',
        label: t('Review'),
        inputs: <ScheduleReviewStep />,
        validate: async (formData: object, wizardData: Partial<ScheduleFormWizard>) => {
          if (!wizardData?.rules?.length) {
            const errors = {
              __all__: [t('Schedules must have at least one rule.')],
            };

            throw new RequestError('', '', 400, '', errors);
          }

          const ruleset = getRuleSet(wizardData.rules, wizardData.exceptions ?? []);

          const { utc, local } = await postRequest<{ utc: string[]; local: string[] }>(
            awxAPI`/schedules/preview/`,
            {
              rrule: ruleset.toString().split('\n').join(' '),
            }
          );
          if (!local.length && !utc.length) {
            const errors = {
              __all__: [
                t(
                  'This schedule will never run.  If you have defined exceptions it is likely that the exceptions cancel out all the rules defined in the rules step.'
                ),
              ],
            };

            throw new RequestError('', '', 400, '', errors);
          }
        },
      },
    ];
  }, [getRuleSet, t, resourceEndPoint]);

  const loaded = useRef(false);
  const isLoading =
    !schedule ||
    credentials.isLoading ||
    labels.isLoading ||
    instanceGroups.isLoading ||
    template.isLoading ||
    launch.isLoading ||
    survey.isLoading;
  // Once everything is loaded the wizard stays, a reload of the data must not start it over.
  if (!isLoading) loaded.current = true;
  if (!loaded.current || !schedule) return;
  const ruleSet = rrulestr(schedule.rrule, { forceset: true }) as RRuleSet;
  const rules = ruleSet.rrules().map((rule, i) => ({ rule, id: i + 1 }));
  const exceptions = ruleSet.exrules().map((rule, i) => ({ rule, id: i + 1 }));

  // The start is the DTSTART of the rule. The field dtstart of the schedule is the first run.
  const ruleStart = rules[0]?.rule.origOptions.dtstart;
  const start = ruleStart
    ? DateTime.fromJSDate(ruleStart, { zone: 'utc' })
    : DateTime.fromISO(schedule.dtstart, { zone: schedule.timezone || 'utc' });
  const startDate = start.toFormat('yyyy-LL-dd');
  const time = start.toFormat('h:mm a');

  const original: ScheduleOriginal = {
    schedule,
    credentials: credentials.data?.results ?? [],
    labels: labels.data?.results ?? [],
    instanceGroups: instanceGroups.data?.results ?? [],
    launchConfig: launch.data,
    survey: survey.data,
    rrule: getRuleSet(rules, exceptions).toString().split('\n').join(' '),
  };
  const isSystemJob =
    schedule.summary_fields.unified_job_template.unified_job_type === 'system_job';
  const unifiedJobTemplate = schedule.summary_fields.unified_job_template;

  const currentValues = {
    details: {
      name: schedule?.name,
      description: schedule?.description,
      schedule_type: unifiedJobTemplate.unified_job_type,
      // The prompts and the review need the template itself, the summary of the schedule is too short.
      resource: template.data ?? unifiedJobTemplate,
      startDateTime: { date: startDate, time: time },
      timezone: schedule?.timezone,
      schedule_days_to_keep: isSystemJob || !templateType ? schedule.extra_data.days : undefined,
    },
    promptStep: {
      prompt: getInitialPrompt(original),
    },
    survey: { survey: getSavedSurveyAnswers(original) },
    rules: { ...RULES_DEFAULT_VALUES, rules },
    exceptions: { ...RULES_DEFAULT_VALUES, exceptions },
  };

  return (
    <PageLayout>
      <PageHeader
        title={
          schedule?.name
            ? t('Edit {{scheduleName}}', { scheduleName: schedule?.name })
            : t('Schedule')
        }
        breadcrumbs={[
          { label: t('Schedules'), to: getPageUrl(AwxRoute.Schedules) },
          {
            label: schedule?.name
              ? t('Edit {{scheduleName}}', { scheduleName: schedule?.name })
              : t('Schedule'),
          },
        ]}
      />
      <PageWizard<ScheduleFormWizard>
        steps={steps}
        singleColumn={false}
        onCancel={onCancel}
        defaultValue={currentValues}
        onSubmit={(formValues) => handleSubmit(formValues, original)}
        errorAdapter={awxErrorAdapter}
      />
    </PageLayout>
  );
}

function getTemplateType(schedule: Schedule | undefined) {
  const type = schedule?.summary_fields?.unified_job_template?.unified_job_type;
  if (type === 'job') return 'job_template';
  if (type === 'workflow_job') return 'workflow_job_template';
  return undefined;
}
