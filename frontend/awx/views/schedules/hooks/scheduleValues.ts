import isDeepEqual from 'fast-deep-equal';
import jsyaml from 'js-yaml';
import { parseVariableField } from '../../../../../framework/utils/codeEditorUtils';
import { InstanceGroup } from '../../../interfaces/InstanceGroup';
import { LaunchConfiguration } from '../../../interfaces/LaunchConfiguration';
import { Schedule } from '../../../interfaces/Schedule';
import { Survey } from '../../../interfaces/Survey';
import {
  parseStringToTagArray,
  stringifyTags,
} from '../../../resources/templates/JobTemplateFormHelpers';
import { PromptFormValues } from '../../../resources/templates/WorkflowVisualizer/types';

type Item = { id: number; name: string };
type CredentialItem = Item & { credential_type: number };

/** Everything that is saved in a schedule and is needed to edit it. */
export interface ScheduleOriginal {
  schedule: Schedule;
  credentials: CredentialItem[];
  labels: Item[];
  instanceGroups: InstanceGroup[];
  launchConfig: LaunchConfiguration | null | undefined;
  survey: Survey | null | undefined;
  /** The rrule of the saved schedule, written the way the wizard writes it. */
  rrule: string;
}

export function isSet(value: unknown) {
  return value !== null && value !== undefined && value !== '';
}

/** The names of the survey questions, when the survey is turned on. */
function getSurveyVariables(original: ScheduleOriginal) {
  if (!original.launchConfig?.survey_enabled) return [];
  return (original.survey?.spec ?? []).map((question) => question.variable);
}

/** The survey answers that are saved in the schedule. */
export function getSavedSurveyAnswers(original: ScheduleOriginal) {
  const answers: { [key: string]: unknown } = {};
  getSurveyVariables(original).forEach((variable) => {
    if (variable in original.schedule.extra_data) {
      answers[variable] = original.schedule.extra_data[variable];
    }
  });
  return answers as { [key: string]: string };
}

/** The saved variables that are not survey answers. */
function getSavedVariables(original: ScheduleOriginal) {
  const surveyVariables = getSurveyVariables(original);
  const variables: { [key: string]: unknown } = {};
  Object.entries(original.schedule.extra_data ?? {}).forEach(([key, value]) => {
    if (!surveyVariables.includes(key) && key !== 'days') variables[key] = value;
  });
  return variables;
}

/**
 * A template credential is replaced by a credential of the schedule with the same type.
 */
function mergeCredentials(
  templateCredentials: CredentialItem[],
  scheduleCredentials: CredentialItem[]
) {
  const byType: Record<number, CredentialItem> = {};
  templateCredentials.forEach((credential) => (byType[credential.credential_type] = credential));
  scheduleCredentials.forEach((credential) => (byType[credential.credential_type] = credential));
  return Object.values(byType);
}

/**
 * The values the prompt step starts with when a schedule is edited: the values of the schedule,
 * and the values of the template for what the schedule does not hold.
 */
