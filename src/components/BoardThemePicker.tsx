import { BOARD_THEMES, type BoardThemeId } from '../lib/boardThemes';
import { useBoardTheme } from '../lib/BoardThemeContext';

interface BoardThemePickerProps {
  compact?: boolean;
  onSelect?: (id: BoardThemeId) => void;
}

/**
 * Visual 2x2 swatch selector for choosing among the available chessboard designs.
 */
export function BoardThemePicker({ compact = false, onSelect }: BoardThemePickerProps) {
  const { themeId, setThemeId } = useBoardTheme();

  const handleChoose = (id: BoardThemeId) => {
    setThemeId(id);
    onSelect?.(id);
  };

  return (
    <div
      className={
        compact
          ? 'grid grid-cols-2 gap-1.5'
          : 'grid grid-cols-2 sm:grid-cols-3 gap-2.5'
      }
      role="radiogroup"
      aria-label="Brett-Design wählen"
    >
      {BOARD_THEMES.map((t) => {
        const active = t.id === themeId;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => handleChoose(t.id)}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1] ${
              active
                ? 'border-[#8B5CF6]/75 bg-gradient-to-br from-[#4285F4]/20 via-[#8B5CF6]/16 to-[#EC4899]/10 text-[#F6F8FC] shadow-[0_0_18px_rgba(99,102,241,0.22)]'
                : 'border-white/[0.08] bg-white/[0.03] text-[#C8D1E2] hover:border-white/22 hover:bg-white/[0.06] hover:text-[#F6F8FC]'
            }`}
          >
            <span
              className="grid grid-cols-2 grid-rows-2 w-7 h-7 rounded-[2px] overflow-hidden border shrink-0"
              style={{ borderColor: t.border }}
              aria-hidden="true"
            >
              <span style={{ backgroundColor: t.light }} />
              <span style={{ backgroundColor: t.dark }} />
              <span style={{ backgroundColor: t.dark }} />
              <span style={{ backgroundColor: t.light }} />
            </span>
            <span className={compact ? 'text-[11px] font-medium truncate' : 'text-xs font-medium truncate'}>
              {t.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
