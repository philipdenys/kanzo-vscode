export const DEFAULT_URL = 'http://localhost:4242';

/**
 * Turns the kanzo.url setting into a base URL. Blank falls back to the default
 * (a blank host would make every request fail), and a bare "host:port" gets
 * http:// so it is not read as a URL scheme.
 */
export function normalizeUrl(raw: string | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) return DEFAULT_URL;
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`;
}
