import { Credential } from '../../interfaces/Credential';
import { CreateOrganization, EditOrganization } from './OrganizationForm';
import { getGalaxyCredentialChanges } from './utils/getGalaxyCredentialChanges';

function galaxyCredential(id: number, name: string) {
  return {
    id,
    name,
    description: '',
    kind: 'galaxy',
    summary_fields: {
      credential_type: { id: 19, name: 'Ansible Galaxy/Automation Hub API Token' },
    },
  } as unknown as Credential;
}

const galaxyOne = galaxyCredential(1, 'Galaxy one');
const galaxyTwo = galaxyCredential(2, 'Galaxy two');
const galaxyThree = galaxyCredential(3, 'Galaxy three');
const allGalaxy = [galaxyOne, galaxyTwo, galaxyThree];

function interceptCommon(galaxyCredentials: Credential[]) {
  cy.intercept('GET', '/api/v2/organizations/1/', {
    id: 1,
    name: 'Org one',
    description: '',
    related: {},
    summary_fields: {},
  });
  cy.intercept('GET', '/api/v2/organizations/1/instance_groups/*', { count: 0, results: [] });
  cy.intercept('GET', '/api/v2/organizations/1/galaxy_credentials/*', {
    count: galaxyCredentials.length,
    results: galaxyCredentials,
  });
  cy.intercept('GET', '/api/v2/instance_groups/*', { count: 0, results: [] });
  cy.intercept('GET', '/api/v2/execution_environments/*', { count: 0, results: [] });
  cy.intercept('OPTIONS', '/api/v2/**', { fixture: 'mock_options.json' });
  // The list of credentials to select from, and the label of a selected credential.
  cy.intercept('GET', /\/api\/v2\/credentials\/(\?.*)?$/, {
    count: allGalaxy.length,
    results: allGalaxy,
  }).as('credentialList');
  cy.intercept('GET', /\/api\/v2\/credentials\/(\d+)\/$/, (request) => {
    const id = Number(/credentials\/(\d+)\//.exec(request.url)?.[1]);
    request.reply({ body: allGalaxy.find((credential) => credential.id === id) ?? {} });
  });
  cy.intercept('PATCH', '/api/v2/organizations/1/', { id: 1, name: 'Org one' }).as('patchOrg');
  cy.intercept('POST', '/api/v2/organizations/1/galaxy_credentials/', { statusCode: 204 }).as(
    'galaxyRequest'
  );
}

const editParams = { path: '/organizations/:id/edit', initialEntries: ['/organizations/1/edit'] };

describe('getGalaxyCredentialChanges', () => {
  it('has no changes when the lists are the same', () => {
    expect(getGalaxyCredentialChanges(allGalaxy, [...allGalaxy])).to.deep.equal({
      remove: [],
      add: [],
    });
    expect(getGalaxyCredentialChanges([], [])).to.deep.equal({ remove: [], add: [] });
  });

  it('only adds credentials that are appended at the end', () => {
    const changes = getGalaxyCredentialChanges([galaxyOne], [galaxyOne, galaxyTwo]);
    expect(changes).to.deep.equal({ remove: [], add: [galaxyTwo] });
  });

  it('removes a credential at the end without touching the others', () => {
    const changes = getGalaxyCredentialChanges(allGalaxy, [galaxyOne, galaxyTwo]);
    expect(changes).to.deep.equal({ remove: [galaxyThree], add: [] });
  });

  it('re-associates everything after the first difference when the order changes', () => {
    const changes = getGalaxyCredentialChanges(allGalaxy, [galaxyOne, galaxyThree, galaxyTwo]);
    expect(changes).to.deep.equal({
      remove: [galaxyTwo, galaxyThree],
      add: [galaxyThree, galaxyTwo],
    });
  });

  it('re-associates the remaining credentials when the first one is removed', () => {
    const changes = getGalaxyCredentialChanges(allGalaxy, [galaxyTwo, galaxyThree]);
    expect(changes).to.deep.equal({
      remove: allGalaxy,
      add: [galaxyTwo, galaxyThree],
    });
  });
});

describe('OrganizationForm galaxy credentials', () => {
  describe('Edit', () => {
    it('shows the galaxy credentials in the order of the API', () => {
      interceptCommon([galaxyThree, galaxyOne, galaxyTwo]);
      cy.mount(<EditOrganization />, editParams);
      cy.get('#galaxy-credentials-order li').should('have.length', 3);
      cy.get('#galaxy-credentials-order li').eq(0).should('contain.text', 'Galaxy three');
      cy.get('#galaxy-credentials-order li').eq(1).should('contain.text', 'Galaxy one');
      cy.get('#galaxy-credentials-order li').eq(2).should('contain.text', 'Galaxy two');
    });

    it('does not send anything for the galaxy credentials when they are not touched', () => {
      interceptCommon([galaxyThree, galaxyOne, galaxyTwo]);
      cy.mount(<EditOrganization />, editParams);
      cy.get('#galaxy-credentials-order li').should('have.length', 3);
      cy.get('[data-cy="name"]').clear().type('Renamed');
      cy.clickButton(/^Save organization$/);
      cy.wait('@patchOrg')
        .its('request.body')
        .then((body: Record<string, unknown>) => {
          expect(body.name).to.equal('Renamed');
          expect(body).to.not.have.property('galaxy_credentials');
        });
      cy.get('@galaxyRequest.all').should('have.length', 0);
    });

    it('does not send anything for an organization without galaxy credentials', () => {
      interceptCommon([]);
      cy.mount(<EditOrganization />, editParams);
      cy.get('[data-cy="name"]').should('have.value', 'Org one');
      cy.clickButton(/^Save organization$/);
      cy.wait('@patchOrg');
      cy.get('@galaxyRequest.all').should('have.length', 0);
    });

    it('moves a credential up and sends the new order', () => {
      interceptCommon(allGalaxy);
      cy.mount(<EditOrganization />, editParams);
      cy.get('#galaxy-credentials-order li').should('have.length', 3);
      cy.get('button[aria-label="Move Galaxy three up"]').click();
      cy.get('#galaxy-credentials-order li').eq(1).should('contain.text', 'Galaxy three');
      cy.clickButton(/^Save organization$/);
      cy.wait('@patchOrg');
      cy.wait('@galaxyRequest')
        .its('request.body')
        .should('deep.equal', { id: 2, disassociate: true });
      cy.wait('@galaxyRequest')
        .its('request.body')
        .should('deep.equal', { id: 3, disassociate: true });
      cy.wait('@galaxyRequest').its('request.body').should('deep.equal', { id: 3 });
      cy.wait('@galaxyRequest').its('request.body').should('deep.equal', { id: 2 });
    });

    it('disables moving the first credential up and the last one down', () => {
      interceptCommon(allGalaxy);
      cy.mount(<EditOrganization />, editParams);
      cy.get('button[aria-label="Move Galaxy one up"]').should('be.disabled');
      cy.get('button[aria-label="Move Galaxy three down"]').should('be.disabled');
      cy.get('button[aria-label="Move Galaxy one down"]').should('be.enabled');
    });
  });

  describe('Create', () => {
    it('shows the galaxy credentials field and sends the credentials one by one in order', () => {
      interceptCommon([]);
      cy.intercept('POST', '/api/v2/organizations/', { id: 1, name: 'New org' }).as('createOrg');
      cy.mount(<CreateOrganization />);
      cy.get('[data-cy="name"]').type('New org');
      cy.multiSelectByDataCy('galaxy-credentials-form-group', [
        'Galaxy two | Ansible Galaxy/Automation Hub API Token',
        'Galaxy one | Ansible Galaxy/Automation Hub API Token',
      ]);
      cy.get('#galaxy-credentials-order li').should('have.length', 2);
      cy.clickButton(/^Create organization$/);
      cy.wait('@createOrg').its('request.body').should('not.have.property', 'galaxy_credentials');
      cy.wait('@galaxyRequest').its('request.body').should('deep.equal', { id: 2 });
      cy.wait('@galaxyRequest').its('request.body').should('deep.equal', { id: 1 });
    });
  });
});
