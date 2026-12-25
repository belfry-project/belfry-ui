import { OrganizationTeams } from './OrganizationTeams';

describe('OrganizationTeams', () => {
  const params = { path: '/organizations/:id/teams', initialEntries: ['/organizations/2/teams'] };

  beforeEach(() => {
    cy.intercept({ method: 'OPTIONS', url: '/api/v2/teams/' }, { fixture: 'mock_options.json' });
  });

  it('lists the teams of the organization from the organization endpoint', () => {
    cy.intercept(
      { method: 'GET', url: '/api/v2/organizations/2/teams/*' },
      { fixture: 'teams.json' }
    ).as('getTeams');
    cy.mount(<OrganizationTeams />, params);
    cy.wait('@getTeams');
    cy.get('table').find('tbody tr').should('have.length', 3);
    cy.contains('td', 'Team 3 Org 0').should('be.visible');
  });

  it('shows the name column but not the organization column', () => {
    cy.intercept(
      { method: 'GET', url: '/api/v2/organizations/2/teams/*' },
      { fixture: 'teams.json' }
    );
    cy.mount(<OrganizationTeams />, params);
    cy.get('table thead').within(() => {
      cy.contains('th', 'Name').should('exist');
      cy.contains('th', 'Organization').should('not.exist');
    });
  });

  it('does not offer to filter on the organization', () => {
    cy.intercept(
      { method: 'GET', url: '/api/v2/organizations/2/teams/*' },
      { fixture: 'teams.json' }
    );
    cy.mount(<OrganizationTeams />, params);
    cy.openToolbarFilterTypeSelect().within(() => {
      cy.contains(/^Name$/).should('be.visible');
      cy.contains(/^Organization$/).should('not.exist');
    });
  });

  it('shows an empty state when the organization has no teams', () => {
    cy.intercept(
      { method: 'GET', url: '/api/v2/organizations/2/teams/*' },
      { count: 0, results: [] }
    );
    cy.mount(<OrganizationTeams />, params);
    cy.contains('No teams in this organization').should('be.visible');
  });

  it('shows an error when the teams cannot be loaded', () => {
    cy.intercept({ method: 'GET', url: '/api/v2/organizations/2/teams/*' }, { statusCode: 500 });
    cy.mount(<OrganizationTeams />, params);
    cy.contains('Error loading teams').should('be.visible');
  });
});
