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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="rgb-card w-full max-w-sm rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="auth-modal-title" className="font-display text-lg font-semibold text-[#F6F8FC]">
            {mode === 'login' ? 'Anmelden' : 'Konto erstellen'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="p-1.5 rounded-lg text-[#9AA4B8] hover:text-[#F6F8FC] hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isSupabaseConfigured ? (
          <div className="space-y-3 text-sm text-[#C8D1E2]">
            <p>
              Für Online-Konten, Google-Login, Freunde und Echtzeit-Partien wird Supabase benötigt.
            </p>
            <p className="text-xs text-[#9AA4B8] leading-relaxed">
              Trage <span className="font-mono text-[#E0E7FF]">VITE_SUPABASE_URL</span> und{' '}
              <span className="font-mono text-[#E0E7FF]">VITE_SUPABASE_ANON_KEY</span> in deine{' '}
              <span className="font-mono text-[#E0E7FF]">.env</span> (bzw. GitHub Actions Variable/Secret) ein und führe{' '}
              <span className="font-mono text-[#E0E7FF]">supabase/setup.sql</span> aus.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl border border-white/12 bg-white/[0.05] text-xs font-medium text-[#F2F4F9] hover:bg-white/[0.1] transition-colors"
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
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-white/14 bg-white/[0.06] text-sm font-medium text-[#F6F8FC] hover:bg-white/[0.11] disabled:opacity-60 transition-colors"
            >
              {oauthLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <span className="font-semibold text-[#7DD3FC]" aria-hidden="true">G</span>
              )}
              Mit Google fortfahren
            </button>

            <div className="flex items-center gap-2 text-[11px] text-[#737E94]">
              <span className="h-px flex-1 bg-white/[0.08]" />
              <span>oder per E-Mail</span>
              <span className="h-px flex-1 bg-white/[0.08]" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="studio-well grid grid-cols-2 gap-1 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                    mode === 'login'
                      ? 'bg-white/[0.12] text-[#F6F8FC]'
                      : 'text-[#8D98AD] hover:text-[#F2F4F9]'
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
                  className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                    mode === 'signup'
                      ? 'bg-white/[0.12] text-[#F6F8FC]'
                      : 'text-[#8D98AD] hover:text-[#F2F4F9]'
                  }`}
                >
                  Registrieren
                </button>
              </div>

              {mode === 'signup' && (
                <div className="space-y-1">
                  <label htmlFor="auth-username" className="text-xs text-[#9AA4B8]">
                    Eindeutiger Benutzername
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="z. B. LukasChess"
                    className="studio-well w-full rounded-xl px-3 py-2 text-sm text-[#F2F4F9] focus:border-[#6366F1] focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="auth-email" className="text-xs text-[#9AA4B8]">
                  E-Mail
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@beispiel.de"
                  className="studio-well w-full rounded-xl px-3 py-2 text-sm text-[#F2F4F9] focus:border-[#6366F1] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="auth-password" className="text-xs text-[#9AA4B8]">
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
                  className="studio-well w-full rounded-xl px-3 py-2 text-sm text-[#F2F4F9] focus:border-[#6366F1] focus:outline-none"
                />
              </div>

              {error && (
                <div role="alert" className="text-xs text-[#FCA5A5] break-words">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || oauthLoading}
                className="rgb-btn-primary w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60"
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
