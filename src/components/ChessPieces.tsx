import { useId } from 'react';
import type { PieceSymbol, Color } from 'chess.js';
import type { PieceThemePalette } from '../lib/boardThemes';
import { useBoardTheme } from '../lib/BoardThemeContext';

interface PieceProps {
  type: PieceSymbol;
  color: Color;
  className?: string;
  themeOverride?: PieceThemePalette;
}

const XIANGQI_GLYPHS: Record<PieceSymbol, { w: string; b: string }> = {
  k: { w: '帥', b: '將' },
  q: { w: '仕', b: '士' },
  b: { w: '相', b: '象' },
  n: { w: '傌', b: '馬' },
  r: { w: '俥', b: '車' },
  p: { w: '兵', b: '卒' },
};

/**
 * Crisp inline SVG chess pieces adapted dynamically to the active BoardTheme
 * (Staunton classic, neon cyber wireframe, metallic sheen, or carved Xiangqi tokens).
 */
export function ChessPiece({
  type,
  color,
  className = 'w-full h-full',
  themeOverride,
}: PieceProps) {
  const { theme } = useBoardTheme();
  const palette = themeOverride ?? theme.pieceTheme;
  const uid = useId().replace(/:/g, '');

  const isWhite = color === 'w';
  const fill = isWhite ? palette.whiteFill : palette.blackFill;
  const stroke = isWhite ? palette.whiteStroke : palette.blackStroke;
  const detail = isWhite ? palette.whiteDetail : palette.blackDetail;
  const accent = isWhite ? palette.whiteAccent : palette.blackAccent;
  const glow = isWhite ? palette.whiteGlow : palette.blackGlow;

  const labelMap: Record<PieceSymbol, { w: string; b: string }> = {
    p: { w: 'Weißer Bauer', b: 'Schwarzer Bauer' },
    n: { w: 'Weißer Springer', b: 'Schwarzer Springer' },
    b: { w: 'Weißer Läufer', b: 'Schwarzer Läufer' },
    r: { w: 'Weißer Turm', b: 'Schwarzer Turm' },
    q: { w: 'Weiße Dame', b: 'Schwarze Dame' },
    k: { w: 'Weißer König', b: 'Schwarzer König' },
  };

  if (palette.style === 'xiangqi') {
    const glyph = XIANGQI_GLYPHS[type][color];
    const outerRing = isWhite ? '#B97834' : '#21130A';
    const innerRing = stroke;
    return (
      <svg
        viewBox="0 0 45 45"
        className={`${className} select-none pointer-events-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]`}
        role="img"
        aria-label={labelMap[type][color]}
      >
        <defs>
          <radialGradient id={`xq-${uid}`} cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor={fill} />
            <stop offset="78%" stopColor={accent} />
            <stop offset="100%" stopColor={outerRing} />
          </radialGradient>
        </defs>
        <circle cx="22.5" cy="23.2" r="19.2" fill="rgba(22,12,4,0.38)" />
        <circle
          cx="22.5"
          cy="22.2"
          r="19"
          fill={`url(#xq-${uid})`}
          stroke={outerRing}
          strokeWidth="1.6"
        />
        <circle
          cx="22.5"
          cy="22.2"
          r="15.2"
          fill="none"
          stroke={innerRing}
          strokeWidth="1.25"
          opacity="0.88"
        />
        <text
          x="22.5"
          y="23.2"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="18.5"
          fontWeight="700"
          fontFamily="'Noto Serif SC', 'Songti SC', 'SimSun', serif"
          fill={detail}
        >
          {glyph}
        </text>
      </svg>
    );
  }

  const isNeon = palette.style === 'neon-wire';
  const isMetal = palette.style === 'metal';
  const fillPaint = isMetal ? `url(#met-${uid})` : fill;
  const strokeWidth = isNeon ? '1.75' : '1.5';
  const shadowStyle =
    isNeon && glow
      ? { filter: `drop-shadow(0 0 3px ${glow})` }
      : { filter: 'drop-shadow(0 1.5px 1.6px rgba(0,0,0,0.4))' };

  return (
    <svg
      viewBox="0 0 45 45"
      className={`${className} select-none pointer-events-none`}
      style={shadowStyle}
      role="img"
      aria-label={labelMap[type][color]}
    >
      {isMetal && (
        <defs>
          <linearGradient id={`met-${uid}`} x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor={fill} />
            <stop offset="55%" stopColor={fill} />
            <stop offset="100%" stopColor={accent} />
          </linearGradient>
        </defs>
      )}

      {type === 'p' && (
        <g
          fill={fillPaint}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" />
          <path d="M13 39h19" stroke={detail} strokeWidth="1.2" opacity={isNeon ? 0.85 : 0.4} />
        </g>
      )}

      {type === 'r' && (
        <g
          fill={fillPaint}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 39h27v-3H9v3z" />
          <path d="M12 36v-4h21v4H12z" />
          <path d="M11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" fill={fillPaint} />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          <path d="M14 16.5h17" fill="none" stroke={detail} strokeWidth="1.2" opacity={isNeon ? 0.9 : 0.7} />
          <path d="M14 29.5h17" fill="none" stroke={detail} strokeWidth="1.2" opacity={isNeon ? 0.9 : 0.7} />
          <path d="M12 32h21" fill="none" stroke={detail} strokeWidth="1.1" opacity={isNeon ? 0.75 : 0.5} />
        </g>
      )}

      {type === 'n' && (
        <g
          fill={fillPaint}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
          <circle cx="9.5" cy="25.5" r="0.7" fill={detail} stroke="none" />
          <path
            d="M15 15.5a.5 1.5 0 1 1-1 0 .5 1.5 0 1 1 1 0z"
            transform="rotate(30 14.5 15.5)"
            fill={detail}
            stroke="none"
          />
          {!isWhite && !isNeon && (
            <path
              d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z"
              fill={accent}
              stroke="none"
            />
          )}
        </g>
      )}

      {type === 'b' && (
        <g
          fill={fillPaint}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.5" />
          <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" fill="none" stroke={detail} strokeWidth="1.4" />
        </g>
      )}

      {type === 'q' && (
        <g
          fill={fillPaint}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="6" cy="12" r="2.2" />
          <circle cx="14" cy="9" r="2.2" />
          <circle cx="22.5" cy="8" r="2.2" />
          <circle cx="31" cy="9" r="2.2" />
          <circle cx="39" cy="12" r="2.2" />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          <path d="M11 38.5a35 35 1 0 0 23 0" fill="none" stroke={detail} strokeWidth="1.2" />
          <path d="M11 29a35 35 1 0 1 23 0" fill="none" stroke={detail} strokeWidth="1.2" />
          <path d="M12.5 31.5h20" fill="none" stroke={detail} strokeWidth="1.2" />
          <path d="M11.5 34.5a35 35 1 0 0 22 0" fill="none" stroke={detail} strokeWidth="1.2" />
        </g>
      )}

      {type === 'k' && (
        <g
          fill={fillPaint}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={isWhite || isNeon ? stroke : detail} strokeWidth="1.8" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path d="M11.5 30c5.5-3 15.5-3 21 0" fill="none" stroke={detail} strokeWidth="1.3" />
          <path d="M11.5 33.5c5.5-3 15.5-3 21 0" fill="none" stroke={detail} strokeWidth="1.3" />
          <path d="M11.5 37c5.5-3 15.5-3 21 0" fill="none" stroke={detail} strokeWidth="1.3" />
        </g>
      )}
    </svg>
  );
}
