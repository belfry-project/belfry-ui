/**
 * The API keeps the galaxy credentials of an organization in order and appends every credential
 * that is associated. To reach a wanted order, keep the common start of both lists and
 * re-associate everything after it. When nothing differs, nothing has to be sent.
 *
 * @param original the credentials in the order the API returned them
 * @param current the wanted credentials in the wanted order
 * @returns the credentials to disassociate and the credentials to associate, in the order to send
 */
export function getGalaxyCredentialChanges<T extends { id: number }>(original: T[], current: T[]) {
  original = original || [];
  current = current || [];
  let common = 0;
  while (
    common < original.length &&
    common < current.length &&
    original[common].id === current[common].id
  ) {
    common++;
  }
  return { remove: original.slice(common), add: current.slice(common) };
}
