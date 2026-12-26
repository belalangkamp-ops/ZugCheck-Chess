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
import { BotGameView, type BotPracticeSetup } from './components/BotGameView';
import { OnlineGameView } from './components/OnlineGameView';
import { SpectatorView } from './components/SpectatorView';
import { SettingsView } from './components/SettingsView';
import { AuthModal } from './components/AuthModal';
import type { ChessAnalysisHandle, Color } from './types/chess';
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
  const [pendingAnalysis, setPendingAnalysis] = useState<{
    pgn: string;
    ownColor?: Color;
  } | null>(null);
  const [botPractice, setBotPractice] = useState<BotPracticeSetup | null>(null);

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
    if (view === 'analysis' && pendingAnalysis && analysisRef.current) {
      const payload = pendingAnalysis;
      setPendingAnalysis(null);
      void analysisRef.current.loadAndAnalyzePGN(
        payload.pgn,
        undefined,
        payload.ownColor
      );
    }
  }, [view, pendingAnalysis]);

  const handleAnalyzePgn = (pgn: string, ownColor?: Color) => {
    setPendingAnalysis({ pgn, ownColor });
    setView('analysis');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePracticeFromPosition = (fen: string, playerColor: Color, label?: string) => {
    setBotPractice({ fen, playerColor, label });
    setView('bot');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackHome = () => {
    setView('home');
    setActiveOnlineGame(null);
    setSpectateGame(null);
    setBotPractice(null);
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
    <div className="min-h-screen studio-canvas text-[#EDF0F7] flex flex-col">
      {/* Frosted Studio Header with RGB hairline bottom seam */}
      <header className="sticky top-0 z-40 bg-[#0A0C14]/80 backdrop-blur-xl">
        <div className="max-w-[1180px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {view !== 'home' && (
              <button
                type="button"
                onClick={handleBackHome}
                aria-label="Zurück zur Hauptseite"
                className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-[#E5EBF5] hover:border-indigo-400/55 hover:bg-indigo-500/15 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Zurück zur Hauptseite</span>
                <span className="sm:hidden">Zurück</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleBackHome}
              className="inline-flex items-center gap-2 sm:gap-2.5 min-w-0 font-display text-[15px] sm:text-lg font-bold tracking-tight text-[#F6F8FF] hover:opacity-95 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-lg"
            >
              <img
                src={`${import.meta.env.BASE_URL}favicon.svg`}
                alt=""
                aria-hidden="true"
                width="28"
                height="28"
                className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 select-none"
              />
              <span className="truncate">
                ZugCheck<span className="rgb-text">-Chess</span>
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Ton ausschalten' : 'Ton einschalten'}
              title={soundEnabled ? 'Ton ausschalten' : 'Ton einschalten'}
              className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-white/10 bg-white/[0.04] text-[#C8D1E2] hover:text-white hover:bg-white/[0.08] transition-colors"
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
              className={`inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg border transition-all ${
                view === 'settings'
                  ? 'border-indigo-400/60 bg-indigo-500/20 text-white shadow-[0_0_16px_rgba(99,102,241,0.22)]'
                  : 'border-white/10 bg-white/[0.04] text-[#C8D1E2] hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>

            {profile ? (
              <div className="flex items-center gap-1.5">
                <span className="hidden sm:inline text-xs font-medium text-[#DDE4F2] px-2">
                  {profile.username}
                </span>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  aria-label="Abmelden"
                  title="Abmelden"
                  className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-white/10 bg-white/[0.04] text-[#C8D1E2] hover:text-rose-200 hover:border-rose-400/40 hover:bg-rose-500/15 transition-colors"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="rgb-btn-primary inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Anmelden</span>
              </button>
            )}
          </div>
        </div>
        <div className="rgb-hairline opacity-65" aria-hidden="true" />
      </header>

      <main className="flex-1 w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {authError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 backdrop-blur-md px-4 py-2.5 text-xs text-rose-200"
          >
            <span className="break-words">{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="shrink-0 text-rose-200 underline hover:text-white"
            >
              Schließen
            </button>
          </div>
        )}

        {view === 'home' && (
          <HomeView
            profile={profile}
            onOpenBot={() => {
              setBotPractice(null);
              setView('bot');
            }}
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
            profile={profile}
            onProfileUpdated={setProfile}
            initialPractice={botPractice}
            onClearPractice={() => setBotPractice(null)}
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
            onProfileUpdated={setProfile}
            onAnalyzePgn={handleAnalyzePgn}
            onBackHome={handleBackHome}
          />
        )}

        {view === 'spectate' && spectateGame && (
          <SpectatorView
            initialGame={spectateGame}
            soundEnabled={soundEnabled}
            onAnalyzePgn={handleAnalyzePgn}
          />
        )}

        {view === 'analysis' && (
          <ChessAnalysis
            ref={analysisRef}
            soundEnabled={soundEnabled}
            onPracticeFromPosition={handlePracticeFromPosition}
          />
        )}

        {view === 'settings' && (
          <SettingsView
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
            defaultFlipped={defaultFlipped}
            onToggleDefaultFlipped={() => setDefaultFlipped((v) => !v)}
            profile={profile}
          />
        )}
      </main>

      <footer className="mt-8">
        <div className="rgb-hairline opacity-35" aria-hidden="true" />
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#737E94]">
          <span>ZugCheck-Chess · Lokale Stockfish-Engine &amp; optionale Supabase-Echtzeit</span>
          <span>RGB Studio · Responsive</span>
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
