/**
 * The address to open after the login, from the `next` query parameter.
 *
 * Only addresses on this site are allowed. The browser itself resolves the value, so that every notation it
 * understands (`//host`, `/\host`, tabs and new lines inside the value) is judged by where it really leads.
 */
export function getSafeNextUrl(next: string | null): string | undefined {
  if (!next) return undefined;
  try {
    const url = new URL(next, window.location.origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    if (url.origin !== window.location.origin) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}
