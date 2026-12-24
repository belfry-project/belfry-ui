import { formatDateString } from '../../../../../framework/utils/formatDateString';
import { UserTokenDetails } from './UserTokenDetails';

describe('UserTokenDetails', () => {
  beforeEach(() => {
    cy.intercept(
      { method: 'GET', url: '/api/v2/users/*', hostname: 'localhost' },
      { fixture: 'awxUser.json' }
    );
  });

  it('renders the token with scope, expiry, last use and no secret', () => {
    cy.intercept(
      { method: 'GET', url: '/api/v2/tokens/*', hostname: 'localhost' },
      { fixture: 'userToken-pat.json' }
    );
    cy.mount(<UserTokenDetails />, {
      path: '/users/:id/tokens/:tokenid/details',
      initialEntries: ['/users/20/tokens/1/details'],
    });
    cy.get('[data-cy="description"]').should('have.text', 'CI pipeline');
    cy.get('[data-cy="access"]').should('have.text', 'Read and write');
    cy.get('[data-cy="status"]').should('contain', 'Active');
    cy.get('[data-cy="expires"]').should(
      'have.text',
      formatDateString('3026-11-01T10:00:00.000000Z')
    );
    cy.get('[data-cy="last-used"]').should(
      'have.text',
      formatDateString('2026-12-23T08:30:00.000000Z')
    );
    cy.get('[data-cy="created"]').should(
      'have.text',
      formatDateString('2026-11-01T10:00:00.000000Z')
    );
    cy.contains('************').should('not.exist');
  });

  it('shows an expired token that was never used', () => {
    cy.fixture('userToken-pat.json').then((token: Record<string, unknown>) => {
      cy.intercept(
        { method: 'GET', url: '/api/v2/tokens/*', hostname: 'localhost' },
        { ...token, scope: 'read', expires: '2025-01-01T10:00:00.000000Z', last_used: null }
      );
    });
    cy.mount(<UserTokenDetails />, {
      path: '/users/:id/tokens/:tokenid/details',
      initialEntries: ['/users/20/tokens/1/details'],
    });
    cy.get('[data-cy="access"]').should('have.text', 'Read only');
    cy.get('[data-cy="status"]').should('contain', 'Expired');
    cy.get('[data-cy="last-used"]').should('have.text', 'Never');
  });
});
