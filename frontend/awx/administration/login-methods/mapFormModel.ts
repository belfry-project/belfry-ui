import { TFunction } from 'i18next';
import {
  AuthenticatorMap,
  AuthenticatorMapType,
  AuthenticatorTriggers,
} from '../../interfaces/Authenticator';

export type TriggerKind = 'groups' | 'attributes' | 'always' | 'never';
export type AttributeOperator = 'equals' | 'contains' | 'matches' | 'ends_with' | 'in';
export const ATTRIBUTE_OPERATORS: AttributeOperator[] = [
  'equals',
  'contains',
  'matches',
  'ends_with',
  'in',
];

export interface AttributeRow {
  claim: string;
  operator: AttributeOperator;
  value: string;
}

export interface MapFormValues {
  name: string;
  map_type: AuthenticatorMapType;
  role: string;
  organization: string;
  team: string;
  revoke: boolean;
  order: string;
  trigger_kind: TriggerKind;
  has_or: string;
  has_and: string;
  has_not: string;
  join_condition: 'and' | 'or';
  attributes: AttributeRow[];
}

/** One value per line (or separated by commas) */
export function splitLines(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

export function getDefaultMapValues(map?: AuthenticatorMap): MapFormValues {
  const triggers = map?.triggers ?? {};
  let kind: TriggerKind = 'groups';
  if (triggers.attributes) kind = 'attributes';
  else if (triggers.always) kind = 'always';
  else if (triggers.never) kind = 'never';

  const attributes: AttributeRow[] = [];
  let join: 'and' | 'or' = 'or';
  if (triggers.attributes) {
    for (const [claim, conditions] of Object.entries(triggers.attributes)) {
      if (claim === 'join_condition') {
        join = conditions === 'and' ? 'and' : 'or';
        continue;
      }
      if (typeof conditions !== 'object' || conditions === null) continue;
      for (const [operator, value] of Object.entries(conditions as Record<string, unknown>)) {
        attributes.push({
          claim,
          operator: operator as AttributeOperator,
          value: Array.isArray(value) ? value.join('\n') : String(value),
        });
      }
    }
  }
  if (kind === 'attributes' && attributes.length === 0) {
    attributes.push({ claim: '', operator: 'equals', value: '' });
  }
  return {
    name: map?.name ?? '',
    map_type: map?.map_type ?? 'team',
    role: map?.role ?? '',
    organization: map?.organization ?? '',
    team: map?.team ?? '',
    revoke: map?.revoke ?? true,
    order: map?.order !== undefined ? String(map.order) : '',
    trigger_kind: kind,
    has_or: (triggers.groups?.has_or ?? []).join('\n'),
    has_and: (triggers.groups?.has_and ?? []).join('\n'),
    has_not: (triggers.groups?.has_not ?? []).join('\n'),
    join_condition: join,
    attributes: kind === 'attributes' ? attributes : [{ claim: '', operator: 'equals', value: '' }],
  };
}

export function toTriggers(values: MapFormValues): AuthenticatorTriggers {
  switch (values.trigger_kind) {
    case 'always':
      return { always: {} };
    case 'never':
      return { never: {} };
    case 'attributes': {
      const attributes: Record<string, unknown> = { join_condition: values.join_condition };
      for (const row of values.attributes) {
        if (!row.claim.trim()) continue;
        const existing = (attributes[row.claim.trim()] ?? {}) as Record<string, unknown>;
        existing[row.operator] = row.operator === 'in' ? splitLines(row.value) : row.value.trim();
        attributes[row.claim.trim()] = existing;
      }
      return { attributes: attributes };
    }
    default: {
      const groups: Record<string, string[]> = {};
      for (const key of ['has_or', 'has_and', 'has_not'] as const) {
        const list = splitLines(values[key]);
        if (list.length > 0) groups[key] = list;
      }
      return { groups };
    }
  }
}

export function toMapPayload(
  values: MapFormValues,
  authenticatorId: number
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    name: values.name,
    authenticator: authenticatorId,
    map_type: values.map_type,
    revoke: values.revoke,
    triggers: toTriggers(values),
    role: null,
    organization: null,
    team: null,
  };
  if (values.map_type === 'team') payload.team = values.team;
  if (values.map_type === 'team' || values.map_type === 'organization') {
    payload.organization = values.organization;
  }
  if (values.map_type === 'role') {
    if (values.organization) payload.organization = values.organization;
    if (values.team) payload.team = values.team;
  }
  if (['team', 'organization', 'role'].includes(values.map_type)) payload.role = values.role;
  if (values.order !== '') payload.order = Number(values.order);
  return payload;
}

/** A short sentence of what triggers a mapping, for the list. */
export function describeTriggers(triggers: AuthenticatorTriggers, t: TFunction): string {
  if (triggers.always) return t('Every user');
  if (triggers.never) return t('Nobody');
  if (triggers.groups) {
    const parts: string[] = [];
    const { has_or, has_and, has_not } = triggers.groups;
    if (has_or?.length) parts.push(t('in any of: {{groups}}', { groups: has_or.join(', ') }));
    if (has_and?.length) parts.push(t('in all of: {{groups}}', { groups: has_and.join(', ') }));
    if (has_not?.length) parts.push(t('in none of: {{groups}}', { groups: has_not.join(', ') }));
    return `${t('Groups')} ${parts.join('; ')}`;
  }
  if (triggers.attributes) {
    const { join_condition, ...claims } = triggers.attributes;
    const parts = Object.entries(claims).map(([claim, conditions]) =>
      Object.entries(conditions as Record<string, unknown>)
        .map(([operator, value]) => `${claim} ${operator} ${String(value)}`)
        .join(', ')
    );
    return `${t('Attributes')}: ${parts.join(join_condition === 'and' ? ' AND ' : ' OR ')}`;
  }
  return '';
}

/** What a mapping gives, for the list. */
export function describeGrant(map: AuthenticatorMap, t: TFunction): string {
  switch (map.map_type) {
    case 'allow':
      return t('Allow login');
    case 'is_superuser':
      return t('System administrator');
    case 'organization':
      return t('{{role}} in organization {{organization}}', {
        role: map.role,
        organization: map.organization,
      });
    case 'team':
      return t('{{role}} in team {{team}} of {{organization}}', {
        role: map.role,
        team: map.team,
        organization: map.organization,
      });
    default: {
      const where = [map.organization, map.team].filter(Boolean).join(' / ');
      return where ? t('{{role}} ({{where}})', { role: map.role, where }) : String(map.role ?? '');
    }
  }
}
