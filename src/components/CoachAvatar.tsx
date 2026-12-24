import type { CoachPersonaId } from '../analysis/coachInsights';

interface CoachAvatarProps {
  persona: CoachPersonaId;
  tone?: 'highlight' | 'error' | 'neutral';
  size?: 'sm' | 'md';
}

/**
 * Crisp inline SVG Coach portraits styled cleanly without external image requests.
 */
export function CoachAvatar({
  persona,
  tone = 'neutral',
  size = 'md',
}: CoachAvatarProps) {
  const dim = size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';
  const ring =
    tone === 'highlight'
      ? 'border-emerald-400/60 bg-gradient-to-br from-emerald-500/20 to-cyan-500/20'
      : tone === 'error'
      ? 'border-rose-400/60 bg-gradient-to-br from-rose-500/20 to-amber-500/15'
      : 'border-indigo-400/45 bg-gradient-to-br from-indigo-500/20 to-slate-800/80';

  return (
    <div
      className={`${dim} ${ring} rounded-xl border shrink-0 overflow-hidden flex items-center justify-center shadow-md`}
      aria-hidden="true"
    >
      {persona === 'classic' && (
        <svg viewBox="0 0 48 48" className="w-full h-full">
          <circle cx="24" cy="44" r="16" fill="#2F3B52" />
          <path d="M18 33l6 7 6-7" fill="#E2E8F0" />
          <path d="M23 36l1 6 1-6" fill="#38BDF8" />
          <circle cx="24" cy="20" r="10.5" fill="#F2C8A2" />
          <path d="M13.5 19c0-6.5 4.8-11 10.5-11s10.5 4.5 10.5 11c-2.2-2.8-5.5-4-10.5-4s-8.3 1.2-10.5 4z" fill="#4B5563" />
          <rect x="16" y="18" width="6.5" height="4.5" rx="1.5" fill="none" stroke="#1E293B" strokeWidth="1.4" />
          <rect x="25.5" y="18" width="6.5" height="4.5" rx="1.5" fill="none" stroke="#1E293B" strokeWidth="1.4" />
          <line x1="22.5" y1="20" x2="25.5" y2="20" stroke="#1E293B" strokeWidth="1.4" />
          <circle cx="19.3" cy="20.2" r="1" fill="#1E293B" />
          <circle cx="28.7" cy="20.2" r="1" fill="#1E293B" />
          <path d="M20 25.2c2.2 1.6 5.8 1.6 8 0" fill="none" stroke="#7C4D36" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )}

      {persona === 'tactician' && (
        <svg viewBox="0 0 48 48" className="w-full h-full">
          <circle cx="24" cy="44" r="16" fill="#312E59" />
          <path d="M13 21c0-8 4.8-13 11-13s11 5 11 13v8c-2-2-3.5-4-3.5-8-2.5 1.8-6.5 2.5-11 2.2-.5 3.5-2 5.8-7.5 6.8z" fill="#27272A" />
          <circle cx="24" cy="20.5" r="9.8" fill="#F5CFB0" />
          <path d="M14 19c2.5-4 6-6 10-6s7.5 2 10 6c-3-1.5-6.5-2.2-10-2.2S17 17.5 14 19z" fill="#27272A" />
          <circle cx="20" cy="20.5" r="1.2" fill="#1E293B" />
          <circle cx="28" cy="20.5" r="1.2" fill="#1E293B" />
          <path d="M20.5 25c2.2 1.7 5 1.7 7 0" fill="none" stroke="#9A4F41" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="34" cy="14" r="3" fill="#22D3EE" opacity="0.85" />
        </svg>
      )}

      {persona === 'professor' && (
        <svg viewBox="0 0 48 48" className="w-full h-full">
          <circle cx="24" cy="44" r="16" fill="#1E3A3A" />
          <path d="M17 34l7 7 7-7" fill="#F1F5F9" />
          <circle cx="24" cy="20.5" r="10.2" fill="#ECC19B" />
          <path d="M13.5 18.5c.8-5.5 4.8-9 10.5-9s9.7 3.5 10.5 9c-2.5-2-5.8-2.8-10.5-2.8s-8 .8-10.5 2.8z" fill="#CBD5E1" />
          <path d="M17 26.5c2.5 3.5 11.5 3.5 14 0-1.8 4.2-4.5 6-7 6s-5.2-1.8-7-6z" fill="#CBD5E1" />
          <circle cx="20" cy="20" r="1.2" fill="#1E293B" />
          <circle cx="28" cy="20" r="1.2" fill="#1E293B" />
          <path d="M21 24.8c2 1.2 4 1.2 6 0" fill="none" stroke="#644132" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}
