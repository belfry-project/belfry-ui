import isDeepEqual from 'fast-deep-equal';
import jsyaml from 'js-yaml';
import { parseVariableField } from '../../../../../../framework/utils/codeEditorUtils';
import type { LaunchConfiguration } from '../../../../interfaces/LaunchConfiguration';
import type { Survey } from '../../../../interfaces/Survey';
import type { WorkflowNode } from '../../../../interfaces/WorkflowNode';
import {
  getChangedFromInitial,
  getSurveyAnswersOfUser,
  isSet,
  type ScalarPrompt,
} from '../../../../views/schedules/hooks/scheduleValues';
import { parseStringToTagArray } from '../../JobTemplateFormHelpers';
import type { PromptFormValues } from '../types';

/**
 * A step only holds what the user set. Everything else follows its template. These helpers give the
 * values the form starts with, and the fields that really changed when the step is saved.
 */

type Defaults = LaunchConfiguration['defaults'] | undefined;

const askedBy = {
  inventory: 'ask_inventory_on_launch',
  execution_environment: 'ask_execution_environment_on_launch',
  job_type: 'ask_job_type_on_launch',
  limit: 'ask_limit_on_launch',
  scm_branch: 'ask_scm_branch_on_launch',
  diff_mode: 'ask_diff_mode_on_launch',
  verbosity: 'ask_verbosity_on_launch',
  forks: 'ask_forks_on_launch',
  timeout: 'ask_timeout_on_launch',
  job_slice_count: 'ask_job_slice_count_on_launch',
  job_tags: 'ask_tags_on_launch',
  skip_tags: 'ask_skip_tags_on_launch',
} as const;
type ScalarField = keyof typeof askedBy;
const scalarFields = Object.keys(askedBy) as ScalarField[];

/** The survey questions that have an answer in the variables of a step. */
function getSurveyVariables(launch: LaunchConfiguration | null | undefined, survey?: Survey) {
  if (!launch?.survey_enabled) return [];
  return (survey?.spec ?? []).map((question) => question.variable);
}

/** The saved variables that are not survey answers and not the days of a management job. */
export function getSavedVariables(
  saved: WorkflowNode | undefined,
  launch: LaunchConfiguration | null | undefined,
  survey?: Survey
) {
  const surveyVariables = getSurveyVariables(launch, survey);
  const variables: { [key: string]: unknown } = {};
  Object.entries(saved?.extra_data ?? {}).forEach(([key, value]) => {
    if (!surveyVariables.includes(key) && key !== 'days') variables[key] = value;
  });
  return variables;
}

/** The saved survey answers of a step. */
export function getSavedAnswers(
  saved: WorkflowNode | undefined,
  launch: LaunchConfiguration | null | undefined,
  survey?: Survey
) {
  const answers: { [key: string]: string | number | undefined } = {};
  getSurveyVariables(launch, survey).forEach((variable) => {
    if (variable in (saved?.extra_data ?? {})) answers[variable] = saved?.extra_data[variable];
  });
  return answers;
}

export type InitialPrompt = Pick<
  PromptFormValues,
  | 'inventory'
  | 'execution_environment'
  | 'job_type'
  | 'limit'
  | 'scm_branch'
  | 'diff_mode'
  | 'verbosity'
  | 'forks'
  | 'timeout'
  | 'job_slice_count'
  | 'job_tags'
  | 'skip_tags'
  | 'extra_vars'
>;

/**
 * The values the form of a saved step starts with: the values of the step, and the values of the
 * template for everything the step does not hold.
 */
export function getInitialPrompt(
  saved: WorkflowNode | undefined,
  defaults: Defaults,
  launch: LaunchConfiguration | null | undefined,
  survey?: Survey
): InitialPrompt {
  const savedVariables = getSavedVariables(saved, launch, survey);
  return {
    inventory:
      saved?.summary_fields?.inventory ?? (defaults?.inventory?.id ? defaults.inventory : null),
    execution_environment: isSet(saved?.execution_environment)
      ? saved?.execution_environment
      : defaults?.execution_environment?.id ?? null,
    job_type: (isSet(saved?.job_type) ? saved?.job_type : defaults?.job_type) ?? 'run',
    // a saved empty text is a value: the job then runs without the limit of the template
    limit: saved?.limit ?? defaults?.limit ?? '',
    scm_branch: saved?.scm_branch ?? defaults?.scm_branch ?? '',
    diff_mode: (isSet(saved?.diff_mode) ? saved?.diff_mode : defaults?.diff_mode) ?? false,
    verbosity: ((isSet(saved?.verbosity) ? saved?.verbosity : defaults?.verbosity) ??
      0) as PromptFormValues['verbosity'],
    forks: (isSet(saved?.forks) ? saved?.forks : defaults?.forks) ?? 0,
    timeout: (isSet(saved?.timeout) ? saved?.timeout : defaults?.timeout) ?? 0,
    job_slice_count:
      (isSet(saved?.job_slice_count) ? saved?.job_slice_count : defaults?.job_slice_count) ?? 0,
    job_tags: parseStringToTagArray(saved?.job_tags ?? defaults?.job_tags ?? ''),
    skip_tags: parseStringToTagArray(saved?.skip_tags ?? defaults?.skip_tags ?? ''),
    extra_vars: Object.keys(savedVariables).length
      ? jsyaml.dump(savedVariables)
      : defaults?.extra_vars ?? '',
  };
}

