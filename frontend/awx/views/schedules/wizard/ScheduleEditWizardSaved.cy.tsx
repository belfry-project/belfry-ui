import { awxAPI } from '../../../common/api/awx-utils';
import { ScheduleEditWizard } from './ScheduleEditWizard';

/**
 * Editing a schedule must start with what is saved in the schedule and must only send what the user changed.
 */
// The data fetched by the page is cached between tests, so every test uses its own ids.
const ids = { s: 1, t: 100 };
let counter = 0;
const zones = { zones: ['UTC', 'America/New_York', 'Europe/Amsterdam'], links: {} };

const template = {
  id: 100,
  name: 'Mock Job Template',
  description: '',
  unified_job_type: 'job',
  type: 'job_template',
  _enabled: true,
  summary_fields: { project: { id: 1, name: 'p' }, user_capabilities: {} },
  organization: 1,
};
const getTemplate = () => ({ ...template, id: ids.t });
const ujtSummary = (over: object = {}) => ({
  id: ids.t,
  name: 'Mock Job Template',
  description: '',
  unified_job_type: 'job',
  ...over,
});

function makeSchedule(over: object = {}) {
  return {
    id: ids.s,
    type: 'schedule',
    name: 'Nightly',
    description: 'desc',
    enabled: true,
    rrule: 'DTSTART;TZID=UTC:20300411T104500 RRULE:INTERVAL=1;FREQ=DAILY;COUNT=225',
    dtstart: '2030-04-11T10:45:00Z',
    next_run: '2030-04-11T10:45:00Z',
    timezone: 'UTC',
    unified_job_template: ids.t,
    extra_data: { app_env: 'prod', secret: '$encrypted$', myvar: 'keepme' },
    inventory: 5,
    limit: 'web01',
    job_tags: 'deploy,web',
    skip_tags: 'slow',
    scm_branch: 'release',
    job_type: 'check',
    diff_mode: true,
    verbosity: 2,
    forks: 7,
    timeout: 60,
    job_slice_count: 3,
    execution_environment: 3,
    summary_fields: {
      unified_job_template: ujtSummary(),
      inventory: { id: 5, name: 'inv5' },
      user_capabilities: { edit: true, delete: true },
    },
    related: { unified_job_template: `/api/v2/job_templates/${ids.t}/` },
    ...over,
  };
}

const launchConfig = {
  ask_inventory_on_launch: true,
  ask_limit_on_launch: true,
  ask_tags_on_launch: true,
  ask_skip_tags_on_launch: true,
  ask_variables_on_launch: true,
  ask_credential_on_launch: true,
  ask_labels_on_launch: true,
  ask_diff_mode_on_launch: true,
  ask_verbosity_on_launch: true,
  ask_forks_on_launch: true,
  ask_timeout_on_launch: true,
  ask_job_type_on_launch: true,
  ask_scm_branch_on_launch: true,
  ask_execution_environment_on_launch: true,
  ask_instance_groups_on_launch: true,
  ask_job_slice_count_on_launch: true,
  survey_enabled: true,
  can_start_without_user_input: true,
  defaults: {
    inventory: { id: 1, name: 'tplinv' },
    limit: 'tpl-limit',
    job_tags: '',
    skip_tags: '',
    extra_vars: '---\ntplvar: 1',
    credentials: [{ id: 300, name: 'tplcred', credential_type: 1 }],
    labels: [{ id: 41, name: 'tpllabel' }],
    instance_groups: [{ id: 51, name: 'tplig' }],
    job_type: 'run',
    diff_mode: false,
    verbosity: 0,
    forks: 0,
    timeout: 0,
    job_slice_count: 1,
    scm_branch: '',
    execution_environment: { id: 9, name: 'ee' },
  },
};
const surveySpec = {
  name: 's',
  description: '',
  spec: [
    { question_name: 'App env', variable: 'app_env', type: 'text', required: false, default: '' },
    { question_name: 'Secret', variable: 'secret', type: 'password', required: false, default: '' },
  ],
};

const fullCredential = (id: number, name: string, type: number) => ({
  id,
  name,
  credential_type: type,
  kind: 'cloud',
  inputs: {},
  summary_fields: { credential_type: { id: type, name: `Type ${type}`, kind: 'cloud' } },
});

type Setup = {
  schedule?: object;
  launch?: object | null;
  scheduleCredentials?: object[];
  scheduleLabels?: object[];
  scheduleInstanceGroups?: object[];
  path?: string;
  route?: string;
  endpoint?: string;
};

