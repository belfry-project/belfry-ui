import { Visualization, VisualizationProvider } from '@patternfly/react-topology';
import { awxAPI } from '../../../../common/api/awx-utils';
import { useSaveVisualizer } from '../hooks/useSaveVisualizer';
import { NodeEditWizard } from './NodeEditWizard';

/**
 * Editing a step and saving the workflow: a step follows its template for every value that the
 * user did not set. These tests look at the real requests of the save.
 */
const templates = [
  { id: 101, name: 'First template', type: 'job_template', summary_fields: {} },
  { id: 102, name: 'Second template', type: 'job_template', summary_fields: {} },
];
const ujt = (id: number) => ({
  id,
  name: id === 101 ? 'First template' : 'Second template',
  description: '',
  unified_job_type: 'job',
});

const askAll = {
  ask_inventory_on_launch: true,
  ask_job_type_on_launch: true,
  ask_diff_mode_on_launch: true,
  ask_verbosity_on_launch: true,
  ask_forks_on_launch: true,
  ask_timeout_on_launch: true,
  ask_limit_on_launch: true,
  ask_scm_branch_on_launch: true,
  ask_execution_environment_on_launch: true,
  ask_job_slice_count_on_launch: true,
  ask_tags_on_launch: true,
  ask_skip_tags_on_launch: true,
  ask_variables_on_launch: true,
};
const askNone = Object.fromEntries(Object.keys(askAll).map((key) => [key, false]));
const templateDefaults = {
  inventory: { id: 1, name: 'Template inventory' },
  job_type: 'check',
  diff_mode: true,
  verbosity: 3,
  forks: 4,
  timeout: 60,
  limit: 'web',
  scm_branch: 'main',
  execution_environment: { id: 9, name: 'Template EE' },
  job_slice_count: 1,
  job_tags: '',
  skip_tags: '',
  extra_vars: '',
  labels: [],
  credentials: [],
  instance_groups: [],
};
// What the API answers for a step that holds nothing of its own.
const emptyStep = {
  id: 55,
  type: 'workflow_job_template_node',
  identifier: 'my_step',
  all_parents_must_converge: false,
  extra_data: {},
  always_nodes: [],
  success_nodes: [],
  failure_nodes: [],
  inventory: null,
  scm_branch: null,
  job_type: null,
  job_tags: null,
  skip_tags: null,
  limit: null,
  diff_mode: null,
  verbosity: null,
  execution_environment: null,
  forks: null,
  job_slice_count: null,
  timeout: null,
  unified_job_template: 101,
};

let save: () => Promise<void>;
function Saver() {
  save = useSaveVisualizer('7');
  return null;
}

type Item = { id: number; name: string; credential_type?: number };

const withType = (credential: Item) => ({
  ...credential,
  kind: credential.credential_type === 3 ? 'vault' : 'cloud',
  inputs: credential.credential_type === 3 ? { vault_id: credential.name } : {},
  summary_fields: { credential_type: { name: `Type ${credential.credential_type}` } },
});

type Setup = {
  step?: object;
  launch?: object;
  defaults?: object;
  survey?: object;
  nodeCredentials?: Item[];
  templateCredentials?: Item[];
  nodeLabels?: object[];
  nodeInstanceGroups?: object[];
  secondLaunch?: { [key: string]: unknown; delay?: number };
  secondSurvey?: object;
  templateLabels?: object[];
  summary?: object;
};

let requests: { method: string; url: string; body: Record<string, unknown> }[];