export function getInitialPrompt(original: ScheduleOriginal): Partial<PromptFormValues> {
  const { schedule, launchConfig } = original;
  if (!launchConfig?.defaults) return {};
  const defaults = launchConfig.defaults;
  const templateLabels = (defaults.labels ?? []).map((label) => ({ ...label, isReadOnly: true }));
  const savedVariables = getSavedVariables(original);
  const savedVariablesText = Object.keys(savedVariables).length
    ? jsyaml.dump(savedVariables)
    : undefined;
  return {
    inventory:
      schedule.summary_fields?.inventory ?? (defaults.inventory?.id ? defaults.inventory : null),
    credentials: mergeCredentials(defaults.credentials ?? [], original.credentials),
    execution_environment: isSet(schedule.execution_environment)
      ? schedule.execution_environment
      : defaults.execution_environment?.id,
    extra_vars: savedVariablesText ?? defaults.extra_vars,
    instance_groups: original.instanceGroups.length
      ? original.instanceGroups
      : defaults.instance_groups ?? [],
    job_type: schedule.job_type ?? defaults.job_type,
    labels: [
      ...templateLabels,
      ...original.labels.filter((label) => !templateLabels.some((item) => item.id === label.id)),
    ],
    // a saved empty text is a value: the job then runs without the limit of the template
    limit: (schedule.limit as string | null) ?? defaults.limit,
    scm_branch: (schedule.scm_branch as string | null) ?? defaults.scm_branch,
    diff_mode: isSet(schedule.diff_mode) ? (schedule.diff_mode as boolean) : defaults.diff_mode,
    verbosity: (isSet(schedule.verbosity)
      ? Number(schedule.verbosity)
      : defaults.verbosity) as PromptFormValues['verbosity'],
    forks: isSet(schedule.forks) ? (schedule.forks as number) : defaults.forks,
    timeout: isSet(schedule.timeout) ? (schedule.timeout as number) : defaults.timeout,
    job_slice_count: isSet(schedule.job_slice_count)
      ? (schedule.job_slice_count as number)
      : defaults.job_slice_count,
    job_tags: parseStringToTagArray((schedule.job_tags as string | null) ?? defaults.job_tags),
    skip_tags: parseStringToTagArray((schedule.skip_tags as string | null) ?? defaults.skip_tags),
  };
}

export type ScalarPrompt = Record<string, string | number | boolean | null | undefined>;

/** The prompt fields that are saved in the schedule itself, only the ones the template asks for. */
export function getScalarPrompt(
  prompt: Partial<PromptFormValues> | undefined,
  launchConfig: LaunchConfiguration | null | undefined
) {
  const values: ScalarPrompt = {};
  if (!prompt || !launchConfig) return values;
  if (launchConfig.ask_inventory_on_launch) values.inventory = prompt.inventory?.id ?? null;
  if (launchConfig.ask_execution_environment_on_launch)
    values.execution_environment = prompt.execution_environment ?? null;
  if (launchConfig.ask_job_type_on_launch) values.job_type = prompt.job_type;
  if (launchConfig.ask_limit_on_launch) values.limit = prompt.limit ?? '';
  if (launchConfig.ask_scm_branch_on_launch) values.scm_branch = prompt.scm_branch ?? '';
  if (launchConfig.ask_diff_mode_on_launch) values.diff_mode = prompt.diff_mode;
  if (launchConfig.ask_verbosity_on_launch) values.verbosity = prompt.verbosity;
  if (launchConfig.ask_forks_on_launch) values.forks = prompt.forks;
  if (launchConfig.ask_timeout_on_launch) values.timeout = prompt.timeout;
  if (launchConfig.ask_job_slice_count_on_launch) values.job_slice_count = prompt.job_slice_count;
  if (launchConfig.ask_tags_on_launch) values.job_tags = stringifyTags(prompt.job_tags ?? []);
  if (launchConfig.ask_skip_tags_on_launch)
    values.skip_tags = stringifyTags(prompt.skip_tags ?? []);
  return values;
}

/** The fields to create a schedule with. */
export function getNewPromptFields(
  prompt: Partial<PromptFormValues> | undefined,
  launchConfig: LaunchConfiguration | null | undefined
) {
  const values = getScalarPrompt(prompt, launchConfig);
  // An empty text is only sent when it takes the place of a value of the template. Without it the
  // schedule follows the template.
  (['limit', 'scm_branch', 'job_tags', 'skip_tags'] as const).forEach((key) => {
    if (!values[key] && !launchConfig?.defaults?.[key]) delete values[key];
  });
  return values;
}

/** The prompt fields the user changed in a saved schedule. */
export function getChangedPromptFields(
  original: ScheduleOriginal,
  prompt: Partial<PromptFormValues> | undefined,
  launchConfig: LaunchConfiguration | null | undefined
) {
  return getChangedFromInitial(getInitialPrompt(original), prompt, launchConfig);
}

