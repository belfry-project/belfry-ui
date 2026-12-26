import type { LaunchConfiguration } from '../../../../interfaces/LaunchConfiguration';
import type { Schedule } from '../../../../interfaces/Schedule';
import type { WorkflowNode } from '../../../../interfaces/WorkflowNode';
import {
  getInitialPrompt as getInitialSchedulePrompt,
  getNewPromptFields,
  type ScheduleOriginal,
} from '../../../../views/schedules/hooks/scheduleValues';
import { getClearedFields, getFieldsToSave, getInitialPrompt } from './stepValues';

const launch = {
  ask_limit_on_launch: true,
  ask_scm_branch_on_launch: true,
  ask_tags_on_launch: true,
  ask_skip_tags_on_launch: true,
  ask_job_type_on_launch: true,
  ask_inventory_on_launch: true,
  defaults: {
    limit: 'web',
    scm_branch: '',
    job_tags: 'install',
    skip_tags: '',
    job_type: 'check',
    inventory: { id: 1, name: 'Template inventory' },
  },
} as unknown as LaunchConfiguration;
const nothing = { limit: null, scm_branch: null, job_tags: null, skip_tags: null, job_type: null };
const step = (values: object) => ({ ...nothing, ...values }) as unknown as WorkflowNode;

function fieldsToSave(saved: WorkflowNode, change: object, templateChanged = false) {
  const initial = getInitialPrompt(saved, launch.defaults, launch);
  const prompt = { ...initial, ...change };
  return getFieldsToSave({ saved, initial, prompt, launch, templateChanged });
}

describe('The values of a workflow step', () => {
  it('shows a saved empty limit as empty, because the job runs without the limit', () => {
    const initial = getInitialPrompt(step({ limit: '', job_tags: '' }), launch.defaults, launch);
    expect(initial.limit).to.equal('');
    expect(initial.job_tags).to.deep.equal([]);
    expect(getInitialPrompt(step({}), launch.defaults, launch).limit).to.equal('web');
  });

  it('sends only what the user changed', () => {
    expect(fieldsToSave(step({}), {})).to.deep.equal({});
    expect(fieldsToSave(step({}), { limit: 'db' })).to.deep.equal({ limit: 'db' });
    expect(fieldsToSave(step({}), { limit: '' })).to.deep.equal({ limit: '' });
    expect(fieldsToSave(step({ limit: '' }), {})).to.deep.equal({});
  });

  it('follows another template, and clears the old values', () => {
    const saved = step({ limit: 'db', job_type: 'run' });
    const defaults = getInitialPrompt(undefined, launch.defaults, launch);
    expect(fieldsToSave(saved, defaults, true)).to.deep.equal({ limit: null, job_type: null });
    expect(fieldsToSave(step({}), { ...defaults, limit: '' }, true)).to.deep.equal({ limit: '' });
  });

  it('clears everything for a resource without prompts', () => {
    const saved = step({ limit: '', job_type: 'run', extra_data: { a: 1 } });
    expect(getClearedFields(saved)).to.deep.equal({ limit: null, job_type: null, extra_data: {} });
    expect(getClearedFields(step({ extra_data: {} }))).to.deep.equal({});
  });
});

describe('The values of a schedule', () => {
  it('shows a saved empty limit as empty', () => {
    const original = (limit: string | null) =>
      ({
        schedule: { ...nothing, limit, extra_data: {} } as unknown as Schedule,
        credentials: [],
        labels: [],
        instanceGroups: [],
        launchConfig: launch,
      }) as unknown as ScheduleOriginal;
    expect(getInitialSchedulePrompt(original('')).limit).to.equal('');
    expect(getInitialSchedulePrompt(original(null)).limit).to.equal('web');
  });

  it('sends an empty text for a new schedule only when the template has a value', () => {
    const empty = { limit: '', scm_branch: '', job_tags: [], skip_tags: [] };
    const fields = getNewPromptFields(empty, launch);
    expect(fields).to.include({ limit: '', job_tags: '' });
    expect(fields).to.not.have.any.keys('scm_branch', 'skip_tags');
  });
});