function mountStep(setup: Setup = {}) {
  const step = { ...emptyStep, ...setup.step };
  const launch = {
    ask_credential_on_launch: false,
    ask_labels_on_launch: false,
    ask_instance_groups_on_launch: false,
    survey_enabled: !!setup.survey,
    ...askAll,
    ...setup.launch,
    defaults: { ...templateDefaults, ...setup.defaults },
  };
  const list = (results: object[] = []) => ({ count: results.length, results });
  requests = [];
  cy.intercept('GET', '/api/v2/**', list());
  cy.intercept({ method: /POST|PATCH/, url: '/api/v2/**' }, (req) => {
    requests.push({
      method: req.method,
      url: req.url.replace(/.*\/api\/v2/, ''),
      body: req.body as Record<string, unknown>,
    });
    req.reply({ id: 55 });
  });
  cy.intercept('GET', awxAPI`/job_templates/?*`, list(templates));
  templates.forEach((item) => {
    cy.intercept('GET', `/api/v2/job_templates/${item.id}/`, item);
  });
  cy.intercept('GET', awxAPI`/job_templates/*/launch/`, launch);
  cy.intercept('GET', awxAPI`/job_templates/*/survey_spec/`, setup.survey ?? {});
  cy.intercept(
    'GET',
    awxAPI`/job_templates/*/credentials/`,
    list(setup.templateCredentials?.map(withType))
  );
  cy.intercept(
    'GET',
    awxAPI`/workflow_job_template_nodes/55/credentials/`,
    list(setup.nodeCredentials?.map(withType))
  );
  cy.intercept('GET', awxAPI`/workflow_job_template_nodes/55/labels/`, list(setup.nodeLabels));
  cy.intercept(
    'GET',
    awxAPI`/workflow_job_template_nodes/55/instance_groups/`,
    list(setup.nodeInstanceGroups)
  );
  [...(setup.nodeCredentials ?? []), ...(setup.templateCredentials ?? [])].forEach((credential) => {
    cy.intercept('GET', `/api/v2/credentials/${credential.id}/`, withType(credential));
  });
  cy.intercept(
    'GET',
    awxAPI`/credential_types/?*`,
    list(
      [1, 2, 3].map((id) => ({
        id,
        name: `Type ${id}`,
        kind: id === 3 ? 'vault' : 'cloud',
        namespace: `t${id}`,
      }))
    )
  );
  cy.intercept('GET', awxAPI`/organizations/**`, list([{ id: 1 }]));
  if (setup.secondLaunch) {
    const { delay, ...second } = setup.secondLaunch;
    cy.intercept('GET', awxAPI`/job_templates/102/launch/`, {
      delay: delay ?? 0,
      body: {
        ...launch,
        ...askNone,
        ask_credential_on_launch: false,
        ask_labels_on_launch: false,
        ask_instance_groups_on_launch: false,
        survey_enabled: false,
        // the API leaves out the credentials and labels of a template that has none
        defaults: { ...launch.defaults, credentials: undefined, labels: undefined },
        ...second,
      },
    });
  }
  if (setup.secondSurvey) {
    cy.intercept('GET', awxAPI`/job_templates/102/survey_spec/`, setup.secondSurvey);
  }

  const viz = new Visualization();
  viz.fromModel(
    {
      graph: { id: 'g', type: 'graph' },
      nodes: [
        {
          id: '55',
          type: 'node',
          label: 'my_step',
          width: 10,
          height: 10,
          data: {
            resource: {
              ...step,
              summary_fields: {
                unified_job_template: ujt(Number(step.unified_job_template)),
                ...(setup.summary ? { inventory: setup.summary } : {}),
              },
            },
          },
        },
      ],
      edges: [],
    },
    false
  );
  viz.setState({ workflowTemplate: { id: 7 } });
  cy.mount(
    <VisualizationProvider controller={viz}>
      <NodeEditWizard node={viz.getGraph().getNodes()[0] as never} />
      <Saver />
    </VisualizationProvider>
  );
  return viz;
}

/** Goes through all steps of the wizard without a change, then saves the workflow. */
function finishAndSave(steps: number = 2) {
  cy.clickButton(/^Next$/);
  cy.get('[data-cy="wizard-nav-item-nodePromptsStep"] button').should('have.class', 'pf-m-current');
  // the fields load their own data and reset the form once
  cy.wait(500);
  for (let i = 1; i < steps; i++) cy.clickButton(/^Next$/);
  cy.clickButton(/^Finish$/);
  return cy.then(() => save());
}

function patchBody() {
  const request = requests.find(
    (r) => r.method === 'PATCH' && r.url === '/workflow_job_template_nodes/55/'
  );
  expect(request, 'PATCH of the step').to.not.equal(undefined);
  return request?.body ?? {};
}

/** The prompt fields the PATCH holds, to see what is written into the step. */
function sentFields(body: Record<string, unknown>) {
  return promptFields.filter((field) => field in body);
}

const promptFields = [
  'inventory',
  'job_type',
  'diff_mode',
  'verbosity',
  'forks',
  'timeout',
  'limit',
  'scm_branch',
  'execution_environment',
  'job_slice_count',
  'job_tags',
  'skip_tags',
  'extra_data',
];

