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
        role: { in: ['a', 'b, c'] },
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
    expect(values.attributes).to.deep.equal([
      {
        claim: 'dept',
        operator: 'in',
        value: 'a\nb',
        original: { claim: 'dept', operator: 'in', value: ['a', 'b'] },
      },
    ]);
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

describe('mapFormModel keeps what was saved', () => {
  const map = (triggers: Record<string, unknown>) => ({
    id: 1,
    url: '',
    name: 'x',
    authenticator: 1,
    map_type: 'team' as const,
    role: 'Team Member',
    organization: 'Default',
    team: 'T',
    revoke: false,
    order: 3,
    triggers: triggers as never,
  });
  const roundTrip = (triggers: Record<string, unknown>) =>
    toTriggers(getDefaultMapValues(map(triggers)));

  it('keeps a group name with a comma as one group', () => {
    const triggers = { groups: { has_or: ['Doe, John', 'Admins'], has_not: ['a,b'] } };
    const values = getDefaultMapValues(map(triggers));
    expect(values.has_or).to.equal('Doe, John\nAdmins');
    expect(toTriggers(values)).to.deep.equal(triggers);
  });

  it('keeps groups and attributes together, in the saved order', () => {
    const triggers = {
      attributes: { join_condition: 'and', dept: { equals: 'IT' } },
      groups: { has_or: ['g1'] },
    };
    const values = getDefaultMapValues(map(triggers));
    expect(values.trigger_kind).to.equal('both');
    expect(JSON.stringify(toTriggers(values))).to.equal(JSON.stringify(triggers));
  });

  it('keeps numbers and booleans as they are', () => {
    const triggers = {
      attributes: {
        join_condition: 'or',
        level: { equals: 5 },
        active: { equals: true },
        codes: { in: [1, 'a', false] },
      },
    };
    expect(roundTrip(triggers)).to.deep.equal(triggers);
  });

  it('does not add join_condition to a saved map that had none', () => {
    const triggers = { attributes: { dept: { equals: 'IT' } } };
    expect(roundTrip(triggers)).to.deep.equal(triggers);
  });

  it('keeps what the form can not show, as text', () => {
    for (const triggers of [
      { groups: { has_or: ['a'] }, never: {} },
      { attributes: { dept: {} } },
      { attributes: { dept: { starts_with: 'I' } } },
      { groups: { has_or: ['a'], other: ['b'] } },
      { groups: { has_or: ['a\nb'] } },
      { something: { else: 1 } },
    ]) {
      const values = getDefaultMapValues(map(triggers));
      expect(values.trigger_kind).to.equal('custom');
      expect(JSON.parse(values.custom_triggers)).to.deep.equal(triggers);
      expect(toTriggers(values)).to.deep.equal(triggers);
    }
  });

  it('still changes what the user changes', () => {
    const values = getDefaultMapValues(map({ groups: { has_or: ['a', 'b'] } }));
    values.has_or = 'a\nc, d';
    expect(toTriggers(values)).to.deep.equal({ groups: { has_or: ['a', 'c, d'] } });
  });
});

describe('mapFormModel: values that need care', () => {
  const map = (triggers: Record<string, unknown>) => ({
    id: 1,
    url: '',
    name: 'x',
    authenticator: 1,
    map_type: 'team' as const,
    role: 'Team Member',
    organization: 'Default',
    team: 'T',
    revoke: false,
    order: 3,
    triggers: triggers as never,
  });

  it('shows a group name with a space at the start or end as text, and keeps it', () => {
    for (const triggers of [
      { groups: { has_or: [' Admins'] } },
      { groups: { has_or: ['Admins '] } },
      { attributes: { dept: { in: ['a', ' b'] } } },
      { attributes: { dept: { equals: ' IT' } } },
    ]) {
      const values = getDefaultMapValues(map(triggers));
      expect(values.trigger_kind).to.equal('custom');
      expect(toTriggers(values)).to.deep.equal(triggers);
    }
  });

  it('shows a list that holds 5 and "5" as text, and keeps it', () => {
    const triggers = { attributes: { level: { in: [5, '5'] } } };
    const values = getDefaultMapValues(map(triggers));
    expect(values.trigger_kind).to.equal('custom');
    expect(toTriggers(values)).to.deep.equal(triggers);
  });

  it('keeps a number a number when it is edited', () => {
    const values = getDefaultMapValues(
      map({ attributes: { level: { equals: 5 }, ok: { equals: true } } })
    );
    values.attributes[0].value = '6';
    values.attributes[1].value = 'false';
    expect(toTriggers(values)).to.deep.equal({
      attributes: { level: { equals: 6 }, ok: { equals: false } },
    });
    values.attributes[0].value = 'six';
    expect(toTriggers(values).attributes?.level).to.deep.equal({ equals: 'six' });
  });

  it('keeps numbers in an edited list', () => {
    const values = getDefaultMapValues(map({ attributes: { level: { in: [1, 2] } } }));
    values.attributes[0].value = '1\n2\n3';
    expect(toTriggers(values).attributes?.level).to.deep.equal({ in: [1, 2, 3] });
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
