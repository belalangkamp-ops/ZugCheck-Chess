import { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type { ProfileRow } from '../lib/supabase';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  signInWithEmail,
  signInWithGoogle,
  signUpWithUsername,
} from '../services/onlineService';

interface AuthModalProps {
  onClose: () => void;
  onAuthenticated: (profile: ProfileRow) => void;
}

/**
 * Clean Supabase Auth sign-in / registration dialog with Google OAuth
 * and unique username enforcement.
 */
export function AuthModal({ onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setOauthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google-Anmeldung fehlgeschlagen.');
    } finally {
      setOauthLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const profile =
        mode === 'login'
          ? await signInWithEmail(email, password)
          : await signUpWithUsername(email, password, username);
      onAuthenticated(profile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-sm rounded-[4px] border border-[#2F3640] bg-[#181B20] p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="auth-modal-title" className="font-display text-lg font-semibold text-[#F2F5F0]">
            {mode === 'login' ? 'Anmelden' : 'Konto erstellen'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="p-1 rounded-[4px] text-[#8B94A3] hover:text-[#F2F5F0] hover:bg-[#22272F]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isSupabaseConfigured ? (
          <div className="space-y-3 text-sm text-[#B8C0CC]">
            <p>
              Für Online-Konten, Google-Login, Freunde und Echtzeit-Partien wird Supabase benötigt.
            </p>
            <p className="text-xs text-[#8B94A3]">
              Trage <span className="font-mono text-[#D6DCE5]">VITE_SUPABASE_URL</span> und{' '}
              <span className="font-mono text-[#D6DCE5]">VITE_SUPABASE_ANON_KEY</span> in deine{' '}
              <span className="font-mono text-[#D6DCE5]">.env</span> (bzw. GitHub Actions Variable/Secret) ein und führe{' '}
              <span className="font-mono text-[#D6DCE5]">supabase/setup.sql</span> aus.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 rounded-[4px] border border-[#2D333D] bg-[#14171C] text-xs font-medium text-[#E8ECF1] hover:bg-[#22272F]"
            >
              Verstanden
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={oauthLoading || loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-[4px] border border-[#323A46] bg-[#1E232A] text-sm font-medium text-[#F2F5F0] hover:bg-[#262C35] disabled:opacity-60 transition-colors"
            >
              {oauthLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <span className="font-semibold text-[#7FB3F0]" aria-hidden="true">G</span>
              )}
              Mit Google fortfahren
            </button>

            <div className="flex items-center gap-2 text-[11px] text-[#6E7785]">
              <span className="h-px flex-1 bg-[#262B33]" />
              <span>oder per E-Mail</span>
              <span className="h-px flex-1 bg-[#262B33]" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-[4px] bg-[#121417] border border-[#262B33]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`py-1.5 text-xs font-medium rounded-[3px] transition-colors ${
                    mode === 'login'
                      ? 'bg-[#252B33] text-[#F2F5F0]'
                      : 'text-[#8B94A3] hover:text-[#E8ECF1]'
                  }`}
                >
                  Anmelden
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className={`py-1.5 text-xs font-medium rounded-[3px] transition-colors ${
                    mode === 'signup'
                      ? 'bg-[#252B33] text-[#F2F5F0]'
                      : 'text-[#8B94A3] hover:text-[#E8ECF1]'
                  }`}
                >
                  Registrieren
                </button>
              </div>

              {mode === 'signup' && (
                <div className="space-y-1">
                  <label htmlFor="auth-username" className="text-xs text-[#9AA4B2]">
                    Eindeutiger Benutzername
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="z. B. LukasChess"
                    className="w-full rounded-[4px] border border-[#2D333D] bg-[#121417] px-3 py-2 text-sm text-[#E8ECF1] focus:border-[#7FA650] focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="auth-email" className="text-xs text-[#9AA4B2]">
                  E-Mail
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@beispiel.de"
                  className="w-full rounded-[4px] border border-[#2D333D] bg-[#121417] px-3 py-2 text-sm text-[#E8ECF1] focus:border-[#7FA650] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="auth-password" className="text-xs text-[#9AA4B2]">
                  Passwort
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mindestens 6 Zeichen"
                  className="w-full rounded-[4px] border border-[#2D333D] bg-[#121417] px-3 py-2 text-sm text-[#E8ECF1] focus:border-[#7FA650] focus:outline-none"
                />
              </div>

              {error && (
                <div role="alert" className="text-xs text-[#F0A4A2] break-words">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || oauthLoading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-[4px] bg-[#7FA650] text-sm font-semibold text-[#111510] hover:bg-[#8FB85C] disabled:opacity-60 transition-colors"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {mode === 'login' ? 'Anmelden' : 'Konto erstellen'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
