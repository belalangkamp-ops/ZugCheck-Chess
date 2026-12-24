import { BOARD_THEMES, type BoardTheme, type BoardThemeId } from '../lib/boardThemes';
import { useBoardTheme } from '../lib/BoardThemeContext';
import { BoardSurfaceOverlay } from './BoardSurfaceOverlay';
import { ChessPiece } from './ChessPieces';

interface BoardThemePickerProps {
  compact?: boolean;
  onSelect?: (id: BoardThemeId) => void;
}

function MiniBoardPreview({ theme }: { theme: BoardTheme }) {
  const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  return (
    <div
      className="w-full aspect-square rounded-[6px] p-[2px] shrink-0"
      style={{ background: theme.frameBackground }}
      aria-hidden="true"
    >
      <div className="relative w-full h-full rounded-[4px] overflow-hidden grid grid-cols-4 grid-rows-4">
        {cells.map((idx) => {
          const row = Math.floor(idx / 4);
          const col = idx % 4;
          const isLight = (row + col) % 2 === 0;
          return (
            <div
              key={idx}
              style={{ backgroundColor: isLight ? theme.light : theme.dark }}
            />
          );
        })}
        <BoardSurfaceOverlay theme={theme} compact />
        {/* Top-left black knight & bottom-right white queen/king preview for instant style recognition */}
        <div className="pointer-events-none absolute inset-0 z-10 grid grid-cols-4 grid-rows-4">
          <div className="col-start-2 row-start-1 p-[1px]">
            <ChessPiece type="n" color="b" themeOverride={theme.pieceTheme} />
          </div>
          <div className="col-start-3 row-start-1 p-[1px]">
            <ChessPiece type="k" color="b" themeOverride={theme.pieceTheme} />
          </div>
          <div className="col-start-2 row-start-4 p-[1px]">
            <ChessPiece type="q" color="w" themeOverride={theme.pieceTheme} />
          </div>
          <div className="col-start-3 row-start-4 p-[1px]">
            <ChessPiece type="k" color="w" themeOverride={theme.pieceTheme} />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Visual 25-tile gallery selector mirroring the 5x5 reference grid,
 * showing live board textures, frames, and matching piece styles for every theme.
 */
export function BoardThemePicker({ compact = false, onSelect }: BoardThemePickerProps) {
  const { themeId, setThemeId } = useBoardTheme();

  const handleChoose = (id: BoardThemeId) => {
    setThemeId(id);
    onSelect?.(id);
  };

  if (compact) {
    return (
      <div
        className="dark-scroll max-h-[360px] overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-3 gap-2"
        role="radiogroup"
        aria-label="25 Brett-Designs wählen"
        data-testid="board-theme-picker"
      >
        {BOARD_THEMES.map((t) => {
          const active = t.id === themeId;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`theme-option-${t.id}`}
              onClick={() => handleChoose(t.id)}
              className={`flex items-center gap-2 rounded-xl border p-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                active
                  ? 'border-cyan-400/75 bg-cyan-500/15 text-[#F6F8FC] shadow-[0_0_16px_rgba(34,211,238,0.22)]'
                  : 'border-white/[0.08] bg-white/[0.03] text-[#C8D1E2] hover:border-white/25 hover:bg-white/[0.06] hover:text-[#F6F8FC]'
              }`}
            >
              <div className="w-11 shrink-0">
                <MiniBoardPreview theme={t} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold leading-tight truncate">
                  {t.number}. {t.name}
                </div>
                <div className="text-[10px] text-[#8F99B0] truncate mt-0.5">
                  {t.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3"
      role="radiogroup"
      aria-label="25 Brett-Designs wählen"
      data-testid="board-theme-picker"
    >
      {BOARD_THEMES.map((t) => {
        const active = t.id === themeId;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={active}
            data-testid={`theme-option-${t.id}`}
            onClick={() => handleChoose(t.id)}
            className={`group flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              active
                ? 'border-cyan-400/80 bg-cyan-500/15 text-[#F6F8FC] shadow-[0_0_20px_rgba(34,211,238,0.24)]'
                : 'border-white/[0.08] bg-white/[0.03] text-[#D0D8E8] hover:border-white/25 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <MiniBoardPreview theme={t} />
            <div className="min-w-0">
              <div className="text-xs font-semibold leading-snug truncate tabular-nums">
                {t.number}. {t.name}
              </div>
              <div className="text-[10px] text-[#8F99B0] truncate mt-0.5">
                {t.subtitle}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
