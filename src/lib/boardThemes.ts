export type BoardThemeId =
  | 'classic-green'
  | 'walnut'
  | 'ocean'
  | 'graphite'
  | 'cherry'
  | 'studio-rgb';

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  light: string;
  dark: string;
  lastMoveLight: string;
  lastMoveDark: string;
  selectedLight: string;
  selectedDark: string;
  coordOnLight: string;
  coordOnDark: string;
  border: string;
}

const THEME_STORAGE_KEY = 'zugcheck_board_theme';

export const BOARD_THEMES: BoardTheme[] = [
  {
    id: 'classic-green',
    name: 'Klassik-Grün',
    light: '#EEEED2',
    dark: '#769656',
    lastMoveLight: '#F6F669',
    lastMoveDark: '#BACA2B',
    selectedLight: '#F7F782',
    selectedDark: '#CBD93D',
    coordOnLight: '#769656',
    coordOnDark: '#EEEED2',
    border: 'rgba(118, 150, 86, 0.55)',
  },
  {
    id: 'walnut',
    name: 'Walnuss-Holz',
    light: '#EAD4B5',
    dark: '#9C6B43',
    lastMoveLight: '#F5DF86',
    lastMoveDark: '#C99A3B',
    selectedLight: '#F8E69A',
    selectedDark: '#D6AA49',
    coordOnLight: '#875731',
    coordOnDark: '#F2DEC3',
    border: 'rgba(156, 107, 67, 0.55)',
  },
  {
    id: 'ocean',
    name: 'Ozean-Schiefer',
    light: '#DDE6F0',
    dark: '#527394',
    lastMoveLight: '#9BD5F7',
    lastMoveDark: '#3E8EC4',
    selectedLight: '#B0E0FC',
    selectedDark: '#519ED4',
    coordOnLight: '#496887',
    coordOnDark: '#E6EEF6',
    border: 'rgba(82, 115, 148, 0.55)',
  },
  {
    id: 'graphite',
    name: 'Marmor-Graphit',
    light: '#D7DCE4',
    dark: '#4D5566',
    lastMoveLight: '#A5B4FC',
    lastMoveDark: '#5D6BCE',
    selectedLight: '#C7D2FE',
    selectedDark: '#6E7DE0',
    coordOnLight: '#454D5E',
    coordOnDark: '#E2E6EE',
    border: 'rgba(148, 163, 184, 0.45)',
  },
  {
    id: 'cherry',
    name: 'Kirschholz',
    light: '#F2DFD3',
    dark: '#9E4747',
    lastMoveLight: '#FAD39C',
    lastMoveDark: '#C97B48',
    selectedLight: '#FCE0B4',
    selectedDark: '#D98C57',
    coordOnLight: '#8C3B3B',
    coordOnDark: '#F6E8DF',
    border: 'rgba(158, 71, 71, 0.55)',
  },
  {
    id: 'studio-rgb',
    name: 'Neon-Studio',
    light: '#CBD5E1',
    dark: '#383A63',
    lastMoveLight: '#93C5FD',
    lastMoveDark: '#6366F1',
    selectedLight: '#A5F3FC',
    selectedDark: '#7C3AED',
    coordOnLight: '#33365C',
    coordOnDark: '#E2E8F0',
    border: 'rgba(139, 92, 246, 0.65)',
  },
];

export function getBoardTheme(id: string | null | undefined): BoardTheme {
  if (!id) return BOARD_THEMES[0];
  return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0];
}

export function loadSavedBoardThemeId(): BoardThemeId {
  try {
    if (typeof window === 'undefined') return 'classic-green';
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return getBoardTheme(raw).id;
  } catch {
    return 'classic-green';
  }
}

export function saveBoardThemeId(id: BoardThemeId): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
}
