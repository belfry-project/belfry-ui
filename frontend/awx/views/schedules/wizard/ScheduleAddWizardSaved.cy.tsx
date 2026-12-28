import { ReactElement } from 'react';
import { awxAPI } from '../../../common/api/awx-utils';
import { ScheduleAddWizard } from './ScheduleAddWizard';

/**
 * Creating a schedule saves the variables typed in the prompt step and the days to keep.
 */
const template = {
  id: 77,
  name: 'Mock Job Template',
  description: '',
  type: 'job_template',
  unified_job_type: 'job',
  _enabled: true,
  summary_fields: { project: { id: 1, name: 'p' }, user_capabilities: {} },
  organization: 1,
};
const launchConfig = {
  ask_variables_on_launch: true,
  ask_limit_on_launch: true,
  survey_enabled: false,
  can_start_without_user_input: true,
  defaults: {
    inventory: { id: 1, name: 'tplinv' },
    limit: '',
    job_tags: '',
    skip_tags: '',
    extra_vars: '---\ntplvar: 1',
    credentials: [],
    labels: [],
    instance_groups: [],
    job_type: 'run',
    scm_branch: '',
  },
};

function mountAdd(
  sent: string[],
  wizard: ReactElement = <ScheduleAddWizard resourceEndPoint={awxAPI`/job_templates/`} />,
  intercepts?: () => void
) {
  cy.intercept('GET', '/api/v2/**', { count: 0, results: [] });
  cy.intercept('GET', awxAPI`/schedules/zoneinfo`, { zones: ['UTC'], links: {} });
  cy.intercept('GET', '/api/v2/job_templates/*', { count: 1, results: [template] });
  cy.intercept('GET', '/api/v2/job_templates/77/', template);
  cy.intercept('GET', '/api/v2/job_templates/77/launch/', launchConfig).as('launch');
  cy.intercept({ method: /POST|PATCH/, url: '/api/v2/**' }, (req) => {
    if (req.url.includes('preview')) {
      req.reply({ utc: ['2030-04-11T10:45:00Z'], local: ['2030-04-11T10:45:00'] });
      return;
    }
    sent.push(`${req.method} ${req.url.replace(/.*\/api/, '/api')} ${JSON.stringify(req.body)}`);
    req.reply({ id: 5, type: 'schedule', summary_fields: { unified_job_template: template } });
  });
  intercepts?.();
  cy.mount(wizard, {
    initialEntries: [
      intercepts ? '/schedules/create' : '/templates/job-template/77/schedules/create',
    ],
    path: intercepts ? '/schedules/create' : '/templates/job-template/:id/schedules/create',
  });
}

describe('ScheduleAddWizard saves the variables of the prompt step', () => {
  it('sends the variables typed in the prompt step as extra_data', () => {
    const sent: string[] = [];
    mountAdd(sent);
    cy.get('[data-cy="name"]').type('New schedule');
    cy.wait('@launch');
    cy.wait(1500);
    cy.clickButton(/^Next$/);
    cy.get('.view-lines').click().type('{selectall}typed: 5');
    cy.get('[data-cy="limit"]').type('web01');
    cy.wait(700);
    cy.clickButton(/^Next$/);
    cy.wait(700);
    cy.clickButton(/^Add rule$|^Save rule$/);
    cy.wait(700);
    cy.clickButton(/^Next$/);
    cy.wait(700);
    cy.clickButton(/^Next$/);
    cy.wait(700);
    cy.clickButton(/^Finish$/);
    cy.wait(1500).then(() => {
      const post = sent.find((r) => r.startsWith('POST /api/v2/job_templates/77/schedules/'));
      expect(post, sent.join('\n')).to.not.equal(undefined);
      const body = JSON.parse((post as string).substring((post as string).indexOf('{'))) as {
        extra_data: object;
        limit: string;
      };
      expect(body.extra_data).to.deep.equal({ typed: 5 });
      expect(body.limit).to.equal('web01');
    });
  });
});

