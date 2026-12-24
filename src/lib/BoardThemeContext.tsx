import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  DEFAULT_BOARD_THEME_ID,
  getBoardTheme,
  loadSavedBoardThemeId,
  saveBoardThemeId,
  type BoardTheme,
  type BoardThemeId,
} from './boardThemes';

interface BoardThemeContextValue {
  themeId: BoardThemeId;
  theme: BoardTheme;
  setThemeId: (id: BoardThemeId) => void;
}

const BoardThemeContext = createContext<BoardThemeContextValue>({
  themeId: DEFAULT_BOARD_THEME_ID,
  theme: getBoardTheme(DEFAULT_BOARD_THEME_ID),
  setThemeId: () => undefined,
});

export function BoardThemeProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeIdState] = useState<BoardThemeId>(() => loadSavedBoardThemeId());

  const setThemeId = (nextId: BoardThemeId) => {
    setThemeIdState(nextId);
    saveBoardThemeId(nextId);
  };

  const value = useMemo<BoardThemeContextValue>(
    () => ({
      themeId,
      theme: getBoardTheme(themeId),
      setThemeId,
    }),
    [themeId]
  );

  return (
    <BoardThemeContext.Provider value={value}>
      {children}
    </BoardThemeContext.Provider>
  );
}

export function useBoardTheme(): BoardThemeContextValue {
  return useContext(BoardThemeContext);
}
