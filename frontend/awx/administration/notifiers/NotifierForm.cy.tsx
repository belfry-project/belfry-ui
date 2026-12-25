import { AddNotifier, EditNotifier } from './NotifierForm';
import { getDefaultMessages } from './notifierFormMessagesHelpers';

const snsConfiguration = {
  aws_region: { label: 'AWS Region', type: 'string', default: '' },
  aws_access_key_id: { label: 'Access Key ID', type: 'string', default: '' },
  aws_secret_access_key: { label: 'Secret Access Key', type: 'password', default: '' },
  aws_session_token: { label: 'Session Token', type: 'password', default: '' },
  sns_topic_arn: { label: 'SNS Topic ARN', type: 'string', default: '' },
};

describe('NotifierForm AWS SNS', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/v2/organizations/*', {
      count: 1,
      results: [{ id: 1, name: 'Default', description: '' }],
    });
    cy.intercept('OPTIONS', '/api/v2/notification_templates/', {
      actions: { GET: { notification_configuration: { awssns: snsConfiguration } } },
    });
  });

  it('offers the AWS SNS type and shows its fields', () => {
    cy.mount(<AddNotifier />);
    cy.selectSingleSelectOption('[data-cy="notification_type"]', 'AWS SNS');
    cy.get('[data-cy="notification-configuration-aws-region"]').should('be.visible');
    cy.get('[data-cy="notification-configuration-aws-access-key-id"]').should('be.visible');
    cy.get('[data-cy="notification-configuration-aws-secret-access-key"]').should(
      'have.attr',
      'type',
      'password'
    );
    cy.get('[data-cy="notification-configuration-aws-session-token"]').should(
      'have.attr',
      'type',
      'password'
    );
    cy.get('[data-cy="notification-configuration-sns-topic-arn"]').should('be.visible');
  });

  it('requires the SNS topic ARN', () => {
    cy.mount(<AddNotifier />);
    cy.get('[data-cy="name"]').type('Notify');
    cy.selectSingleSelectOption('[data-cy="organization"]', 'Default');
    cy.selectSingleSelectOption('[data-cy="notification_type"]', 'AWS SNS');
    cy.clickButton(/^Save notifier$/);
    cy.contains('Sns topic arn is required.').should('be.visible');
  });

  it('creates a notifier of type awssns', () => {
    cy.intercept('POST', '/api/v2/notification_templates/', { id: 7 }).as('createNotifier');
    cy.mount(<AddNotifier />);
    cy.get('[data-cy="name"]').type('Notify');
    cy.selectSingleSelectOption('[data-cy="organization"]', 'Default');
    cy.selectSingleSelectOption('[data-cy="notification_type"]', 'AWS SNS');
    cy.get('[data-cy="notification-configuration-aws-region"]').type('eu-west-1');
    cy.get('[data-cy="notification-configuration-sns-topic-arn"]').type(
      'arn:aws:sns:eu-west-1:123456789012:topic'
    );
    cy.clickButton(/^Save notifier$/);
    cy.wait('@createNotifier')
      .its('request.body')
      .then((body: Record<string, unknown>) => {
        expect(body.notification_type).to.equal('awssns');
        expect(body.notification_configuration).to.deep.equal({
          aws_region: 'eu-west-1',
          aws_access_key_id: '',
          aws_secret_access_key: '',
          aws_session_token: '',
          sns_topic_arn: 'arn:aws:sns:eu-west-1:123456789012:topic',
        });
      });
  });

  it('edits a notifier of type awssns and keeps the secrets as they are', () => {
    cy.intercept('GET', '/api/v2/notification_templates/7/', {
      id: 7,
      name: 'Notify',
      description: '',
      organization: 1,
      notification_type: 'awssns',
      notification_configuration: {
        aws_region: 'eu-west-1',
        aws_access_key_id: 'AKIAEXAMPLE',
        aws_secret_access_key: '$encrypted$',
        aws_session_token: '$encrypted$',
        sns_topic_arn: 'arn:aws:sns:eu-west-1:123456789012:topic',
      },
      messages: null,
      summary_fields: {},
    });
    cy.intercept('PATCH', '/api/v2/notification_templates/7/', { id: 7 }).as('patchNotifier');
    cy.mount(<EditNotifier />, {
      path: '/notifiers/:id/edit',
      initialEntries: ['/notifiers/7/edit'],
    });
    cy.get('[data-cy="notification-configuration-aws-region"]').should('have.value', 'eu-west-1');
    cy.get('[data-cy="notification-configuration-sns-topic-arn"]').should(
      'have.value',
      'arn:aws:sns:eu-west-1:123456789012:topic'
    );
    cy.clickButton(/^Save notifier$/);
    cy.wait('@patchNotifier').its('request.body.notification_configuration').should('deep.equal', {
      aws_region: 'eu-west-1',
      aws_access_key_id: 'AKIAEXAMPLE',
      aws_secret_access_key: '$encrypted$',
      aws_session_token: '$encrypted$',
      sns_topic_arn: 'arn:aws:sns:eu-west-1:123456789012:topic',
    });
  });
});

describe('getDefaultMessages for AWS SNS', () => {
  it('has bodies only, like the API default messages', () => {
    const messages = getDefaultMessages('awssns');
    expect(messages.started).to.deep.equal({ body: '{{ job_metadata }}' });
    expect(messages.success).to.deep.equal({ body: '{{ job_metadata }}' });
    expect(messages.error).to.deep.equal({ body: '{{ job_metadata }}' });
    expect(messages.workflow_approval.approved.body).to.equal(
      '{"body": "The approval node \\"{{ approval_node_name }}\\" was approved. {{ workflow_url }}"}'
    );
    expect(messages.workflow_approval.approved).to.not.have.property('message');
  });
});
