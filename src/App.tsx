import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  LogOut,
  Settings,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ChessAnalysis } from './components/ChessAnalysis';
import { HomeView } from './components/HomeView';
import { BotGameView } from './components/BotGameView';
import { OnlineGameView } from './components/OnlineGameView';
import { SpectatorView } from './components/SpectatorView';
import { SettingsView } from './components/SettingsView';
import { AuthModal } from './components/AuthModal';
import type { ChessAnalysisHandle } from './types/chess';
import { supabase, type GameRow, type ProfileRow } from './lib/supabase';
import { getCurrentSessionProfile, signOut } from './services/onlineService';

type AppView =
  | 'home'
  | 'bot'
  | 'online'
  | 'spectate'
  | 'analysis'
  | 'settings';

export default function App() {
  const analysisRef = useRef<ChessAnalysisHandle | null>(null);
  const [view, setView] = useState<AppView>('home');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('zugcheck_sound');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [defaultFlipped, setDefaultFlipped] = useState(false);

  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [activeOnlineGame, setActiveOnlineGame] = useState<GameRow | null>(null);
  const [spectateGame, setSpectateGame] = useState<GameRow | null>(null);
  const [pendingAnalysisPgn, setPendingAnalysisPgn] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadSession = async () => {
      if (!supabase) return;
      try {
        const loaded = await getCurrentSessionProfile();
        if (active) {
          setProfile(loaded);
          setAuthError(null);
        }
      } catch (err) {
        if (active) {
          setAuthError(
            err instanceof Error ? err.message : 'Sitzung konnte nicht geladen werden.'
          );
        }
      }
    };

    void loadSession();

    if (!supabase) return;
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void loadSession();
      } else if (event === 'SIGNED_OUT') {
        if (active) {
          setProfile(null);
          setAuthError(null);
        }
      }
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('zugcheck_sound', next ? '1' : '0');
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  // Seamless handoff from Bot / Online / Spectator straight into Stockfish Analysis
  useEffect(() => {
    if (view === 'analysis' && pendingAnalysisPgn && analysisRef.current) {
      const pgnToRun = pendingAnalysisPgn;
      setPendingAnalysisPgn(null);
      void analysisRef.current.loadAndAnalyzePGN(pgnToRun);
    }
  }, [view, pendingAnalysisPgn]);

  const handleAnalyzePgn = (pgn: string) => {
    setPendingAnalysisPgn(pgn);
    setView('analysis');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackHome = () => {
    setView('home');
    setActiveOnlineGame(null);
    setSpectateGame(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    setAuthError(null);
    try {
      await signOut();
      setProfile(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Abmeldung fehlgeschlagen.');
    }
  };

  return (
    <div className="min-h-screen bg-[#121417] text-[#E8ECF1] flex flex-col">
      {/* Persistent Top Header with fixed Back-to-Home button when inside any mode */}
      <header className="sticky top-0 z-40 border-b border-[#22272F] bg-[#121417]/95 backdrop-blur-sm">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {view !== 'home' && (
              <button
                type="button"
                onClick={handleBackHome}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[4px] border border-[#2D333D] bg-[#181B20] text-xs font-medium text-[#E8ECF1] hover:border-[#7FA650] hover:bg-[#22272F] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Zurück zur Hauptseite</span>
                <span className="sm:hidden">Zurück</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleBackHome}
              className="font-display text-lg font-bold tracking-tight text-[#F2F5F0] whitespace-nowrap shrink-0"
            >
              ZugCheck-Chess
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Ton ausschalten' : 'Ton einschalten'}
              title={soundEnabled ? 'Ton ausschalten' : 'Ton einschalten'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-[4px] border border-[#262B33] bg-[#181B20] text-[#C6CDD8] hover:text-[#F2F5F0] hover:bg-[#22272F] transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setView('settings')}
              aria-label="Einstellungen"
              title="Einstellungen"
              className={`inline-flex items-center justify-center w-9 h-9 rounded-[4px] border transition-colors ${
                view === 'settings'
                  ? 'border-[#7FA650] bg-[#222B1F] text-[#F2F5F0]'
                  : 'border-[#262B33] bg-[#181B20] text-[#C6CDD8] hover:text-[#F2F5F0] hover:bg-[#22272F]'
              }`}
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>

            {profile ? (
              <div className="flex items-center gap-1.5">
                <span className="hidden sm:inline text-xs font-medium text-[#D6DCE5] px-2">
                  {profile.username}
                </span>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  aria-label="Abmelden"
                  title="Abmelden"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-[4px] border border-[#262B33] bg-[#181B20] text-[#C6CDD8] hover:text-[#F0A4A2] hover:bg-[#241616] transition-colors"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[#7FA650] text-xs font-semibold text-[#111510] hover:bg-[#8FB85C] transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Anmelden</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {authError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-[4px] border border-[#5A2B2A] bg-[#241616] px-4 py-2.5 text-xs text-[#F0A4A2]"
          >
            <span className="break-words">{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="shrink-0 text-[#F0A4A2] underline hover:text-[#FFD1CF]"
            >
              Schließen
            </button>
          </div>
        )}
        {view === 'home' && (
          <HomeView
            profile={profile}
            onOpenBot={() => setView('bot')}
            onOpenOnline={() => {
              setActiveOnlineGame(null);
              setView('online');
            }}
            onOpenAnalysis={() => setView('analysis')}
            onOpenAuth={() => setAuthOpen(true)}
            onSpectateGame={(g) => {
              setSpectateGame(g);
              setView('spectate');
            }}
            onJoinOnlineGame={(g) => {
              setActiveOnlineGame(g);
              setView('online');
            }}
          />
        )}

        {view === 'bot' && (
          <BotGameView
            soundEnabled={soundEnabled}
            defaultFlipped={defaultFlipped}
            onAnalyzePgn={handleAnalyzePgn}
            onBackHome={handleBackHome}
          />
        )}

        {view === 'online' && (
          <OnlineGameView
            profile={profile}
            initialGame={activeOnlineGame}
            soundEnabled={soundEnabled}
            onRequireAuth={() => setAuthOpen(true)}
            onAnalyzePgn={handleAnalyzePgn}
            onBackHome={handleBackHome}
          />
        )}

        {view === 'spectate' && spectateGame && (
          <SpectatorView
            initialGame={spectateGame}
            onAnalyzePgn={handleAnalyzePgn}
          />
        )}

        {view === 'analysis' && (
          <ChessAnalysis ref={analysisRef} />
        )}

        {view === 'settings' && (
          <SettingsView
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
            defaultFlipped={defaultFlipped}
            onToggleDefaultFlipped={() => setDefaultFlipped((v) => !v)}
          />
        )}
      </main>

      <footer className="border-t border-[#22272F] py-5 mt-8">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6E7785]">
          <span>ZugCheck-Chess · Lokale Stockfish-Engine &amp; optionale Supabase-Echtzeit</span>
          <span>Dark Mode · Responsive</span>
        </div>
      </footer>

      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onAuthenticated={(p) => setProfile(p)}
        />
      )}
    </div>
  );
}