function setup(opts: Setup = {}) {
  const sent: string[] = [];
  const schedule = opts.schedule ?? makeSchedule();
  const { s, t } = ids;
  cy.intercept('GET', '/api/v2/**', { count: 0, results: [] });
  cy.intercept('GET', awxAPI`/schedules/zoneinfo`, zones);
  cy.intercept('GET', `/api/v2/schedules/${s}/`, schedule);
  cy.intercept('GET', '/api/v2/credentials/11/', fullCredential(11, 'cred', 5));
  cy.intercept('GET', '/api/v2/credentials/300/', fullCredential(300, 'tplcred', 1));
  cy.intercept('GET', '/api/v2/instance_groups/31/', { id: 31, name: 'ig' });
  cy.intercept('GET', '/api/v2/instance_groups/51/', { id: 51, name: 'tplig' });
  cy.intercept('GET', '/api/v2/job_templates/*', { count: 1, results: [getTemplate()] });
  cy.intercept('GET', `/api/v2/job_templates/${t}/`, getTemplate());
  if (opts.launch !== null) {
    cy.intercept('GET', `/api/v2/job_templates/${t}/launch/`, opts.launch ?? launchConfig).as(
      'launch'
    );
  }
  cy.intercept('GET', `/api/v2/job_templates/${t}/survey_spec/`, surveySpec);
  cy.intercept('GET', `/api/v2/schedules/${s}/credentials/*`, {
    count: 1,
    results: opts.scheduleCredentials ?? [{ id: 11, name: 'cred', credential_type: 5 }],
  });
  cy.intercept('GET', `/api/v2/schedules/${s}/labels/*`, {
    count: 1,
    results: opts.scheduleLabels ?? [{ id: 21, name: 'lab' }],
  });
  cy.intercept('GET', `/api/v2/schedules/${s}/instance_groups/*`, {
    count: 1,
    results: opts.scheduleInstanceGroups ?? [{ id: 31, name: 'ig' }],
  });
  cy.intercept({ method: /PATCH|POST|PUT|DELETE/, url: '/api/v2/**' }, (req) => {
    if (req.url.includes('preview')) {
      req.reply({ utc: ['2030-04-11T10:45:00Z'], local: ['2030-04-11T10:45:00'] });
      return;
    }
    sent.push(`${req.method} ${req.url.replace(/.*\/api/, '/api')} ${JSON.stringify(req.body)}`);
    req.reply(makeSchedule());
  });
  cy.mount(<ScheduleEditWizard resourceEndPoint={opts.endpoint ?? awxAPI`/job_templates/`} />, {
    initialEntries: [opts.path ?? `/templates/job-template/${t}/schedules/${s}/edit`],
    path: opts.route ?? '/templates/job-template/:id/schedules/:schedule_id/edit',
  });
  return sent;
}

/** The prompt and survey steps are shown when the launch configuration of the template is loaded. */
function waitForPrompts() {
  cy.get('[data-cy="name"]').should('exist');
  cy.wait('@launch');
  cy.wait(1500);
}
function next() {
  cy.wait(700);
  cy.clickButton(/^Next$/);
}
function finish() {
  cy.wait(700);
  cy.clickButton(/^Finish$/);
}
function patchBodies(sent: string[]) {
  return sent
    .filter((r) => r.startsWith(`PATCH /api/v2/schedules/${ids.s}/`))
    .map((r) => JSON.parse(r.substring(r.indexOf('{'))) as Record<string, unknown>);
}
/** Walks through all steps of a job template schedule with prompts and a survey. */
function walkAll() {
  waitForPrompts();
  next(); // details
  next(); // prompts
  next(); // survey
  next(); // rules
  next(); // exceptions
  finish();
}

beforeEach(() => {
  counter++;
  ids.s = counter;
  ids.t = 100 + counter;
});

