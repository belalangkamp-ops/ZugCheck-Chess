import { useState } from 'react';
import { ChevronDown, ExternalLink, Volume2, VolumeX } from 'lucide-react';
import { isSupabaseConfigured, resolvedSupabaseUrl, type ProfileRow } from '../lib/supabase';
import { BoardThemePicker } from './BoardThemePicker';

interface SettingsViewProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  defaultFlipped: boolean;
  onToggleDefaultFlipped: () => void;
  profile?: ProfileRow | null;
}

export function SettingsView({
  soundEnabled,
  onToggleSound,
  defaultFlipped,
  onToggleDefaultFlipped,
  profile = null,
}: SettingsViewProps) {
  const [showPersonalRating, setShowPersonalRating] = useState(false);

  return (
    <section
      aria-labelledby="settings-heading"
      className="max-w-4xl mx-auto studio-panel rounded-2xl p-6 sm:p-7 space-y-6"
    >
      <div>
        <h1
          id="settings-heading"
          className="font-display text-2xl font-bold tracking-tight text-[#F5F7FF]"
        >
          Einstellungen
        </h1>
        <p className="text-sm text-[#8F99B0] mt-1">
          Passe Sound und Brettdarstellung an.
        </p>
      </div>

      <div className="divide-y divide-white/[0.07]">
        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-[#EDF0F7]">Sound-Effekte</div>
            <div className="text-xs text-[#8F99B0]">
              Dezente Töne für Züge, Schläge, Schach und Partieende
            </div>
          </div>
          <button
            type="button"
            aria-pressed={soundEnabled}
            onClick={onToggleSound}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              soundEnabled
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 shadow-[0_0_16px_rgba(52,211,153,0.16)]'
                : 'border-white/10 bg-white/[0.03] text-[#98A2B8] hover:bg-white/[0.06]'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {soundEnabled ? 'Aktiv' : 'Stumm'}
          </button>
        </div>

        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-[#EDF0F7]">
              Standard-Brettansicht
            </div>
            <div className="text-xs text-[#8F99B0]">
              Anfangsperspektive beim Start neuer Partien
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleDefaultFlipped}
            className="px-3.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-[#EDF0F7] hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
          >
            {defaultFlipped ? 'Schwarz unten' : 'Weiß unten'}
          </button>
        </div>

        <div className="py-4 space-y-3">
          <div>
            <div className="text-sm font-medium text-[#EDF0F7]">Brett- &amp; Figuren-Designs (25 Varianten)</div>
            <div className="text-xs text-[#8F99B0]">
              Wähle aus 25 Brett- &amp; Figuren-Stilen inklusive Xiangqi-Spezialbrett – gilt sofort für Analyse, Bot und Online-Partien
            </div>
          </div>
          <BoardThemePicker />
        </div>

        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-[#EDF0F7]">
              Updates &amp; Deploy-Status
            </div>
            <div className="text-xs text-[#8F99B0]">
              Zeigt auf GitHub Actions, wann das letzte Update lief und ob die neueste Version erfolgreich bereitgestellt wurde
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <a
              href="https://github.com/belalangkamp-ops/ZugCheck-Chess/actions/workflows/deploy.yml"
              target="_blank"
              rel="noopener noreferrer"
              data-testid="deploy-status-link"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-[#EDF0F7] hover:border-cyan-400/45 hover:bg-cyan-500/15 hover:text-cyan-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <span>Status prüfen</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <span
              data-testid="app-version-label"
              className="font-mono tabular-nums text-[11px] text-[#7E89A1] whitespace-nowrap"
            >
              {(() => {
                const raw = (import.meta.env.VITE_APP_BUILD_NUMBER as string | undefined)?.trim();
                if (!raw) return 'Version: lokal';
                return `Version: #${raw.replace(/^#/, '')}`;
              })()}
            </span>
          </div>
        </div>

        <div className="py-4 space-y-1.5">
          <div className="text-sm font-medium text-[#EDF0F7]">
            Online-Backend (Supabase)
          </div>
          <div className="text-xs text-[#8F99B0] break-words">
            {isSupabaseConfigured
              ? `Verbunden (${resolvedSupabaseUrl}) · Online-Spiele, Freunde und Live-Zuschauen sind aktiv.`
              : 'Nicht konfiguriert · Trage VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY in .env (bzw. GitHub Actions Variable/Secret) ein und führe supabase/setup.sql aus.'}
          </div>
        </div>

        {profile && (
          <div className="pt-4 pb-1">
            <button
              type="button"
              onClick={() => setShowPersonalRating((prev) => !prev)}
              aria-expanded={showPersonalRating}
              data-testid="personal-rating-toggle"
              className="w-full flex items-center justify-between gap-3 text-left text-xs text-[#7E89A1] hover:text-[#B4BED3] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/20 rounded-md py-1"
            >
              <span>Persönliche Einschätzung</span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <span>{showPersonalRating ? 'Ausblenden' : 'Anzeigen'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    showPersonalRating ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </span>
            </button>

            {showPersonalRating && (
              <div
                data-testid="personal-rating-panel"
                className="mt-2.5 pl-1 space-y-1 text-xs text-[#8F99B0]"
              >
                <div className="flex items-baseline gap-2">
                  <span>Aktuelle Elo-Schätzung:</span>
                  <span
                    data-testid="personal-elo-value"
                    className="font-mono tabular-nums text-sm text-[#C8D1E2]"
                  >
                    {profile.elo}
                  </span>
                </div>
                <p className="text-[11px] text-[#707A91] tabular-nums">
                  {profile.games_played > 0
                    ? `${profile.games_played} gewertete ${
                        profile.games_played === 1 ? 'Partie' : 'Partien'
                      } · ${profile.wins} S · ${profile.draws} R · ${profile.losses} N`
                    : 'Ausgangswert 1200 · passt sich automatisch nach beendeten Partien gegen den Bot oder online an.'}
                </p>
                <p className="text-[11px] text-[#646E84]">
                  Nur für dich als persönlicher Richtwert sichtbar.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