describe('Editing a step that follows its template', () => {
  it('P1: saving without a change does not write the template defaults into the step', () => {
    mountStep();
    cy.get('[data-cy="wizard-nav-item-nodePromptsStep"]');
    finishAndSave().then(() => {
      const body = patchBody();
      expect(sentFields(body)).to.deep.equal([]);
      expect(body).to.include({ unified_job_template: 101, identifier: 'my_step' });
    });
  });

  it('P2: the form shows the defaults of the template, and none are saved', () => {
    mountStep();
    cy.clickButton(/^Next$/);
    cy.get('#limit').should('have.value', 'web');
    cy.get('#forks').should('have.value', '4');
    cy.get('#timeout').should('have.value', '60');
    cy.get('[data-cy="prompt-scm-branch"]').should('have.value', 'main');
    cy.contains('.pf-v5-c-form__group', 'Job type').should('contain.text', 'Check');
    cy.contains('.pf-v5-c-form__group', 'Verbosity').should('contain.text', '3 (Debug)');
    cy.contains('.pf-v5-c-form__group', 'Show changes').find('input').should('be.checked');
    cy.clickButton(/^Next$/);
    cy.clickButton(/^Finish$/);
    cy.then(() => save()).then(() => {
      expect(sentFields(patchBody())).to.deep.equal([]);
    });
  });

  it('P3: a value that the user empties is saved as empty', () => {
    mountStep({
      step: { limit: 'old', scm_branch: 'dev' },
      summary: { id: 5, name: 'Saved inventory' },
    });
    cy.clickButton(/^Next$/);
    cy.get('#limit').clear();
    cy.get('[data-cy="prompt-scm-branch"]').clear();
    cy.clickButton(/^Next$/);
    cy.clickButton(/^Finish$/);
    cy.then(() => save()).then(() => {
      const body = patchBody();
      expect(body.limit).to.equal('');
      expect(body.scm_branch).to.equal('');
    });
  });

  describe('survey', () => {
    const question = (variable: string, def: string, type = 'text') => ({
      question_name: variable,
      question_description: '',
      required: false,
      type,
      variable,
      min: 0,
      max: 1024,
      default: def,
      choices: '',
      new_question: false,
    });
    const survey = {
      name: '',
      description: '',
      spec: [
        question('first', 'one'),
        question('second', 'two'),
        question('secret', '', 'password'),
      ],
    };
    const surveyLaunch = { ask_variables_on_launch: false };

    it('P4: answers that are still the default are not sent', () => {
      mountStep({ survey, launch: surveyLaunch });
      cy.clickButton(/^Next$/);
      cy.clickButton(/^Next$/);
      cy.get('[data-cy="survey-first"]').should('have.value', 'one');
      cy.clickButton(/^Next$/);
      cy.clickButton(/^Finish$/);
      cy.then(() => save()).then(() => {
        expect(patchBody()).not.to.have.property('extra_data');
      });
    });

    it('P4: a changed answer, a saved answer and a saved password stay', () => {
      mountStep({
        survey,
        launch: surveyLaunch,
        step: { extra_data: { first: 'saved', secret: '$encrypted$' } },
      });
      cy.clickButton(/^Next$/);
      cy.clickButton(/^Next$/);
      cy.get('[data-cy="survey-second"]').clear();
      cy.get('[data-cy="survey-second"]').type('changed');
      cy.clickButton(/^Next$/);
      cy.clickButton(/^Finish$/);
      cy.then(() => save()).then(() => {
        expect(patchBody().extra_data).to.deep.equal({
          first: 'saved',
          secret: '$encrypted$',
          second: 'changed',
        });
      });
    });
  });

  describe('another template', () => {
    it('P5: the old values are cleared, so the step follows the new template', () => {
      mountStep({
        step: {
          inventory: 5,
          scm_branch: 'dev',
          job_type: 'run',
          diff_mode: true,
          verbosity: 1,
          forks: 2,
          timeout: 30,
          limit: 'old',
          execution_environment: 8,
          job_slice_count: 2,
          job_tags: 'x',
          skip_tags: 'y',
          extra_data: { a: 1 },
        },
        summary: { id: 5, name: 'Saved inventory' },
        secondLaunch: { ask_limit_on_launch: true },
      });
      cy.selectDropdownOptionByResourceName('job-template-select', 'Second template');
      cy.clickButton(/^Next$/);
      cy.get('#limit').should('have.value', 'web');
      cy.clickButton(/^Next$/);
      cy.clickButton(/^Finish$/);
      cy.then(() => save()).then(() => {
        const body = patchBody();
        expect(body.unified_job_template).to.equal(102);
        // the limit is still the one of the new template, so the step follows that too
        promptFields.forEach((field) =>
          expect(body[field], field).to.deep.equal(field === 'extra_data' ? {} : null)
        );
      });
    });

    it('waits for the values of the new template when the user clicks Next at once', () => {
      mountStep({
        step: { limit: 'old', job_type: 'run' },
        secondLaunch: { ask_limit_on_launch: true, delay: 1500 },
      });
      cy.selectDropdownOptionByResourceName('job-template-select', 'Second template');
      cy.clickButton(/^Next$/);
      cy.get('#limit').should('have.value', 'web');
      cy.clickButton(/^Next$/);
      cy.clickButton(/^Finish$/);
      cy.then(() => save()).then(() => {
        const body = patchBody();
        expect(body).to.include({ unified_job_template: 102, limit: null, job_type: null });
      });
    });

    describe('credentials, labels, instance groups and survey answers of the old template', () => {
      const own = {
        launch: {
          ask_credential_on_launch: true,
          ask_labels_on_launch: true,
          ask_instance_groups_on_launch: true,
        },
        nodeCredentials: [{ id: 23, name: 'Vault one', credential_type: 3 }],
        nodeLabels: [{ id: 32, name: 'Own label', organization: 1 }],
        nodeInstanceGroups: [{ id: 41, name: 'Own group' }],
      };
      const expectRemoved = () => {
        const removed = requests
          .filter((r) => /\/(credentials|labels|instance_groups)\/$/.test(r.url))
          .map((r) => [r.url.split('/')[3], r.body.id, r.body.disassociate])
          .sort();
        expect(removed).to.deep.equal([
          ['credentials', 23, true],
          ['instance_groups', 41, true],
          ['labels', 32, true],
        ]);
      };
      const chooseSecond = () =>
        cy.selectDropdownOptionByResourceName('job-template-select', 'Second template');

      it('are removed when the new template asks for them too', () => {
        mountStep({
          ...own,
          secondLaunch: { ...own.launch },
        });
        chooseSecond();
        finishAndSave().then(expectRemoved);
      });

      it('are removed when the user clicks Next at once', () => {
        mountStep({ ...own, secondLaunch: { ...own.launch, delay: 1500 } });
        chooseSecond();
        finishAndSave().then(expectRemoved);
      });

      it('are removed when the new template asks for something else', () => {
        mountStep({ ...own, secondLaunch: { ask_limit_on_launch: true } });
        chooseSecond();
        finishAndSave().then(expectRemoved);
      });

      it('are removed when the new template asks nothing', () => {
        mountStep({ ...own, secondLaunch: {} });
        chooseSecond();
        cy.wait(500);
        cy.clickButton(/^Next$/);
        cy.clickButton(/^Finish$/);
        cy.then(() => save()).then(expectRemoved);
      });

      const question = (variable: string, value: string) => ({
        question_name: `Question ${variable}`,
        question_description: '',
        variable,
        type: 'text',
        required: false,
        default: value,
        min: 0,
        max: 100,
        choices: '',
      });

      it('an old answer is not used for a question with the same name, and a default is not saved', () => {
        mountStep({
          step: { extra_data: { both: 'old answer' } },
          survey: { name: '', description: '', spec: [question('both', 'one')] },
          secondLaunch: { ask_limit_on_launch: true, survey_enabled: true },
          secondSurvey: {
            name: '',
            description: '',
            spec: [question('both', 'two'), question('other', 'three')],
          },
        });
        chooseSecond();
        cy.wait(500);
        cy.clickButton(/^Next$/);
        cy.wait(500);
        cy.clickButton(/^Next$/);
        cy.get('#survey-both').should('have.value', 'two');
        cy.get('#survey-other').should('have.value', 'three');
        cy.get('#survey-other').clear();
        cy.get('#survey-other').type('mine');
        cy.clickButton(/^Next$/);
        cy.clickButton(/^Finish$/);
        cy.then(() => save()).then(() =>
          expect(patchBody().extra_data).to.deep.equal({ other: 'mine' })
        );
      });
    });
  });

  describe('credentials, labels and instance groups', () => {
    const noChange = () =>
      requests.filter((r) => /\/(credentials|labels|instance_groups)\/$/.test(r.url));
    const asked = {
      ask_credential_on_launch: true,
      ask_labels_on_launch: true,
      ask_instance_groups_on_launch: true,
    };

    it('P6: saving without a change adds or removes nothing', () => {
      mountStep({
        launch: asked,
        nodeCredentials: [{ id: 21, name: 'Own machine', credential_type: 1 }],
        templateCredentials: [{ id: 22, name: 'Template cloud', credential_type: 2 }],
        defaults: {
          credentials: [{ id: 22, name: 'Template cloud', credential_type: 2 }],
          labels: [{ id: 31, name: 'Template label' }],
        },
        nodeLabels: [{ id: 32, name: 'Own label', organization: 1 }],
        nodeInstanceGroups: [{ id: 41, name: 'Own group' }],
      });
      finishAndSave().then(() => expect(noChange()).to.deep.equal([]));
    });

    it('P6: several credentials of one type are kept', () => {
      mountStep({
        launch: asked,
        nodeCredentials: [
          { id: 23, name: 'Vault one', credential_type: 3 },
          { id: 24, name: 'Vault two', credential_type: 3 },
        ],
      });
      finishAndSave().then(() => expect(noChange()).to.deep.equal([]));
    });
  });
});
