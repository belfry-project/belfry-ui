import { ErrorOutput } from '../../../../framework/PageForm/typesErrorAdapter';
import { isRequestError } from '../../../common/crud/RequestError';
import { awxErrorAdapter } from '../../common/adapters/awxErrorAdapter';

/**
 * The API reports errors of the configuration as `{"configuration": {"ISSUER": ["..."]}}`. Show them at the field
 * `configuration.ISSUER`; everything else is handled as in the other AWX forms.
 */
export function loginMethodErrorAdapter(error: unknown): ErrorOutput {
  const result = awxErrorAdapter(error);
  if (isRequestError(error) && typeof error.json === 'object' && error.json !== null) {
    for (const [key, value] of Object.entries(error.json as Record<string, unknown>)) {
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        for (const [subKey, subValue] of Object.entries(value as Record<string, unknown>)) {
          const message = Array.isArray(subValue) ? String(subValue[0]) : String(subValue);
          result.fieldErrors.push({ name: `${key}.${subKey}`, message });
        }
      }
    }
  }
  return result;
}
