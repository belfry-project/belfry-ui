import { EditNotifier } from './NotifierForm';

/**
 * A notification template that has some custom messages keeps the other messages empty.
 * The text that is shown for a new customization is not put in a saved template.
 */
const notifier = {
  id: 1,
  type: 'notification_template',
  name: 'n1',
  description: '',
  organization: 1,
  notification_type: 'slack',
  notification_configuration: {
    token: '$encrypted$',
    channels: ['#a', '#b'],
    hex_color: '#ff0000',
  },
  summary_fields: {
    organization: { id: 1, name: 'test-org', description: '' },
    user_capabilities: { edit: true, delete: true, copy: true },
  },
  messages: {
    started: { message: 'S {{ job.id }}', body: null },
    success: { message: 'ok', body: 'body {{ job_metadata }}' },
    error: { message: null, body: null },
    workflow_approval: {
      running: { message: 'r', body: null },
      approved: { message: null, body: null },
      timed_out: { message: null, body: null },
      denied: { message: null, body: null },
    },
  },
};

describe('EditNotifier messages', () => {
  it('saves empty messages as they were, and does not fill them with the defaults', () => {
    let body: { messages: typeof notifier.messages } | undefined;
    cy.intercept('GET', '/api/v2/organizations/*', {
      count: 1,
      results: [{ id: 1, name: 'test-org', description: '' }],
    });
    cy.intercept('OPTIONS', '/api/v2/notification_templates/', {
      actions: {
        GET: {
          notification_configuration: {
            slack: {
              token: { label: 'Token', type: 'password', default: '' },
              channels: { label: 'Destination channels', type: 'list', default: [] },
              hex_color: { label: 'Notification color', type: 'string', default: '' },
            },
          },
        },
      },
    });
    cy.intercept('GET', '/api/v2/notification_templates/1/', notifier);
    cy.intercept('PATCH', '/api/v2/notification_templates/1/', (req) => {
      body = req.body as typeof body;
      req.reply(notifier);
    });
    cy.mount(<EditNotifier />, { path: '/:id', initialEntries: ['/1'] });
    cy.get('[data-cy="messages-started-message"]').should('have.value', 'S {{ job.id }}');
    cy.get('[data-cy="messages-error-message"]').should('have.value', '');
    cy.wait(500);
    cy.clickButton(/^Save notifier$/);
    cy.wrap(null).should(() => expect(body).to.not.equal(undefined));
    cy.then(() => {
      const messages = (body as NonNullable<typeof body>).messages;
      expect(messages.error.message ?? '').to.equal('');
      expect(messages.workflow_approval.approved.message ?? '').to.equal('');
      expect(messages.workflow_approval.denied.message ?? '').to.equal('');
      expect(messages.workflow_approval.timed_out.message ?? '').to.equal('');
      expect(messages.started.message).to.equal('S {{ job.id }}');
      expect(messages.success.body).to.equal('body {{ job_metadata }}');
    });
  });

  it('lets the user empty a message', () => {
    let body: { messages: typeof notifier.messages } | undefined;
    cy.intercept('GET', '/api/v2/organizations/*', {
      count: 1,
      results: [{ id: 1, name: 'test-org', description: '' }],
    });
    cy.intercept('OPTIONS', '/api/v2/notification_templates/', {
      actions: {
        GET: {
          notification_configuration: {
            slack: {
              token: { label: 'Token', type: 'password', default: '' },
              channels: { label: 'Destination channels', type: 'list', default: [] },
              hex_color: { label: 'Notification color', type: 'string', default: '' },
            },
          },
        },
      },
    });
    cy.intercept('GET', '/api/v2/notification_templates/1/', notifier);
    cy.intercept('PATCH', '/api/v2/notification_templates/1/', (req) => {
      body = req.body as typeof body;
      req.reply(notifier);
    });
    cy.mount(<EditNotifier />, { path: '/:id', initialEntries: ['/1'] });
    cy.get('[data-cy="messages-success-message"]').should('have.value', 'ok').clear();
    cy.wait(500);
    cy.clickButton(/^Save notifier$/);
    cy.wrap(null).should(() => expect(body).to.not.equal(undefined));
    cy.then(() => {
      expect((body as NonNullable<typeof body>).messages.success.message ?? '').to.equal('');
    });
  });
});
