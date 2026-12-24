import { LoginMethodDetails } from './LoginMethodDetails';
import { LoginMethodMappings } from './LoginMethodMappings';
import { Outlet, Route, Routes } from 'react-router-dom';
import authenticator from '../../../../../cypress/fixtures/authenticator_entra.json';
import { Authenticator } from '../../../interfaces/Authenticator';

function WithContext() {
  return <Outlet context={{ authenticator: authenticator as unknown as Authenticator }} />;
}

describe('LoginMethodDetails', () => {
  it('shows the callback URL with a copy button and hides the secret', () => {
    cy.intercept('GET', '/api/v2/authenticator_plugins/', {
      fixture: 'authenticator_plugins.json',
    });
    cy.intercept('GET', '/api/v2/users/?authenticator_users__provider__id=2*', {
      body: { count: 4, next: null, previous: null, results: [] },
    });
    cy.mount(
      <Routes>
        <Route element={<WithContext />}>
          <Route path="*" element={<LoginMethodDetails />} />
        </Route>
      </Routes>,
      { path: '*', initialEntries: ['/'] }
    );
    cy.contains('Company Entra ID');
    cy.contains('Directory (tenant) ID');
    cy.contains('11111111-2222-3333-4444-555555555555');
    cy.contains('Set (never shown)');
    cy.contains('$encrypted$').should('not.exist');
    cy.get('[data-cy="callback-url-alert"]').should('contain', 'Callback URL (redirect URI)');
    cy.get('[data-cy="callback-url-alert"]').should('contain', 'App registrations');
    cy.get('[data-cy="callback-url-alert"] input').should(
      'have.value',
      'https://belfry.example.org/api/social/complete/c2fb6cab-7eb2-4657-9a49-70baf079c392/'
    );
    cy.get('[data-cy="callback-url-alert"] button[aria-label="Copy"]').should('be.visible');
    cy.contains('dt', 'Linked users')
      .closest('.pf-v5-c-description-list__group')
      .should('contain', '4');
  });
});

describe('LoginMethodMappings', () => {
  it('lists the mappings with what they give and who they apply to', () => {
    cy.intercept('GET', '/api/v2/authenticators/2/authenticator_maps/*', {
      fixture: 'authenticator_maps.json',
    });
    cy.mount(
      <Routes>
        <Route element={<WithContext />}>
          <Route path="*" element={<LoginMethodMappings />} />
        </Route>
      </Routes>,
      { path: '*', initialEntries: ['/'] }
    );
    cy.get('tbody tr').should('have.length', 3);
    cy.contains('tr', 'admins')
      .should('contain', 'System administrator')
      .and('contain', 'Groups in any of: 3f2504e0-4f89-11d3-9a0c-0305e82c3301');
    cy.contains('tr', 'operators team')
      .should('contain', 'Team Member in team Operators of Default')
      .and('contain', 'Attributes: department equals IT');
    cy.contains('tr', 'everyone may log in')
      .should('contain', 'Allow login')
      .and('contain', 'Every user');
  });

  it('has an empty state', () => {
    cy.intercept('GET', '/api/v2/authenticators/2/authenticator_maps/*', {
      body: { count: 0, next: null, previous: null, results: [] },
    });
    cy.mount(
      <Routes>
        <Route element={<WithContext />}>
          <Route path="*" element={<LoginMethodMappings />} />
        </Route>
      </Routes>,
      { path: '*', initialEntries: ['/'] }
    );
    cy.contains('No mappings yet.');
    cy.contains('users who log in with this login method get no access');
  });
});
