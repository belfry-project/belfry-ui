import { TFunction } from 'i18next';
import {
  AuthenticatorMap,
  AuthenticatorMapType,
  AuthenticatorTriggers,
} from '../../interfaces/Authenticator';

export type TriggerKind = 'groups' | 'attributes' | 'both' | 'always' | 'never' | 'custom';
export type AttributeOperator = 'equals' | 'contains' | 'matches' | 'ends_with' | 'in';
export const ATTRIBUTE_OPERATORS: AttributeOperator[] = [
  'equals',
  'contains',
  'matches',
  'ends_with',
  'in',
];
const GROUP_KEYS = ['has_or', 'has_and', 'has_not'] as const;
type Json = Record<string, unknown>;

export interface AttributeRow {
  claim: string;
  operator: AttributeOperator;
  value: string;
  /** What was saved for this row, so an unchanged row is sent back exactly as it was (numbers and booleans stay numbers and booleans) */
  original?: { claim: string; operator: AttributeOperator; value: unknown };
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
  /** The triggers as saved; null for a new mapping */
  original_triggers: AuthenticatorTriggers | null;
  /** The triggers as text, for what the form can not show ('custom'); empty otherwise */
  custom_triggers: string;
}

/** One value per line. A comma is part of the value: a group name can hold one. */
export function splitLines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

const isPlain = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

/** Can this value be one line of a text box and come back unchanged? No new line, nothing empty, no space at the start or end. */
function isLine(value: unknown): boolean {
  return (
    isPlain(value) &&
    !/[\r\n]/.test(String(value)) &&
    String(value) === String(value).trim() &&
    String(value) !== ''
  );
}

/** A list of lines, where no two values look the same as text ([5, "5"] can not be told apart in a text box). */
function isList(value: unknown): value is unknown[] {
  return (
    Array.isArray(value) &&
    value.every(isLine) &&
    new Set(value.map((item) => String(item))).size === value.length
  );
}

/** Text that was typed for a value that was saved as a number or a boolean: the same kind again when the text is one. */
function sameKind(text: string, saved: unknown): unknown {
  if (typeof saved === 'number' && text !== '' && String(Number(text)) === text)
    return Number(text);
  if (typeof saved === 'boolean' && (text === 'true' || text === 'false')) return text === 'true';
  return text;
}

/** The lines of a text box as values: a line that is still the text of a saved value gets that value back, with its type. */
function linesToValues(text: string, saved: unknown): unknown[] {
  const savedList: unknown[] = Array.isArray(saved) ? (saved as unknown[]) : [];
  const kind =
    savedList.length > 0 && savedList.every((item) => typeof item === typeof savedList[0])
      ? savedList[0]
      : '';
  return splitLines(text).map((line) => {
    const found = savedList.find((item) => String(item) === line);
    return found !== undefined ? found : sameKind(line, kind);
  });
}

const ATTRIBUTE_CONDITION_KEYS = new Set<string>(ATTRIBUTE_OPERATORS);

function groupsAreShown(groups: unknown): boolean {
  if (typeof groups !== 'object' || groups === null || Array.isArray(groups)) return false;
  return Object.entries(groups).every(
    ([key, list]) => (GROUP_KEYS as readonly string[]).includes(key) && isList(list)
  );
}

function attributesAreShown(attributes: unknown): boolean {
  if (typeof attributes !== 'object' || attributes === null || Array.isArray(attributes)) {
    return false;
  }
  return Object.entries(attributes).every(([claim, conditions]) => {
    if (claim === 'join_condition') return conditions === 'and' || conditions === 'or';
    if (typeof conditions !== 'object' || conditions === null || Array.isArray(conditions)) {
      return false;
    }
    const entries = Object.entries(conditions as Record<string, unknown>);
    return (
      entries.length > 0 &&
      entries.every(
        ([operator, value]) =>
          ATTRIBUTE_CONDITION_KEYS.has(operator) &&
          (operator === 'in' ? isList(value) : isLine(value))
      )
    );
  });
}

/** The kind of trigger the form shows for saved triggers. 'custom': the form can not show them all, they are shown as text and kept. */
export function getTriggerKind(triggers: AuthenticatorTriggers | undefined): TriggerKind {
  const keys = Object.keys(triggers ?? {});
  if (keys.length === 0) return 'groups';
  const t = triggers as Json;
  if (keys.length === 1) {
    if (keys[0] === 'always' || keys[0] === 'never') {
      return Object.keys(t[keys[0]] as object).length === 0 ? keys[0] : 'custom';
    }
    if (keys[0] === 'groups') return groupsAreShown(t.groups) ? 'groups' : 'custom';
    if (keys[0] === 'attributes') return attributesAreShown(t.attributes) ? 'attributes' : 'custom';
    return 'custom';
  }
  if (keys.length === 2 && keys.includes('groups') && keys.includes('attributes')) {
    return groupsAreShown(t.groups) && attributesAreShown(t.attributes) ? 'both' : 'custom';
  }
  return 'custom';
}