/** An empty value of a field, as the API wants it: null, or an empty text. */
function emptyValue(field: ScalarField) {
  return field === 'limit' ||
    field === 'scm_branch' ||
    field === 'job_tags' ||
    field === 'skip_tags'
    ? ''
    : null;
}

function normalize(field: ScalarField, value: ScalarPrompt[string]) {
  if (value === undefined || value === null || value === '') return emptyValue(field);
  if (typeof value === 'number' && Number.isNaN(value)) return emptyValue(field);
  return value;
}

/**
 * The prompt fields of a saved step that must be sent.
 * - A field the user changed is sent. An emptied text is sent as an empty text: the job runs without
 *   it, also when the template has one. An emptied id is sent as null: the step follows the template.
 * - A field the template does not ask for is cleared when the step holds a value for it: the API
 *   refuses a value the template does not ask for.
 * - When the user chose another template, the values that differ from its defaults are sent, and the
 *   old values of the step are cleared.
 */
export function getFieldsToSave(args: {
  saved: WorkflowNode | undefined;
  initial: InitialPrompt;
  prompt: Partial<PromptFormValues> | undefined;
  launch: LaunchConfiguration;
  templateChanged: boolean;
}) {
  const { saved, prompt, launch, templateChanged } = args;
  const initial = templateChanged
    ? getInitialPrompt(undefined, launch.defaults, launch)
    : args.initial;
  const fields: ScalarPrompt = {};
  const savedValues = (saved ?? {}) as unknown as Record<string, unknown>;
  const changed = prompt ? getChangedFromInitial(initial, prompt, launch) : {};
  scalarFields.forEach((field) => {
    const hasSavedValue = savedValues[field] !== null && savedValues[field] !== undefined;
    if (launch[askedBy[field]] && field in changed) {
      fields[field] = normalize(field, changed[field]);
    } else if (hasSavedValue && (templateChanged || !launch[askedBy[field]])) {
      fields[field] = null;
    }
  });
  return fields;
}

/** Clears what a step holds, for a new template or resource that has no prompts at all. */
export function getClearedFields(saved: WorkflowNode | undefined) {
  const fields: ScalarPrompt = {};
  const savedValues = (saved ?? {}) as unknown as Record<string, unknown>;
  scalarFields.forEach((field) => {
    if (savedValues[field] !== null && savedValues[field] !== undefined) fields[field] = null;
  });
  return isEmpty(saved?.extra_data ?? {}) ? fields : { ...fields, extra_data: {} };
}

/** The variables of a text of the editor. An empty text holds none. */
function parseVariables(text: string | undefined): { [key: string]: unknown } {
  if (!text?.trim()) return {};
  return parseVariableField(text.trim()) as { [key: string]: unknown };
}

/**
 * The variables of a saved step, or nothing when they did not change. The survey answers that are
 * still the default are not saved, so the step keeps following its template. `surveySpec` is the
 * survey of the template the step has now.
 */
export function getExtraDataToSave(args: {
  saved: WorkflowNode | undefined;
  initial: InitialPrompt;
  prompt: Partial<PromptFormValues> | undefined;
  survey: object | undefined;
  surveySpec: Survey | undefined;
  launch: LaunchConfiguration;
  templateChanged: boolean;
}) {
  const { saved, initial, prompt, survey, surveySpec, launch, templateChanged } = args;
  let variables: { [key: string]: unknown } = {};
  if (launch.ask_variables_on_launch) {
    const typed = parseVariables(prompt?.extra_vars);
    const started = parseVariables(initial.extra_vars);
    variables =
      templateChanged || !isDeepEqual(typed, started)
        ? typed
        : getSavedVariables(saved, launch, surveySpec);
  } else if (!templateChanged) {
    variables = getSavedVariables(saved, launch, surveySpec);
  }
  const answers: { [key: string]: unknown } = launch.survey_enabled
    ? getSurveyAnswersOfUser(
        surveySpec?.spec,
        // an answer that was saved for another template says nothing about this one
        templateChanged ? undefined : saved?.extra_data,
        survey
      )
    : {};
  const extraData = { ...variables, ...answers };
  const savedExtraData = saved?.extra_data ?? {};
  if (templateChanged) {
    return isEmpty(extraData) && isEmpty(savedExtraData) ? undefined : extraData;
  }
  return isDeepEqual(extraData, savedExtraData) ? undefined : extraData;
}

function isEmpty(extraData: object) {
  return Object.keys(extraData).length === 0;
}
