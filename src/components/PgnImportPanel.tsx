import { Play, Square } from 'lucide-react';
import {
  ANALYSIS_PROFILES,
  type AnalysisProfileId,
} from '../types/chess';
import { SAMPLE_GAMES } from '../analysis/sampleGames';
import type { ReviewColorFilter } from '../analysis/reviewHighlights';

interface PgnImportPanelProps {
  pgnText: string;
  onPgnChange: (val: string) => void;
  profileId: AnalysisProfileId;
  onProfileChange: (id: AnalysisProfileId) => void;
  colorFilter: ReviewColorFilter;
  onColorFilterChange: (filter: ReviewColorFilter) => void;
  onAnalyze: () => void;
  onCancel: () => void;
  onLoadSample: (pgn: string) => void;
  isAnalyzing: boolean;
  progress: { done: number; total: number; currentMoveLabel?: string };
  error: string | null;
}

/**
 * PGN input panel with own-side selector, 4 engine depth/time profiles,
 * sample game presets, „Partie analysieren“ trigger, and live RGB progress bar.
 */
export function PgnImportPanel({
  pgnText,
  onPgnChange,
  profileId,
  onProfileChange,
  colorFilter,
  onColorFilterChange,
  onAnalyze,
  onCancel,
  onLoadSample,
  isAnalyzing,
  progress,
  error,
}: PgnImportPanelProps) {
  const pct =
    progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <section
      id="pgn-import"
      aria-labelledby="pgn-import-heading"
      className="studio-panel rounded-2xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2
            id="pgn-import-heading"
            className="font-display text-lg font-semibold text-[#F4F6FC]"
          >
            PGN-Import &amp; Analyse-Stufe
          </h2>
          <p className="text-sm text-[#8F99B0] mt-1">
            Füge eine Partie von Chess.com oder Lichess ein – Stockfish rechnet lokal im Browser.
          </p>
        </div>

        {/* Sample PGN quick-loaders */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-[#737E94]">Beispiele:</span>
          {SAMPLE_GAMES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onLoadSample(sample.pgn)}
              disabled={isAnalyzing}
              className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-[#CED6E6] hover:border-indigo-400/50 hover:text-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              {sample.title.split('–')[0].trim()}
            </button>
          ))}
        </div>
      </div>

      {/* Own side selection + 4 Analysis Profiles */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start">
        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-[#9DA7BE]">
            Eigene Züge analysieren
          </legend>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'w', label: 'Weiß' },
                { id: 'b', label: 'Schwarz' },
                { id: 'all', label: 'Beide' },
              ] as const
            ).map((opt) => {
              const active = colorFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onColorFilterChange(opt.id)}
                  className={`py-2.5 px-2 rounded-xl border text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    active
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.16)]'
                      : 'border-white/10 bg-white/[0.03] text-[#B8C2D8] hover:border-white/20 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#737E94] leading-snug">
            Hebt gezielt deine starken Züge (Brillant, Großartig, Exzellent) hervor.
          </p>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-[#9DA7BE]">
            Analyse-Stufe (Tiefe &amp; Zeitlimit pro Zug)
          </legend>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ANALYSIS_PROFILES.map((profile) => {
              const active = profile.id === profileId;
              return (
                <button
                  key={profile.id}
                  type="button"
                  aria-pressed={active}
                  disabled={isAnalyzing}
                  onClick={() => onProfileChange(profile.id)}
                  className={`flex flex-col items-start px-3.5 py-2.5 rounded-xl border text-left transition-all disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    active
                      ? 'border-indigo-400/65 bg-indigo-500/18 text-white shadow-[0_0_20px_rgba(99,102,241,0.2)]'
                      : 'border-white/10 bg-white/[0.03] text-[#C6D0E3] hover:border-white/20 hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="text-sm font-semibold whitespace-nowrap">
                    {profile.label}
                  </span>
                  <span className="text-xs text-[#8F99B0] mt-0.5 whitespace-nowrap">
                    {profile.subtitle}
                  </span>
                  <span className="font-mono text-[11px] text-cyan-300 mt-1.5 whitespace-nowrap">
                    depth {profile.depth} · {profile.movetimeMs} ms
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      {/* PGN Textarea */}
      <div className="space-y-1.5">
        <label
          htmlFor="pgn-textarea"
          className="block text-xs font-medium text-[#9DA7BE]"
        >
          PGN-Notation
        </label>
        <textarea
          id="pgn-textarea"
          value={pgnText}
          onChange={(e) => onPgnChange(e.target.value)}
          rows={5}
          spellCheck={false}
          placeholder={`[White "Spieler 1"]\n[Black "Spieler 2"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 ...`}
          className="dark-scroll studio-well w-full rounded-xl px-3.5 py-2.5 font-mono text-xs sm:text-[13px] text-[#EDF0F7] placeholder-[#616C85] focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
        />
      </div>

      {/* Inline error */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Action bar & live progress */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        {!isAnalyzing ? (
          <button
            type="button"
            onClick={onAnalyze}
            className="rgb-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            Partie analysieren
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-sm font-semibold text-rose-200 hover:bg-rose-500/15 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            Analyse stoppen
          </button>
        )}

        {/* Live RGB progress bar */}
        {isAnalyzing && (
          <div className="flex-1 min-w-0 space-y-1.5" data-testid="analysis-progress">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#CED6E6] truncate">
                {progress.currentMoveLabel
                  ? `Analysiere ${progress.currentMoveLabel}…`
                  : 'Stockfish wird geladen…'}
              </span>
              <span className="font-mono text-cyan-300 shrink-0">
                {progress.done}/{progress.total} · {pct}%
              </span>
            </div>
            <div className="studio-well h-2 w-full rounded-full overflow-hidden">
              <div
                className="rgb-progress h-full transition-[width] duration-200 ease-out rounded-full"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
