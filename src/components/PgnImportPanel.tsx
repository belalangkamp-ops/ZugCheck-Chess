import { Play, Square } from 'lucide-react';
import {
  ANALYSIS_PROFILES,
  type AnalysisProfileId,
} from '../types/chess';
import { SAMPLE_GAMES } from '../analysis/sampleGames';

interface PgnImportPanelProps {
  pgnText: string;
  onPgnChange: (val: string) => void;
  profileId: AnalysisProfileId;
  onProfileChange: (id: AnalysisProfileId) => void;
  onAnalyze: () => void;
  onCancel: () => void;
  onLoadSample: (pgn: string) => void;
  isAnalyzing: boolean;
  progress: { done: number; total: number; currentMoveLabel?: string };
  error: string | null;
}

/**
 * PGN input panel with 4 engine depth/time profiles, sample game presets,
 * „Partie analysieren“ trigger, and live progress bar.
 */
export function PgnImportPanel({
  pgnText,
  onPgnChange,
  profileId,
  onProfileChange,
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
      className="rounded-[4px] border border-[#262B33] bg-[#181B20] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2
            id="pgn-import-heading"
            className="font-display text-lg font-semibold text-[#F0F3F7]"
          >
            PGN-Import & Analyse-Stufe
          </h2>
          <p className="text-sm text-[#8B94A3] mt-1">
            Füge eine Partie von Chess.com oder Lichess ein – Stockfish rechnet lokal im Browser.
          </p>
        </div>

        {/* Sample PGN quick-loaders */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-[#6E7785]">Beispiele:</span>
          {SAMPLE_GAMES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onLoadSample(sample.pgn)}
              disabled={isAnalyzing}
              className="px-2.5 py-1 rounded-[4px] border border-[#2D333D] bg-[#14171C] text-xs text-[#C6CDD8] hover:border-[#495361] hover:text-[#F0F3F7] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
            >
              {sample.title.split('–')[0].trim()}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Analysis Profiles */}
      <fieldset className="space-y-2">
        <legend className="text-xs font-medium text-[#9AA4B2]">
          Analyse-Stufe (Tiefe &amp; Zeitlimit pro Zug)
        </legend>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {ANALYSIS_PROFILES.map((profile) => {
            const active = profile.id === profileId;
            return (
              <button
                key={profile.id}
                type="button"
                aria-pressed={active}
                disabled={isAnalyzing}
                onClick={() => onProfileChange(profile.id)}
                className={`flex flex-col items-start px-3.5 py-2.5 rounded-[4px] border text-left transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650] ${
                  active
                    ? 'border-[#7FA650] bg-[#222B1F] text-[#F2F5F0]'
                    : 'border-[#262B33] bg-[#14171C] text-[#C6CDD8] hover:border-[#3A4350]'
                }`}
              >
                <span className="text-sm font-semibold whitespace-nowrap">
                  {profile.label}
                </span>
                <span className="text-xs text-[#8B94A3] mt-0.5 whitespace-nowrap">
                  {profile.subtitle}
                </span>
                <span className="font-mono text-[11px] text-[#7FA650] mt-1.5 whitespace-nowrap">
                  depth {profile.depth} · {profile.movetimeMs} ms
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* PGN Textarea */}
      <div className="space-y-1.5">
        <label
          htmlFor="pgn-textarea"
          className="block text-xs font-medium text-[#9AA4B2]"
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
          className="dark-scroll w-full rounded-[4px] border border-[#2D333D] bg-[#121417] px-3.5 py-2.5 font-mono text-xs sm:text-[13px] text-[#E6EBF2] placeholder-[#56606E] focus:border-[#7FA650] focus:outline-none focus:ring-1 focus:ring-[#7FA650]"
        />
      </div>

      {/* Inline error */}
      {error && (
        <div
          role="alert"
          className="rounded-[4px] border border-[#5A2B2A] bg-[#241616] px-3.5 py-2.5 text-sm text-[#F0A4A2]"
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
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[4px] bg-[#7FA650] text-sm font-semibold text-[#111510] hover:bg-[#8FB85C] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3C972]"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            Partie analysieren
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[4px] border border-[#5A2B2A] bg-[#241616] text-sm font-semibold text-[#F0A4A2] hover:bg-[#2E1B1B] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CA3431]"
          >
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            Analyse stoppen
          </button>
        )}

        {/* Live progress bar */}
        {isAnalyzing && (
          <div className="flex-1 min-w-0 space-y-1.5" data-testid="analysis-progress">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#C6CDD8] truncate">
                {progress.currentMoveLabel
                  ? `Analysiere ${progress.currentMoveLabel}…`
                  : 'Stockfish wird geladen…'}
              </span>
              <span className="font-mono text-[#7FA650] shrink-0">
                {progress.done}/{progress.total} · {pct}%
              </span>
            </div>
            <div className="h-2 w-full rounded-[2px] bg-[#262B33] overflow-hidden">
              <div
                className="h-full bg-[#7FA650] transition-[width] duration-200 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
