interface SupabaseLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
  status?: number;
}

function isSupabaseLikeError(err: unknown): err is SupabaseLikeError {
  return typeof err === 'object' && err !== null;
}

const KNOWN_CODE_HINTS: Record<string, string> = {
  PGRST202: 'RPC-Funktion nicht im Schema-Cache gefunden (setup.sql ausführen & Schema neu laden).',
  PGRST205: 'Tabelle nicht im Schema-Cache gefunden (setup.sql ausführen).',
  '42P01': 'Tabelle existiert nicht (supabase/setup.sql vollständig ausführen).',
  '42501': 'Zugriff verweigert – fehlende GRANT-Rechte oder RLS-Policy.',
  '23505': 'Eintrag existiert bereits (Unique-Constraint).',
};

/**
 * Formats a Supabase/Postgres/Auth error with its real error code and details
 * without swallowing it behind a generic message.
 */
export function formatSupabaseErrorMessage(error: unknown, context: string): string {
  if (typeof error === 'string') {
    return `${context}: ${error}`;
  }
  if (!isSupabaseLikeError(error)) {
    return `${context}: Unbekannter Fehler`;
  }

  const parts: string[] = [];
  if (error.code) parts.push(`[${error.code}]`);
  if (error.status && !error.code) parts.push(`[HTTP ${error.status}]`);
  if (error.message) parts.push(error.message);
  if (error.details) parts.push(`(${error.details})`);
  if (error.hint) parts.push(`Hinweis: ${error.hint}`);

  const codeHint = error.code ? KNOWN_CODE_HINTS[error.code] : undefined;
  if (codeHint && !error.hint) {
    parts.push(`Hinweis: ${codeHint}`);
  }

  if (parts.length === 0) {
    return `${context}: Unbekannter Supabase-Fehler`;
  }

  return `${context}: ${parts.join(' ')}`;
}

/**
 * Logs the raw Supabase error via `console.error` and returns an Error instance
 * carrying the real code/message for UI display.
 */
export function toSupabaseError(error: unknown, context: string): Error {
  console.error(`[Supabase:${context}]`, error);
  return new Error(formatSupabaseErrorMessage(error, context));
}