describe('ScheduleAddWizard with another template after going back', () => {
  const question = (value: string) => ({
    question_name: 'Shared question',
    question_description: '',
    variable: 'shared',
    type: 'text',
    required: false,
    default: value,
    min: 0,
    max: 100,
    choices: '',
  });
  // not the ids of the other test: the answers of the API are cached
  const first = { ...template, id: 177, name: 'First template' };
  const second = { ...template, id: 178, name: 'Second template' };
  const vault = {
    id: 23,
    name: 'Vault one',
    credential_type: 3,
    summary_fields: { credential_type: { name: 'Vault' } },
  };
  const { credentials: _credentials, labels: _labels, ...noLinkedDefaults } = launchConfig.defaults;
  const ask = {
    ...launchConfig,
    ask_credential_on_launch: true,
    ask_labels_on_launch: true,
    survey_enabled: true,
  };

  const goBackAndChooseSecond = (options: { delay: number; wait: number }) => {
    const sent: string[] = [];
    mountAdd(sent, <ScheduleAddWizard isTopLevelSchedule />, () => {
      cy.intercept('GET', '/api/v2/job_templates/*', { count: 2, results: [first, second] });
      cy.intercept('GET', '/api/v2/job_templates/177/', first);
      cy.intercept('GET', '/api/v2/job_templates/178/', second);
      cy.intercept('GET', '/api/v2/credentials/23/', vault);
      cy.intercept('GET', '/api/v2/job_templates/177/launch/', {
        ...ask,
        defaults: {
          ...noLinkedDefaults,
          credentials: [vault],
          labels: [{ id: 31, name: 'First label' }],
        },
      });
      // the API leaves out the credentials and labels of a template that has none
      cy.intercept('GET', '/api/v2/job_templates/178/launch/', {
        delay: options.delay,
        body: { ...ask, defaults: noLinkedDefaults },
      });
      cy.intercept('GET', '/api/v2/job_templates/177/survey_spec/', {
        body: { name: '', description: '', spec: [question('one')] },
      });
      cy.intercept('GET', '/api/v2/job_templates/178/survey_spec/', {
        body: { name: '', description: '', spec: [question('two')] },
      });
    });
    cy.selectDropdownOptionByResourceName('schedule_type', 'Job template');
    cy.selectDropdownOptionByResourceName('job-template-select', 'First template');
    cy.get('[data-cy="name"]').type('New schedule');
    cy.wait(1000);
    cy.clickButton(/^Next$/);
    cy.contains('Vault one');
    cy.contains('First label');
    cy.clickButton(/^Next$/);
    cy.get('#survey-shared').should('have.value', 'one');
    cy.get('#survey-shared').clear();
    cy.get('#survey-shared').type('typed for the first');
    cy.clickButton(/^Next$/);
    cy.clickButton(/^Back$/);
    cy.clickButton(/^Back$/);
    cy.clickButton(/^Back$/);
    cy.selectDropdownOptionByResourceName('job-template-select', 'Second template');
    cy.wait(options.wait);
    cy.clickButton(/^Next$/);
    cy.get('[data-cy="limit"]').should('be.visible');
    cy.wait(500);
    cy.contains('Vault one').should('not.exist');
    cy.contains('First label').should('not.exist');
    cy.clickButton(/^Next$/);
    cy.get('#survey-shared').should('have.value', 'two');
    cy.clickButton(/^Next$/);
    cy.clickButton(/^Add rule$|^Save rule$/);
    cy.wait(700);
    cy.clickButton(/^Next$/);
    cy.wait(700);
    cy.clickButton(/^Next$/);
    cy.wait(700);
    cy.clickButton(/^Finish$/);
    cy.wait(1500).then(() => {
      expect(sent.some((r) => r.startsWith('POST /api/v2/job_templates/178/schedules/'))).to.equal(
        true
      );
      expect(sent.filter((r) => /\/(credentials|labels)\//.test(r))).to.deep.equal([]);
      expect(sent.join('\n')).to.not.contain('typed for the first');
    });
  };

  it('keeps no credential, label or survey answer of the first template', () => {
    goBackAndChooseSecond({ delay: 0, wait: 1000 });
  });

  it('keeps none of them when the user clicks Next at once', () => {
    goBackAndChooseSecond({ delay: 1500, wait: 0 });
  });
});

describe('ScheduleAddWizard when the API refuses the schedule', () => {
  it('shows the reason', () => {
    mountAdd([]);
    cy.intercept('POST', '/api/v2/job_templates/77/schedules/', {
      statusCode: 400,
      body: { name: ['Schedule with this name already exists.'] },
    });
    cy.get('[data-cy="name"]').type('New schedule');
    cy.wait(1500);
    for (let i = 0; i < 2; i++) {
      cy.clickButton(/^Next$/);
      cy.wait(700);
    }
    cy.clickButton(/^Add rule$|^Save rule$/);
    cy.wait(700);
    for (let i = 0; i < 2; i++) {
      cy.clickButton(/^Next$/);
      cy.wait(700);
    }
    cy.clickButton(/^Finish$/);
    cy.contains('Schedule with this name already exists.');
  });
});
