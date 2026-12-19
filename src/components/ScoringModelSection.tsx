import { CATEGORY_META, type MoveCategory } from '../types/chess';

const CATEGORY_ORDER: Array<{ id: MoveCategory; rule: string }> = [
  { id: 'brilliant', rule: 'Materialopfer, trotzdem stark, zuvor nicht gewonnen' },
  { id: 'great', rule: 'Klarer Abstand zum zweitbesten Zug (MultiPV)' },
  { id: 'best', rule: '0,00 verlorene Expected Points' },
  { id: 'excellent', rule: '0,00 – 0,02 Verlust' },
  { id: 'good', rule: '0,02 – 0,05 Verlust' },
  { id: 'book', rule: 'Eingebautes Eröffnungsbuch' },
  { id: 'forced', rule: 'Nur ein legaler Zug möglich' },
  { id: 'inaccuracy', rule: '0,05 – 0,10 Verlust' },
  { id: 'mistake', rule: '0,10 – 0,20 Verlust' },
  { id: 'miss', rule: 'Gegnerischen Fehler nicht bestraft' },
  { id: 'blunder', rule: '0,20 – 1,00 Verlust' },
];

/**
 * Concise reference table for the Expected Points classification rules.
 */
export function ScoringModelSection() {
  return (
    <section
      id="bewertungsmodell"
      aria-labelledby="scoring-heading"
      className="pt-8 border-t border-[#262B33] space-y-5"
    >
      <div className="max-w-2xl">
        <h2
          id="scoring-heading"
          className="font-display text-lg font-semibold text-[#F0F3F7]"
        >
          Expected-Points-Bewertungsmodell
        </h2>
        <p className="text-sm text-[#8B94A3] mt-1">
          Stockfish-Centipawns werden über eine Sigmoid-Funktion in eine Gewinnwahrscheinlichkeit zwischen{' '}
          <span className="font-mono text-[#D6DCE5]">0,00</span> und{' '}
          <span className="font-mono text-[#D6DCE5]">1,00</span> umgerechnet. Zwangsmatts zählen als{' '}
          <span className="font-mono text-[#D6DCE5]">1,00</span> bzw.{' '}
          <span className="font-mono text-[#D6DCE5]">0,00</span>.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-2.5">
        {CATEGORY_ORDER.map(({ id, rule }) => {
          const meta = CATEGORY_META[id];
          return (
            <div
              key={id}
              className="flex items-baseline justify-between gap-3 py-2 border-b border-[#20252C]"
            >
              <span className="flex items-center gap-2 shrink-0">
                <span
                  className="font-mono text-xs font-bold w-5 text-center"
                  style={{ color: meta.color }}
                >
                  {meta.symbol}
                </span>
                <span className="text-sm font-medium text-[#E8ECF1]">
                  {meta.label}
                </span>
              </span>
              <span className="text-xs text-[#8B94A3] text-right">
                {rule}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
