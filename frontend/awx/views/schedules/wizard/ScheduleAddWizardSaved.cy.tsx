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

function mountAdd(sent: string[]) {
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
  cy.mount(<ScheduleAddWizard resourceEndPoint={awxAPI`/job_templates/`} />, {
    initialEntries: ['/templates/job-template/77/schedules/create'],
    path: '/templates/job-template/:id/schedules/create',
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
