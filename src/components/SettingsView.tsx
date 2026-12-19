import { Volume2, VolumeX } from 'lucide-react';
import { isSupabaseConfigured, resolvedSupabaseUrl } from '../lib/supabase';

interface SettingsViewProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  defaultFlipped: boolean;
  onToggleDefaultFlipped: () => void;
}

export function SettingsView({
  soundEnabled,
  onToggleSound,
  defaultFlipped,
  onToggleDefaultFlipped,
}: SettingsViewProps) {
  return (
    <section
      aria-labelledby="settings-heading"
      className="max-w-xl mx-auto rounded-[4px] border border-[#262B33] bg-[#181B20] p-6 space-y-6"
    >
      <div>
        <h1
          id="settings-heading"
          className="font-display text-2xl font-bold text-[#F2F5F0]"
        >
          Einstellungen
        </h1>
        <p className="text-sm text-[#8B94A3] mt-1">
          Passe Sound und Brettdarstellung an.
        </p>
      </div>

      <div className="divide-y divide-[#22272F]">
        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-[#E8ECF1]">Sound-Effekte</div>
            <div className="text-xs text-[#8B94A3]">
              Dezente Töne für Züge, Schläge, Schach und Partieende
            </div>
          </div>
          <button
            type="button"
            aria-pressed={soundEnabled}
            onClick={onToggleSound}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              soundEnabled
                ? 'border-[#7FA650] bg-[#222B1F] text-[#D7E6D1]'
                : 'border-[#2D333D] bg-[#14171C] text-[#9AA4B2]'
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
            <div className="text-sm font-medium text-[#E8ECF1]">
              Standard-Brettansicht
            </div>
            <div className="text-xs text-[#8B94A3]">
              Anfangsperspektive beim Start neuer Partien
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleDefaultFlipped}
            className="px-3 py-1.5 rounded-[4px] border border-[#2D333D] bg-[#14171C] text-xs font-medium text-[#E8ECF1] hover:bg-[#22272F] whitespace-nowrap shrink-0"
          >
            {defaultFlipped ? 'Schwarz unten' : 'Weiß unten'}
          </button>
        </div>

        <div className="py-4 space-y-1.5">
          <div className="text-sm font-medium text-[#E8ECF1]">
            Online-Backend (Supabase)
          </div>
          <div className="text-xs text-[#8B94A3] break-words">
            {isSupabaseConfigured
              ? `Verbunden (${resolvedSupabaseUrl}) · Online-Spiele, Freunde und Live-Zuschauen sind aktiv.`
              : 'Nicht konfiguriert · Trage VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY in .env (bzw. GitHub Actions Variable/Secret) ein und führe supabase/setup.sql aus.'}
          </div>
        </div>
      </div>
    </section>
  );
}
