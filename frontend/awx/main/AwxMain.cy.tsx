import i18n from 'i18next';
import { createRoot, Root } from 'react-dom/client';
import AwxMain from './AwxMain';

describe('AwxMain', () => {
  let root: Root | undefined;
  afterEach(() => root?.unmount());

  it('shows the login form when the translations arrive after the answers of the API', () => {
    // The translations are missing from the moment the API answers until one second later
    let ready = true;
    const waiting: (() => void)[] = [];
    cy.stub(i18n, 'hasLoadedNamespace').callsFake(() => ready);
    cy.stub(i18n, 'loadNamespaces').callsFake((_ns: string, callback?: () => void) => {
      if (ready) callback?.();
      else waiting.push(() => callback?.());
      return Promise.resolve();
    });
    cy.intercept('GET', '/api/v2/me/', { statusCode: 401, body: {} });
    cy.intercept('GET', '/api/v2/ui_auth/', (req) => {
      ready = false;
      setTimeout(() => {
        ready = true;
        waiting.splice(0).forEach((resume) => resume());
      }, 1500);
      req.reply({ ssos: [] });
    }).as('uiAuth');
    cy.document().then((document) => {
      const element = document.createElement('div');
      document.body.appendChild(element);
      root = createRoot(element);
      root.render(<AwxMain />);
    });
    cy.wait('@uiAuth');
    cy.get('.pf-v5-c-spinner').should('be.visible');
    cy.get('#pf-login-username-id').should('be.visible');
  });
});
