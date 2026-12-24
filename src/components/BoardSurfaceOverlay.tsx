import { useId } from 'react';
import type { BoardSurfaceEffect, BoardTheme } from '../lib/boardThemes';

interface BoardSurfaceOverlayProps {
  theme: BoardTheme;
  compact?: boolean;
}

/**
 * Pure-CSS & inline-SVG board texture, pattern, and special Xiangqi line overlay.
 * Renders cleanly above square colors and beneath chess pieces (pointer-events-none).
 */
export function BoardSurfaceOverlay({ theme, compact = false }: BoardSurfaceOverlayProps) {
  const uid = useId().replace(/:/g, '');
  const effect: BoardSurfaceEffect = theme.surfaceEffect;

  if (effect === 'matte') {
    return null;
  }

  if (effect === 'wood') {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        aria-hidden="true"
        style={{
          backgroundImage: `
            repeating-linear-gradient(
              6deg,
              rgba(255, 232, 195, 0.045) 0px,
              rgba(255, 232, 195, 0.045) 2px,
              transparent 2px,
              transparent 8px
            ),
            repeating-linear-gradient(
              -3deg,
              rgba(35, 16, 4, 0.08) 0px,
              rgba(35, 16, 4, 0.08) 1px,
              transparent 1px,
              transparent 11px
            )
          `,
          boxShadow: 'inset 0 0 26px rgba(24, 10, 2, 0.25)',
        }}
      />
    );
  }

  if (effect === 'neon-grid') {
    const cells = compact ? 4 : 8;
    const step = 100 / cells;
    return (
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 w-full h-full z-[3]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`ng-${uid}`} cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="rgba(56,189,248,0.18)" />
            <stop offset="100%" stopColor="rgba(8,18,38,0.1)" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="100" height="100" fill={`url(#ng-${uid})`} />
        {Array.from({ length: cells - 1 }).map((_, idx) => {
          const pos = (idx + 1) * step;
          return (
            <g key={idx}>
              <line
                x1={pos}
                y1="0"
                x2={pos}
                y2="100"
                stroke="rgba(56, 189, 248, 0.42)"
                strokeWidth={compact ? '0.9' : '0.36'}
              />
              <line
                x1="0"
                y1={pos}
                x2="100"
                y2={pos}
                stroke="rgba(56, 189, 248, 0.42)"
                strokeWidth={compact ? '0.9' : '0.36'}
              />
            </g>
          );
        })}
        <rect
          x="0.4"
          y="0.4"
          width="99.2"
          height="99.2"
          fill="none"
          stroke="rgba(56, 189, 248, 0.65)"
          strokeWidth={compact ? '1.3' : '0.6'}
        />
      </svg>
    );
  }

  if (effect === 'marble') {
    return (
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 w-full h-full z-[2] opacity-50"
        aria-hidden="true"
      >
        <path
          d="M-5 18 Q22 10 38 28 T82 36 T108 24"
          fill="none"
          stroke="rgba(100,116,139,0.28)"
          strokeWidth="0.6"
        />
        <path
          d="M-4 64 Q28 48 46 66 T90 74 T106 58"
          fill="none"
          stroke="rgba(71,85,105,0.26)"
          strokeWidth="0.7"
        />
        <path
          d="M12 -4 Q30 34 20 68 T46 105"
          fill="none"
          stroke="rgba(148,163,184,0.32)"
          strokeWidth="0.5"
        />
        <path
          d="M68 -3 Q58 30 75 55 T62 104"
          fill="none"
          stroke="rgba(100,116,139,0.24)"
          strokeWidth="0.55"
        />
      </svg>
    );
  }

  if (effect === 'stone') {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        aria-hidden="true"
        style={{
          backgroundImage: `
            radial-gradient(rgba(255,255,255,0.14) 0.7px, transparent 0.7px),
            radial-gradient(rgba(0,0,0,0.22) 0.9px, transparent 0.9px)
          `,
          backgroundSize: compact ? '6px 6px, 9px 9px' : '9px 9px, 13px 13px',
          backgroundPosition: '0 0, 4px 5px',
          boxShadow: 'inset 0 0 22px rgba(0, 0, 0, 0.22)',
        }}
      />
    );
  }

  if (effect === 'parchment') {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        aria-hidden="true"
        style={{
          backgroundImage: `
            radial-gradient(circle at 50% 50%, transparent 56%, rgba(82, 52, 21, 0.24) 100%),
            radial-gradient(rgba(102, 70, 32, 0.14) 1px, transparent 1px)
          `,
          backgroundSize: compact ? '100% 100%, 7px 7px' : '100% 100%, 11px 11px',
          boxShadow: 'inset 0 0 18px rgba(72, 43, 14, 0.28)',
        }}
      />
    );
  }

  if (effect === 'cosmic') {
    return (
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 w-full h-full z-[2]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`cos-${uid}`} cx="55%" cy="42%" r="58%">
            <stop offset="0%" stopColor="rgba(168,85,247,0.22)" />
            <stop offset="60%" stopColor="rgba(56,189,248,0.08)" />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="100" height="100" fill={`url(#cos-${uid})`} />
        {[
          [9, 14, 0.55],
          [22, 8, 0.45],
          [34, 24, 0.65],
          [48, 12, 0.4],
          [67, 19, 0.7],
          [85, 11, 0.5],
          [14, 41, 0.6],
          [39, 46, 0.5],
          [61, 38, 0.75],
          [78, 52, 0.45],
          [91, 36, 0.6],
          [18, 68, 0.55],
          [31, 82, 0.7],
          [53, 64, 0.6],
          [72, 79, 0.55],
          [88, 72, 0.7],
          [44, 91, 0.5],
          [12, 90, 0.45],
        ].map(([cx, cy, r], i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={compact ? r * 1.45 : r}
            fill={i % 3 === 0 ? '#67E8F9' : '#F3E8FF'}
            opacity={i % 2 === 0 ? 0.75 : 0.48}
          />
        ))}
      </svg>
    );
  }

  if (effect === 'brushed-metal') {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        aria-hidden="true"
        style={{
          backgroundImage: `
            linear-gradient(
              135deg,
              rgba(255, 255, 255, 0.22) 0%,
              rgba(255, 255, 255, 0.02) 38%,
              rgba(15, 23, 42, 0.14) 54%,
              rgba(255, 255, 255, 0.24) 74%,
              rgba(15, 23, 42, 0.1) 100%
            ),
            repeating-linear-gradient(
              0deg,
              rgba(255, 255, 255, 0.035) 0px,
              rgba(255, 255, 255, 0.035) 1px,
              transparent 1px,
              transparent 3px
            )
          `,
        }}
      />
    );
  }

  if (effect === 'frost') {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        aria-hidden="true"
        style={{
          backgroundImage: `
            radial-gradient(circle at 22% 24%, rgba(255,255,255,0.28) 0%, transparent 45%),
            radial-gradient(circle at 78% 72%, rgba(255,255,255,0.22) 0%, transparent 48%),
            linear-gradient(125deg, rgba(255,255,255,0.14) 0%, transparent 45%, rgba(186,230,253,0.18) 100%)
          `,
          boxShadow: 'inset 0 0 24px rgba(224, 242, 254, 0.3)',
        }}
      />
    );
  }

  if (effect === 'meadow') {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        aria-hidden="true"
        style={{
          backgroundImage: `
            radial-gradient(circle at 50% 28%, rgba(254, 243, 199, 0.18) 0%, transparent 56%),
            linear-gradient(180deg, rgba(255,255,255,0.06) 0%, transparent 55%, rgba(12, 36, 16, 0.24) 100%)
          `,
        }}
      />
    );
  }

  if (effect === 'copper-sheen') {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        aria-hidden="true"
        style={{
          backgroundImage: `
            linear-gradient(
              130deg,
              rgba(251, 207, 152, 0.22) 0%,
              rgba(38, 18, 6, 0.16) 44%,
              rgba(245, 190, 128, 0.26) 62%,
              rgba(28, 13, 4, 0.22) 100%
            ),
            repeating-linear-gradient(
              45deg,
              rgba(255, 224, 185, 0.03) 0px,
              rgba(255, 224, 185, 0.03) 1px,
              transparent 1px,
              transparent 4px
            )
          `,
        }}
      />
    );
  }

  if (effect === 'hex-cyber') {
    return (
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 w-full h-full z-[3]"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={`hex-${uid}`}
            width="14"
            height="12.12"
            patternUnits="userSpaceOnUse"
          >
            <polygon
              points="7,0.4 13.6,3.4 13.6,8.7 7,11.7 0.4,8.7 0.4,3.4"
              fill="none"
              stroke="rgba(34, 211, 238, 0.26)"
              strokeWidth={compact ? '0.9' : '0.45'}
            />
          </pattern>
          <radialGradient id={`hexg-${uid}`} cx="50%" cy="50%" r="48%">
            <stop offset="0%" stopColor="rgba(34, 211, 238, 0.28)" />
            <stop offset="100%" stopColor="rgba(6, 32, 40, 0)" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="100" height="100" fill={`url(#hex-${uid})`} />
        <rect x="0" y="0" width="100" height="100" fill={`url(#hexg-${uid})`} />
        {/* Signature bright center hexagon accent from reference tile #23 */}
        <polygon
          points="50,41 58,45.5 58,54.5 50,59 42,54.5 42,45.5"
          fill="rgba(34, 211, 238, 0.14)"
          stroke="rgba(103, 245, 249, 0.78)"
          strokeWidth={compact ? '1.35' : '0.7'}
        />
      </svg>
    );
  }

  if (effect === 'xiangqi') {
    if (compact) {
      return (
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 w-full h-full z-[3]"
          aria-hidden="true"
        >
          <rect x="6" y="6" width="88" height="88" fill="none" stroke="#6E3F17" strokeWidth="2.2" />
          {[25, 50, 75].map((p) => (
            <g key={p}>
              <line x1={p} y1="6" x2={p} y2="44" stroke="#6E3F17" strokeWidth="1.2" />
              <line x1={p} y1="56" x2={p} y2="94" stroke="#6E3F17" strokeWidth="1.2" />
              <line x1="6" y1={p} x2="94" y2={p} stroke="#6E3F17" strokeWidth="1.2" />
            </g>
          ))}
          <line x1="6" y1="44" x2="94" y2="44" stroke="#6E3F17" strokeWidth="1.4" />
          <line x1="6" y1="56" x2="94" y2="56" stroke="#6E3F17" strokeWidth="1.4" />
          <line x1="36" y1="6" x2="64" y2="30" stroke="#7A4519" strokeWidth="1.3" />
          <line x1="64" y1="6" x2="36" y2="30" stroke="#7A4519" strokeWidth="1.3" />
          <line x1="36" y1="70" x2="64" y2="94" stroke="#7A4519" strokeWidth="1.3" />
          <line x1="64" y1="70" x2="36" y2="94" stroke="#7A4519" strokeWidth="1.3" />
        </svg>
      );
    }

    // Full 8x8 Xiangqi-styled board grid with central Chu-Han river & top/bottom Palace X-diagonals
    const centers = [6.25, 18.75, 31.25, 43.75, 56.25, 68.75, 81.25, 93.75];
    return (
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 w-full h-full z-[3]"
        aria-hidden="true"
      >
        {/* Subtle wood grain shading */}
        <rect
          x="0"
          y="0"
          width="100"
          height="100"
          fill="none"
          stroke="rgba(91, 49, 14, 0.35)"
          strokeWidth="0.8"
        />
        {/* Horizontal rank lines through square centers */}
        {centers.map((y, idx) => (
          <line
            key={`h-${idx}`}
            x1="6.25"
            y1={y}
            x2="93.75"
            y2={y}
            stroke="rgba(92, 48, 12, 0.55)"
            strokeWidth="0.4"
          />
        ))}
        {/* Vertical file lines split cleanly across the central river */}
        {centers.map((x, idx) => {
          const isOuter = idx === 0 || idx === 7;
          if (isOuter) {
            return (
              <line
                key={`v-${idx}`}
                x1={x}
                y1="6.25"
                x2={x}
                y2="93.75"
                stroke="rgba(92, 48, 12, 0.62)"
                strokeWidth="0.45"
              />
            );
          }
          return (
            <g key={`v-${idx}`}>
              <line
                x1={x}
                y1="6.25"
                x2={x}
                y2="43.75"
                stroke="rgba(92, 48, 12, 0.55)"
                strokeWidth="0.4"
              />
              <line
                x1={x}
                y1="56.25"
                x2={x}
                y2="93.75"
                stroke="rgba(92, 48, 12, 0.55)"
                strokeWidth="0.4"
              />
            </g>
          );
        })}
        {/* Top & Bottom Palace (九宮) diagonal crosses centered symmetrically over c-f */}
        <line
          x1="31.25"
          y1="6.25"
          x2="68.75"
          y2="31.25"
          stroke="rgba(122, 46, 18, 0.52)"
          strokeWidth="0.42"
        />
        <line
          x1="68.75"
          y1="6.25"
          x2="31.25"
          y2="31.25"
          stroke="rgba(122, 46, 18, 0.52)"
          strokeWidth="0.42"
        />
        <line
          x1="31.25"
          y1="68.75"
          x2="68.75"
          y2="93.75"
          stroke="rgba(122, 46, 18, 0.52)"
          strokeWidth="0.42"
        />
        <line
          x1="68.75"
          y1="68.75"
          x2="31.25"
          y2="93.75"
          stroke="rgba(122, 46, 18, 0.52)"
          strokeWidth="0.42"
        />
        {/* Subtle Chu-Han River label band between ranks 4 and 5 */}
        <rect
          x="6.45"
          y="44.2"
          width="87.1"
          height="11.6"
          fill="rgba(215, 169, 107, 0.34)"
        />
        <text
          x="29"
          y="51.7"
          textAnchor="middle"
          fontSize="4.6"
          fontWeight="700"
          fill="rgba(110, 52, 16, 0.52)"
          fontFamily="serif"
        >
          楚 河
        </text>
        <text
          x="71"
          y="51.7"
          textAnchor="middle"
          fontSize="4.6"
          fontWeight="700"
          fill="rgba(110, 52, 16, 0.52)"
          fontFamily="serif"
        >
          漢 界
        </text>
      </svg>
    );
  }

  if (effect === 'diagonal-flare') {
    return (
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 w-full h-full z-[2]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`df-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.14)" />
            <stop offset="44%" stopColor="rgba(255,255,255,0)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.22)" />
            <stop offset="56%" stopColor="rgba(255,255,255,0)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.12)" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="100" height="100" fill={`url(#df-${uid})`} />
        {/* Crisp four-point diagonal light sparkle from tile #25 */}
        <path
          d="M50 37 L53.5 46.5 L63 50 L53.5 53.5 L50 63 L46.5 53.5 L37 50 L46.5 46.5 Z"
          fill="rgba(255, 255, 255, 0.24)"
        />
      </svg>
    );
  }

  return null;
}