/** The prompt fields that differ from the values the form started with. */
export function getChangedFromInitial(
  initial: Partial<PromptFormValues>,
  prompt: Partial<PromptFormValues> | undefined,
  launchConfig: LaunchConfiguration | null | undefined
) {
  const before = getScalarPrompt(initial, launchConfig);
  const after = getScalarPrompt(prompt, launchConfig);
  const changed: ScalarPrompt = {};
  Object.keys(after).forEach((key) => {
    if (before[key] !== after[key]) changed[key] = after[key];
  });
  return changed;
}

/** The variables of the prompt step, the survey answers and the days to keep, as saved in a schedule. */
function mergeExtraData(
  variables: object,
  survey: object | undefined,
  days: number | string | undefined
) {
  const extraData: { [key: string]: unknown } = { ...variables, ...survey };
  if (days) extraData.days = days;
  return extraData;
}

export function getNewExtraData(
  prompt: Partial<PromptFormValues> | undefined,
  launchConfig: LaunchConfiguration | null | undefined,
  survey: object | undefined,
  days: number | undefined
) {
  const variables =
    launchConfig?.ask_variables_on_launch && prompt?.extra_vars
      ? parseVariableField(prompt.extra_vars)
      : {};
  return mergeExtraData(variables, launchConfig?.survey_enabled ? survey : undefined, days);
}

/**
 * The survey step shows the default answer for a question the schedule has no answer to. Such an
 * answer is not saved when it is still the default: the schedule keeps following the template.
 */
function getAnswersOfUser(original: ScheduleOriginal, survey: object | undefined) {
  return getSurveyAnswersOfUser(original.survey?.spec, original.schedule.extra_data, survey);
}

/** The survey answers without the ones that are still the default and that were not saved before. */
export function getSurveyAnswersOfUser(
  spec: Survey['spec'] | undefined,
  savedExtraData: object | undefined,
  survey: object | undefined
) {
  const answers: { [key: string]: unknown } = { ...survey };
  (spec ?? []).forEach(({ variable, type, default: value }) => {
    if (variable in (savedExtraData ?? {}) || !(variable in answers)) return;
    const shown = type === 'multiselect' ? String(value ?? '').split('\n') : String(value ?? '');
    const answer = answers[variable] as string | number | string[] | null | undefined;
    const given = Array.isArray(answer) ? answer.map(String) : String(answer ?? '');
    if (isDeepEqual(shown, given)) delete answers[variable];
  });
  return answers;
}

/** The new extra data of a saved schedule, or nothing when it did not change. */
export function getChangedExtraData(
  original: ScheduleOriginal,
  prompt: Partial<PromptFormValues> | undefined,
  launchConfig: LaunchConfiguration | null | undefined,
  survey: object | undefined,
  days: number | undefined
) {
  const initialPrompt = getInitialPrompt(original);
  const variables =
    launchConfig?.ask_variables_on_launch && prompt?.extra_vars !== initialPrompt.extra_vars
      ? parseVariableField(prompt?.extra_vars ?? '')
      : getSavedVariables(original);
  const answers = launchConfig?.survey_enabled
    ? getAnswersOfUser(original, survey)
    : getSavedSurveyAnswers(original);
  const extraData = mergeExtraData(variables, answers, days);
  return isDeepEqual(extraData, original.schedule.extra_data) ? undefined : extraData;
}

/**
 * The credentials, labels or instance groups to add to and to remove from a schedule.
 * What the template already has is not added to the schedule.
 */
export function getAssociationChanges<T extends { id?: number }>(
  chosen: T[] | undefined,
  saved: { id: number }[],
  template: { id: number }[] | undefined
) {
  const items = chosen ?? [];
  const added = items.filter(
    (item) =>
      !item.id ||
      (!saved.some((s) => s.id === item.id) && !(template ?? []).some((tpl) => tpl.id === item.id))
  );
  const removed = saved.filter((s) => !items.some((item) => item.id === s.id));
  return { added, removed };
}
