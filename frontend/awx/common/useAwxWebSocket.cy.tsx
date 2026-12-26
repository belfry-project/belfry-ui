import { ReadyState } from 'react-use-websocket';
import {
  WebSocketProvider,
  getReconnectInterval,
  useAwxWebSocketSubscription,
} from './useAwxWebSocket';

/**
 * Live updates keep trying to connect, with pauses that grow up to 30 seconds, and try at once
 * when the browser comes online or the page is shown again.
 */
function Probe() {
  const { readyState } = useAwxWebSocketSubscription({ control: ['limit_reached'] }, () => null);
  return <div data-cy="state">{ReadyState[readyState]}</div>;
}

let attempts = 0;
function mountWithBrokenServer() {
  attempts = 0;
  cy.window().then((win) => {
    const Original = win.WebSocket;
    class Broken extends Original {
      constructor(_url: string | URL, protocols?: string | string[]) {
        super('ws://127.0.0.1:1/never', protocols);
        attempts++;
      }
    }
    win.WebSocket = Broken;
  });
  cy.clock();
  cy.mount(
    <WebSocketProvider>
      <Probe />
    </WebSocketProvider>
  );
}

/** The clock moves less than the pause of 30 seconds, so a new attempt can only come from the event. */
function expectAttemptAtOnce(sendEvent: () => void) {
  let before = 0;
  cy.then(() => {
    before = attempts;
    sendEvent();
  });
  for (let i = 0; i < 10; i++) {
    cy.wait(100);
    cy.tick(20);
  }
  cy.then(() => expect(attempts).to.be.greaterThan(before));
}

describe('WebSocketProvider reconnect', () => {
  it('has pauses that grow up to 30 seconds', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(getReconnectInterval)).to.deep.equal([
      1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000,
    ]);
  });

  it('keeps trying after more than 20 attempts', () => {
    mountWithBrokenServer();
    for (let i = 0; i < 40; i++) {
      cy.wait(150);
      cy.tick(31000);
    }
    cy.then(() => expect(attempts).to.be.greaterThan(30));
  });

  it('tries at once when the browser comes online', () => {
    mountWithBrokenServer();
    for (let i = 0; i < 8; i++) {
      cy.wait(150);
      cy.tick(31000);
    }
    cy.get('[data-cy="state"]').should('have.text', 'CLOSED');
    expectAttemptAtOnce(() => window.dispatchEvent(new Event('online')));
  });

  it('tries at once when the page is shown again', () => {
    mountWithBrokenServer();
    for (let i = 0; i < 8; i++) {
      cy.wait(150);
      cy.tick(31000);
    }
    cy.get('[data-cy="state"]').should('have.text', 'CLOSED');
    expectAttemptAtOnce(() => document.dispatchEvent(new Event('visibilitychange')));
  });
});