export function getDefaultMapValues(map?: AuthenticatorMap): MapFormValues {
  const triggers = map?.triggers;
  const kind = map ? getTriggerKind(triggers) : 'groups';
  const shown = kind === 'groups' || kind === 'attributes' || kind === 'both';

  const attributes: AttributeRow[] = [];
  let join: 'and' | 'or' = 'or';
  if (shown && triggers?.attributes) {
    for (const [claim, conditions] of Object.entries(triggers.attributes)) {
      if (claim === 'join_condition') {
        join = conditions === 'and' ? 'and' : 'or';
        continue;
      }
      for (const [operator, value] of Object.entries(conditions as Record<string, unknown>)) {
        attributes.push({
          claim,
          operator: operator as AttributeOperator,
          value: Array.isArray(value) ? value.join('\n') : String(value),
          original: { claim, operator: operator as AttributeOperator, value },
        });
      }
    }
  }
  if (attributes.length === 0) attributes.push({ claim: '', operator: 'equals', value: '' });
  const list = (key: (typeof GROUP_KEYS)[number]) =>
    (shown ? ((triggers?.groups?.[key] ?? []) as unknown[]) : []).map(String).join('\n');
  return {
    name: map?.name ?? '',
    map_type: map?.map_type ?? 'team',
    role: map?.role ?? '',
    organization: map?.organization ?? '',
    team: map?.team ?? '',
    revoke: map?.revoke ?? true,
    order: map?.order !== undefined ? String(map.order) : '',
    trigger_kind: kind,
    has_or: list('has_or'),
    has_and: list('has_and'),
    has_not: list('has_not'),
    join_condition: join,
    attributes,
    original_triggers: map ? triggers ?? {} : null,
    custom_triggers: kind === 'custom' ? JSON.stringify(triggers, null, 2) : '',
  };
}

function groupsFromForm(values: MapFormValues): Json {
  const saved = (values.original_triggers?.groups ?? {}) as Json;
  const groups: Json = {};
  for (const key of GROUP_KEYS) {
    const list = linesToValues(values[key], saved[key]);
    if (list.length > 0) groups[key] = list;
  }
  return groups;
}

function attributesFromForm(values: MapFormValues): Json {
  const saved = (values.original_triggers?.attributes ?? {}) as Json;
  const attributes: Json = {};
  // the saved order of the claims and of join_condition stays; a saved map without join_condition and still "any" stays without it
  const hadJoin = 'join_condition' in saved;
  if (hadJoin || values.join_condition !== 'or') attributes.join_condition = values.join_condition;
  for (const row of values.attributes) {
    const unchanged =
      row.original !== undefined &&
      row.original.claim === row.claim &&
      row.original.operator === row.operator &&
      (row.operator === 'in'
        ? Array.isArray(row.original.value) &&
          row.original.value.map(String).join('\n') === row.value
        : String(row.original.value) === row.value);
    const claim = unchanged ? row.claim : row.claim.trim();
    if (!claim) continue;
    const existing = (attributes[claim] ?? {}) as Json;
    if (unchanged) {
      existing[row.operator] = row.original?.value;
    } else if (row.operator === 'in') {
      const savedList = (saved[claim] as Json | undefined)?.in;
      existing.in = linesToValues(row.value, savedList);
    } else {
      existing[row.operator] = sameKind(row.value.trim(), row.original?.value);
    }
    attributes[claim] = existing;
  }
  if (!hadJoin && values.join_condition === 'or') {
    // keep join_condition out unless the user chose "all"; a new mapping always says it
    if (values.original_triggers === null) attributes.join_condition = 'or';
  }
  return attributes;
}

export function toTriggers(values: MapFormValues): AuthenticatorTriggers {
  switch (values.trigger_kind) {
    case 'always':
      return { always: {} };
    case 'never':
      return { never: {} };
    case 'custom':
      // what the form can not show goes back exactly as it was saved
      return values.original_triggers ?? {};
    case 'attributes':
      return { attributes: attributesFromForm(values) };
    case 'both': {
      // in the order they were saved: the library uses the answer of the last one
      const order = Object.keys(values.original_triggers ?? {}).filter(
        (key) => key === 'groups' || key === 'attributes'
      );
      const result: Json = {};
      for (const key of order.length === 2 ? order : ['groups', 'attributes']) {
        result[key] = key === 'groups' ? groupsFromForm(values) : attributesFromForm(values);
      }
      return result;
    }
    default:
      return { groups: groupsFromForm(values) };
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

const quoteComma = (name: unknown) =>
  String(name).includes(',') ? `"${String(name)}"` : String(name);

/** A short sentence of what triggers a mapping, for the list. */
export function describeTriggers(triggers: AuthenticatorTriggers, t: TFunction): string {
  if (triggers.always) return t('Every user');
  if (triggers.never) return t('Nobody');
  if (triggers.groups) {
    const parts: string[] = [];
    const { has_or, has_and, has_not } = triggers.groups;
    if (has_or?.length) {
      parts.push(t('in any of: {{groups}}', { groups: has_or.map(quoteComma).join(', ') }));
    }
    if (has_and?.length)
      parts.push(t('in all of: {{groups}}', { groups: has_and.map(quoteComma).join(', ') }));
    if (has_not?.length)
      parts.push(t('in none of: {{groups}}', { groups: has_not.map(quoteComma).join(', ') }));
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