describe('ScheduleEditWizard keeps what is saved in the schedule', () => {
  it('sends only the new name when only the name changed', () => {
    const sent = setup();
    cy.get('[data-cy="name"]').should('have.value', 'Nightly').clear().type('Renamed');
    walkAll();
    cy.wait(1500).then(() => {
      expect(patchBodies(sent)).to.deep.equal([{ name: 'Renamed' }]);
      expect(sent.filter((r) => !r.startsWith('PATCH'))).to.deep.equal([]);
    });
  });

  it('starts the prompt step with the values of the schedule', () => {
    setup();
    waitForPrompts();
    next();
    cy.get('[data-cy="limit"]').should('have.value', 'web01');
    cy.get('[data-cy="forks"]').should('have.value', '7');
    cy.get('[data-cy="timeout"]').should('have.value', '60');
    cy.get('[data-cy="job_slice_count"]').should('have.value', '3');
    cy.get('[data-cy="prompt-scm-branch"]').should('have.value', 'release');
    cy.contains('deploy');
    cy.contains('slow');
    cy.get('#inventory-form-group input').should('have.value', 'inv5');
    cy.contains('.view-lines', 'myvar: keepme');
    cy.contains('cred');
    cy.contains('lab');
    cy.contains('ig');
    next();
    cy.get('[data-cy="survey-app-env"]').should('have.value', 'prod');
    cy.get('[data-cy="survey-secret"]').should('have.value', '$encrypted$');
  });

  it('saves changed prompts and survey answers and keeps the saved password answer', () => {
    const sent = setup();
    waitForPrompts();
    next();
    cy.get('[data-cy="limit"]').clear().type('db01');
    cy.get('.view-lines').click().type('{selectall}myvar: changed');
    next();
    cy.get('[data-cy="survey-app-env"]').clear().type('stage');
    next();
    next();
    next();
    finish();
    cy.wait(1500).then(() => {
      const bodies = patchBodies(sent);
      expect(bodies).to.have.length(1);
      expect(bodies[0]).to.deep.equal({
        limit: 'db01',
        extra_data: { myvar: 'changed', app_env: 'stage', secret: '$encrypted$' },
      });
    });
  });

  describe('questions the schedule has no answer to', () => {
    const question = { required: false, question_description: '' };
    const spec = [
      ...surveySpec.spec,
      { ...question, question_name: 'Text', variable: 'text_q', type: 'text', default: 'abc' },
      { ...question, question_name: 'Int', variable: 'int_q', type: 'integer', default: 5 },
      {
        ...question,
        question_name: 'Many',
        variable: 'many_q',
        type: 'multiselect',
        choices: ['a', 'b', 'c'],
        default: 'a\nc',
      },
    ];

    function openSurvey() {
      const sent = setup();
      cy.intercept('GET', `/api/v2/job_templates/${ids.t}/survey_spec/`, { ...surveySpec, spec });
      waitForPrompts();
      next();
      next();
      cy.get('[data-cy="survey-text-q"]').should('have.value', 'abc');
      return sent;
    }
    function save() {
      next();
      next();
      next();
      finish();
      cy.wait(1500);
    }

    it('does not save the default answers of the template', () => {
      const sent = openSurvey();
      save();
      cy.then(() => expect(patchBodies(sent)).to.deep.equal([]));
    });

    it('saves only the answer that the user changed', () => {
      const sent = openSurvey();
      cy.get('[data-cy="survey-text-q"]').clear().type('mine');
      save();
      cy.then(() =>
        expect(patchBodies(sent)).to.deep.equal([
          {
            extra_data: {
              app_env: 'prod',
              secret: '$encrypted$',
              myvar: 'keepme',
              text_q: 'mine',
            },
          },
        ])
      );
    });
  });

  it('sends a new password answer when the user types one', () => {
    const sent = setup();
    waitForPrompts();
    next();
    next();
    cy.get('[data-cy="survey-secret"]').clear().type('newpass');
    next();
    next();
    next();
    finish();
    cy.wait(1500).then(() => {
      expect(patchBodies(sent)).to.deep.equal([
        { extra_data: { myvar: 'keepme', app_env: 'prod', secret: 'newpass' } },
      ]);
    });
  });
});

describe('ScheduleEditWizard start time', () => {
  function sentRrule(sent: string[]) {
    const bodies = patchBodies(sent);
    expect(bodies).to.have.length(1);
    return bodies[0].rrule as string;
  }
  const plain = (rrule: string, over: object = {}) =>
    makeSchedule({ rrule, extra_data: {}, launch: null, ...over });

  function setTime(time: string) {
    cy.get('input[value="10:45 AM"]').clear().type(time).blur();
  }
  function walkNoPrompts() {
    next(); // details
    next(); // rules
    next(); // exceptions
    finish();
  }

  it('takes 12:15 AM as a quarter past midnight', () => {
    const sent = setup({ schedule: plain(makeSchedule().rrule), launch: null });
    setTime('12:15 AM');
    walkNoPrompts();
    cy.wait(1500).then(() => {
      expect(sentRrule(sent)).to.contain('T001500');
    });
  });

  it('takes 12:30 PM as half past noon', () => {
    const sent = setup({ schedule: plain(makeSchedule().rrule), launch: null });
    setTime('12:30 PM');
    walkNoPrompts();
    cy.wait(1500).then(() => {
      expect(sentRrule(sent)).to.contain('T123000');
    });
  });

  it('moves the run times with a changed start time', () => {
    const sent = setup({ schedule: plain(makeSchedule().rrule), launch: null });
    setTime('3:00 PM');
    walkNoPrompts();
    cy.wait(1500).then(() => {
      const rrule = sentRrule(sent);
      expect(rrule).to.contain('T150000');
      expect(rrule).not.to.contain('BYHOUR');
      expect(rrule).not.to.contain('BYMINUTE');
    });
  });

  it('keeps hours and minutes the user set in a rule', () => {
    const rrule =
      'DTSTART;TZID=UTC:20300411T104500 RRULE:FREQ=DAILY;INTERVAL=1;BYHOUR=9,17;BYMINUTE=30';
    const sent = setup({ schedule: plain(rrule), launch: null });
    setTime('3:00 PM');
    walkNoPrompts();
    cy.wait(1500).then(() => {
      const result = sentRrule(sent);
      expect(result).to.contain('T150000');
      expect(result).to.contain('BYHOUR=9,17');
      expect(result).to.contain('BYMINUTE=30');
    });
  });

  it('shows the start date of the rule, not the first run', () => {
    // the first run (dtstart) is a day later than the start in the rule
    const schedule = plain(makeSchedule().rrule, {
      rrule: 'DTSTART;TZID=UTC:20300411T104500 RRULE:FREQ=WEEKLY;BYDAY=FR;INTERVAL=1',
      dtstart: '2030-04-12T10:45:00Z',
    });
    setup({ schedule, launch: null });
    cy.get('input[value="2030-04-11"]').should('exist');
    cy.get('input[value="10:45 AM"]').should('exist');
  });

  it('shows the start in the time zone of the rule', () => {
    const schedule = plain(makeSchedule().rrule, {
      rrule: 'DTSTART;TZID=America/New_York:20300411T233000 RRULE:FREQ=DAILY;INTERVAL=1',
      dtstart: '2030-04-12T03:30:00Z',
      timezone: 'America/New_York',
    });
    setup({ schedule, launch: null });
    cy.get('input[value="2030-04-11"]').should('exist');
    cy.get('input[value="11:30 PM"]').should('exist');
  });
});

