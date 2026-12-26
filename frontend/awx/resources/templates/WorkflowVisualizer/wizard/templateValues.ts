import { requestGet } from '../../../../../common/crud/Data';
import { awxAPI } from '../../../../common/api/awx-utils';
import type { LaunchConfiguration } from '../../../../interfaces/LaunchConfiguration';
import { RESOURCE_TYPE } from '../constants';
import type { WizardFormValues } from '../types';
import { shouldHideOtherStep } from './helpers';

type Resource = WizardFormValues['resource'];

function getTemplatePath(resource: Resource | undefined) {
  if (!resource) return;
  const type = 'type' in resource && resource.type ? resource.type : undefined;
  const jobType = 'unified_job_type' in resource ? resource.unified_job_type : undefined;
  if (type === 'job_template' || (!type && jobType === RESOURCE_TYPE.job)) return 'job_templates';
  if (type === 'workflow_job_template' || (!type && jobType === RESOURCE_TYPE.workflow_job)) {
    return 'workflow_job_templates';
  }
}

/** Tells for which template the launch settings in the form are. Empty for a resource without them. */
export function getTemplateKey(resource: Resource | undefined) {
  const path = getTemplatePath(resource);
  return path && resource ? `${path}/${resource.id.toString()}` : '';
}

export async function getLaunchConfig(resource: Resource | undefined) {
  const key = getTemplateKey(resource);
  if (!key) return {} as LaunchConfiguration;
  return requestGet<LaunchConfiguration>(
    awxAPI`/${key.split('/')[0]}/${key.split('/')[1]}/launch/`
  );
}

/**
 * The launch settings load after the user chooses a template. When the user clicks "Next" before that,
 * the form still holds the values of the template before it: load the right ones first.
 */
export async function loadChosenTemplate(
  formData: Partial<WizardFormValues>,
  initial?: Partial<WizardFormValues>
) {
  const key = getTemplateKey(formData.resource);
  if (!key || formData.launch_template === key) return;
  if (initial?.launch_template === key) {
    formData.launch_config = initial.launch_config;
    formData.prompt = initial.prompt;
  } else {
    const launch = await getLaunchConfig(formData.resource);
    const isAsked = !shouldHideOtherStep(launch) || launch.survey_enabled;
    formData.launch_config = isAsked ? launch : null;
    // the prompt step starts with the defaults of the template
    formData.prompt = undefined;
  }
  formData.launch_template = key;
}
