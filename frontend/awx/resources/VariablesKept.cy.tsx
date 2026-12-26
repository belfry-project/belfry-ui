import { EditContainerGroup } from '../administration/instance-groups/ContainerGroupForm';
import { EditJobTemplate } from './templates/TemplateForm';
import { GroupEdit } from './groups/GroupEdit';
import jobTemplate from '../../../cypress/fixtures/jobTemplateWithVariables.json';

/**
 * Forms with a variables editor send the variables back exactly as they were when the user did
 * not change the text, and as typed when the user did.
 */
const variables = [
  '# comment to keep',
  'enable_feature: yes',
  'flag: on',
  'mode: 010',
  'version: 1.10',
  'big: 12345678901234567890',
  'day: 2024-01-05',
  'zip: "01234"',
  'empty:',
  'items: {a: 1, b: [1, 2]}',
].join('\n');

type Body = Record<string, unknown>;
function interceptSave(url: string, reply: object) {
  const bodies: Body[] = [];
  cy.intercept({ method: 'PATCH', url }, (req) => {
    bodies.push(req.body as Body);
    req.reply(reply);
  });
  return bodies;
}

describe('variables are kept', () => {
  describe('group', () => {
    const group = {
      id: 3,
      name: 'g',
      description: '',
      inventory: 1,
      variables,
      summary_fields: { user_capabilities: { edit: true } },
    };
    function mountGroup() {
      cy.intercept('GET', '/api/v2/**', { count: 0, results: [] });
      cy.intercept('GET', '/api/v2/groups/3/', group);
      const bodies = interceptSave('/api/v2/groups/3/', group);
      cy.mount(<GroupEdit />, { path: '/:group_id', initialEntries: ['/3'] });
      cy.contains('mode: 010').should('be.visible');
      return bodies;
    }

    it('sends the variables back exactly as they were', () => {
      const bodies = mountGroup();
      cy.wait(500);
      cy.contains('button', 'Save group').click();
      cy.wrap(bodies).should('have.length', 1);
      cy.then(() => expect(bodies[0].variables).to.equal(variables));
    });

    it('sends the variables as the user typed them', () => {
      const bodies = mountGroup();
      cy.get('.view-lines').click().type('{selectall}b: yes # as typed');
      cy.wait(500);
      cy.contains('button', 'Save group').click();
      cy.wrap(bodies).should('have.length', 1);
      cy.then(() => expect(bodies[0].variables).to.equal('b: yes # as typed'));
    });
  });

  describe('job template', () => {
    it('sends the extra variables back exactly as they were', () => {
      const template = { ...jobTemplate, extra_vars: variables };
      cy.intercept('GET', '/api/v2/**', { count: 0, results: [] });
      cy.intercept('GET', '/api/v2/job_templates/2/', template);
      cy.intercept('GET', '/api/v2/projects/1/playbooks/', ['site.yml']);
      cy.intercept('GET', '/api/v2/job_templates/2/webhook_key/', { webhook_key: 'k' });
      cy.intercept('GET', '/api/v2/credentials/1/', {
        id: 1,
        name: 'c',
        credential_type: 1,
        kind: 'ssh',
        inputs: {},
        summary_fields: { credential_type: { id: 1, name: 'Machine', kind: 'ssh' } },
      });
      cy.intercept('GET', '/api/v2/credential_types/1/', {
        id: 1,
        name: 'Machine',
        kind: 'ssh',
        inputs: { fields: [] },
      });
      const bodies = interceptSave('/api/v2/job_templates/2/', template);
      cy.mount(<EditJobTemplate />, { path: '/:id', initialEntries: ['/2'] });
      cy.contains('mode: 010').should('be.visible');
      cy.wait(3000);
      cy.contains('button', 'Save job template').click();
      cy.wrap(bodies).should('have.length', 1);
      cy.then(() => expect(bodies[0].extra_vars).to.equal(variables));
    });
  });

  describe('container group', () => {
    it('sends the pod specification back exactly as it was', () => {
      const podSpec = [
        '# comment to keep',
        'apiVersion: v1',
        'kind: Pod',
        'metadata:',
        '  namespace: x',
        'spec:',
        '  containers:',
        '    - name: worker',
        '      args: [ansible-runner, worker]',
      ].join('\n');
      const group = {
        id: 2,
        type: 'instance_group',
        name: 'cg',
        is_container_group: true,
        credential: null,
        max_concurrent_jobs: 2,
        max_forks: 4,
        pod_spec_override: podSpec,
        summary_fields: { user_capabilities: { edit: true, delete: true } },
      };
      cy.intercept('GET', '/api/v2/**', { count: 0, results: [] });
      cy.intercept('OPTIONS', '/api/v2/instance_groups/', {
        actions: { POST: { pod_spec_override: { default: { apiVersion: 'v1' } } } },
      });
      cy.intercept('GET', '/api/v2/instance_groups/2/', group);
      const bodies = interceptSave('/api/v2/instance_groups/2/', group);
      cy.mount(<EditContainerGroup />, { path: '/:id', initialEntries: ['/2'] });
      cy.contains('comment to keep').should('be.visible');
      cy.wait(500);
      cy.contains('button', 'Save container group').click();
      cy.wrap(bodies).should('have.length', 1);
      cy.then(() => expect(bodies[0].pod_spec_override).to.equal(podSpec));
    });
  });
});