describe('ScheduleEditWizard other schedule types', () => {
  const rrule = 'DTSTART;TZID=UTC:20300411T104500 RRULE:FREQ=DAILY;INTERVAL=1';
  function walkPlain() {
    next();
    next();
    next();
    finish();
  }

  it('edits a schedule of a project with only the name changed', () => {
    const schedule = makeSchedule({
      rrule,
      extra_data: {},
      inventory: null,
      limit: '',
      job_tags: '',
      skip_tags: '',
      scm_branch: '',
      job_type: null,
      diff_mode: null,
      verbosity: null,
      forks: null,
      timeout: null,
      job_slice_count: null,
      execution_environment: null,
      unified_job_template: 7,
      summary_fields: {
        unified_job_template: ujtSummary({
          id: 7,
          name: 'Project',
          unified_job_type: 'project_update',
        }),
        user_capabilities: { edit: true, delete: true },
      },
      related: { unified_job_template: '/api/v2/projects/7/' },
    });
    cy.intercept('GET', '/api/v2/projects/7/', { id: 7, name: 'Project', type: 'project' });
    const sent = setup({
      schedule,
      launch: null,
      endpoint: awxAPI`/projects/`,
      path: `/projects/7/schedules/${ids.s}/edit`,
      route: '/projects/:id/schedules/:schedule_id/edit',
    });
    cy.get('[data-cy="name"]').clear().type('Renamed');
    walkPlain();
    cy.wait(1500).then(() => {
      expect(patchBodies(sent)).to.deep.equal([{ name: 'Renamed' }]);
      expect(sent.length).to.equal(1);
    });
  });

  it('saves the days of data to keep of a cleanup schedule', () => {
    const schedule = makeSchedule({
      rrule,
      extra_data: { days: 30 },
      inventory: null,
      limit: '',
      job_tags: '',
      skip_tags: '',
      scm_branch: '',
      job_type: null,
      diff_mode: null,
      verbosity: null,
      forks: null,
      timeout: null,
      job_slice_count: null,
      execution_environment: null,
      unified_job_template: 8,
      summary_fields: {
        unified_job_template: ujtSummary({
          id: 8,
          name: 'Cleanup Job Details',
          unified_job_type: 'system_job',
        }),
        user_capabilities: { edit: true, delete: true },
      },
      related: { unified_job_template: '/api/v2/system_job_templates/8/' },
    });
    cy.intercept('GET', '/api/v2/system_job_templates/8/', {
      id: 8,
      name: 'Cleanup Job Details',
      type: 'system_job_template',
    });
    const sent = setup({
      schedule,
      launch: null,
      endpoint: awxAPI`/system_job_templates/`,
      path: `/administration/management-jobs/8/schedules/${ids.s}/edit`,
      route: '/administration/management-jobs/:id/schedules/:schedule_id/edit',
    });
    cy.get('[data-cy="schedule-days-to-keep"]').should('have.value', '30').clear().type('45');
    walkPlain();
    cy.wait(1500).then(() => {
      expect(patchBodies(sent)).to.deep.equal([{ extra_data: { days: 45 } }]);
    });
  });
});
