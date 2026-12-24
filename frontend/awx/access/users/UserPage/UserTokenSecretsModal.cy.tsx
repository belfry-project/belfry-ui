import { formatDateString } from '../../../../../framework/utils/formatDateString';
import { Token } from '../../../interfaces/Token';
import { UserTokenSecretsModal } from './UserTokenSecretsModal';

describe('UserTokenSecretsModal', () => {
  const tokenValue = 'xyz-abc-0123456';
  let token: Token;

  before(() => {
    cy.fixture('userToken-pat.json').then((fixture: Token) => {
      token = { ...fixture, token: tokenValue };
    });
  });

  it('shows the token once, with a copy button and a clear notice', () => {
    const onClose = cy.spy().as('onClose');
    cy.mount(<UserTokenSecretsModal newToken={token} onClose={onClose} />);
    cy.contains('Your new API token');
    cy.get('[data-cy="token-once-notice"]')
      .should('contain', 'shown only once')
      .and('contain', 'revoke it and create a new one');
    cy.get('[data-cy="token-value"]').within(() => {
      cy.get('input').should('have.value', tokenValue);
      cy.get('button[aria-label="Copy"]').should('be.visible');
    });
    cy.get('[data-cy="expires"]').should('have.text', formatDateString(token.expires));
    cy.get('input').last().invoke('val').should('contain', 'Authorization: Bearer xyz-abc-0123456');
    cy.get('[data-cy="token-modal-close"]').click();
    cy.get('@onClose').should('have.been.calledWith', undefined);
  });

  it('copies the token', () => {
    cy.mount(<UserTokenSecretsModal newToken={token} onClose={() => {}} />);
    cy.window().then((win) => {
      cy.stub(win.navigator.clipboard, 'writeText').as('copy').resolves();
    });
    cy.get('[data-cy="token-value"] button[aria-label="Copy"]').click();
    cy.get('@copy').should('have.been.calledWith', tokenValue);
  });
});
