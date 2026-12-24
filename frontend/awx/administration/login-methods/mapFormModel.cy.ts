import { getLinkedUserCount } from './loginMethodUsage';
import { describeTriggers, getDefaultMapValues, toMapPayload, toTriggers } from './mapFormModel';
import { t } from 'i18next';

describe('mapFormModel', () => {
  it('turns attribute rows of the same claim into one object', () => {
    const values = getDefaultMapValues();
    values.trigger_kind = 'attributes';
    values.join_condition = 'and';
    values.attributes = [
      { claim: 'mail', operator: 'ends_with', value: '@example.org' },
      { claim: 'mail', operator: 'contains', value: 'staff' },
      { claim: 'role', operator: 'in', value: 'a\nb, c' },
      { claim: '', operator: 'equals', value: 'ignored' },
    ];
    expect(toTriggers(values)).to.deep.equal({
      attributes: {
        join_condition: 'and',
        mail: { ends_with: '@example.org', contains: 'staff' },
        role: { in: ['a', 'b', 'c'] },
      },
    });
  });

  it('reads triggers back into the form', () => {
    const values = getDefaultMapValues({
      id: 1,
      url: '',
      name: 'x',
      authenticator: 1,
      map_type: 'team',
      role: 'Team Member',
      organization: 'Default',
      team: 'T',
      revoke: false,
      order: 3,
      triggers: { attributes: { join_condition: 'and', dept: { in: ['a', 'b'] } } },
    });
    expect(values.trigger_kind).to.equal('attributes');
    expect(values.join_condition).to.equal('and');
    expect(values.attributes).to.deep.equal([{ claim: 'dept', operator: 'in', value: 'a\nb' }]);
    expect(values.order).to.equal('3');
  });

  it('sends only what the type of mapping uses', () => {
    const values = getDefaultMapValues();
    values.name = 'admins';
    values.map_type = 'is_superuser';
    values.team = 'left over';
    values.role = 'left over';
    values.trigger_kind = 'always';
    expect(toMapPayload(values, 4)).to.deep.equal({
      name: 'admins',
      authenticator: 4,
      map_type: 'is_superuser',
      revoke: true,
      triggers: { always: {} },
      role: null,
      organization: null,
      team: null,
    });
  });

  it('describes triggers', () => {
    expect(describeTriggers({ never: {} }, t)).to.equal('Nobody');
    expect(describeTriggers({ groups: { has_not: ['x'] } }, t)).to.equal('Groups in none of: x');
  });
});

describe('getLinkedUserCount', () => {
  it('asks with provider__id, the filter that counts correctly', () => {
    cy.intercept('GET', '/api/v2/users/*', (req) => {
      const ok = req.url.includes('authenticator_users__provider__id=2');
      req.reply({ count: ok ? 3 : 0, results: [] });
    });
    cy.wrap(null)
      .then(() => getLinkedUserCount(2))
      .should('equal', 3);
  });
});
