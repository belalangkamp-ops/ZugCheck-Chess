const SUPABASE_SUBPATH_PATTERN =
  /\/(?:rest|auth|storage|realtime|functions|graphql)\/v\d+(?:\/.*)?$/i;

export const SUPABASE_URL_STORAGE_KEYS = [
  'VITE_SUPABASE_URL',
  'supabase_url',
  'supabaseUrl',
] as const;

/**
 * Normalizes a Supabase project base URL before creating the client:
 * - trims whitespace
 * - strips query strings and fragments
 * - removes accidentally appended API subpaths (/rest/v1, /auth/v1, /storage/v1, ...)
 * - removes trailing slashes
 * Returns null if the value is empty, a placeholder, or not a valid http(s) URL.
 */
export function normalizeSupabaseUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('YOUR_PROJECT_REF')) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  // Strip trailing slashes before checking for appended API paths
  let pathname = parsed.pathname.replace(/\/+$/, '');

  // Repeatedly strip known Supabase API subpaths in case of nested paths
  while (SUPABASE_SUBPATH_PATTERN.test(pathname)) {
    pathname = pathname.replace(SUPABASE_SUBPATH_PATTERN, '').replace(/\/+$/, '');
  }

  return `${parsed.origin}${pathname}`;
}

/**
 * Resolves the normalized Supabase base URL from `envUrl` first,
 * falling back to optional `localStorage` entries when available.
 */
export function resolveSupabaseUrl(
  envUrl: string | undefined,
  storage?: Pick<Storage, 'getItem'> | null
): string | null {
  const fromEnv = normalizeSupabaseUrl(envUrl);
  if (fromEnv) return fromEnv;

  const targetStorage =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? (() => {
          try {
            return window.localStorage;
          } catch {
            return null;
          }
        })()
      : null;

  if (!targetStorage) return null;

  for (const key of SUPABASE_URL_STORAGE_KEYS) {
    try {
      const candidate = normalizeSupabaseUrl(targetStorage.getItem(key));
      if (candidate) return candidate;
    } catch {
      // ignore storage read errors
    }
  }
  return null;
}
