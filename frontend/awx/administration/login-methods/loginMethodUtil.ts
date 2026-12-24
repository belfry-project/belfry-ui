/** Text of a value from the API configuration, for a form or detail. Objects are not expected and shown empty. */
export function valueToText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(valueToText).join(' ');
  return '';
}
