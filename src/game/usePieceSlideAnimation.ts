import { useLayoutEffect, useRef, useState } from 'react';
import {
  computePieceSlideTransitions,
  squareToBoardGridCoords,
  type PieceSlide,
} from './pieceAnimation';

export interface ActiveBoardSlide {
  key: number;
  slides: PieceSlide[];
  durationMs: number;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Tracks FEN changes on a chessboard and runs GPU-composited sliding animations
 * for moving pieces without flickering or animating on board flips / multi-move jumps.
 */
export function usePieceSlideAnimation(
  fen: string,
  flipped: boolean,
  lastMove: { from: string; to: string } | null,
  animationDurationMs = 185
) {
  const prevFenRef = useRef<string | null>(null);
  const prevFlippedRef = useRef<boolean>(flipped);
  const seqRef = useRef(0);
  const layerRef = useRef<HTMLDivElement | null>(null);

  const [activeSlide, setActiveSlide] = useState<ActiveBoardSlide | null>(null);

  // Detect single-move FEN transitions synchronously before browser paint
  useLayoutEffect(() => {
    const prevFen = prevFenRef.current;
    const prevFlipped = prevFlippedRef.current;
    prevFenRef.current = fen;
    prevFlippedRef.current = flipped;

    if (prevFen === null || prevFen === fen || prevFlipped !== flipped) {
      if (prevFlipped !== flipped) {
        setActiveSlide(null);
      }
      return;
    }

    if (prefersReducedMotion() || animationDurationMs <= 10) {
      setActiveSlide(null);
      return;
    }

    const slides = computePieceSlideTransitions(prevFen, fen, lastMove);
    if (slides.length === 0) {
      setActiveSlide(null);
      return;
    }

    seqRef.current += 1;
    setActiveSlide({
      key: seqRef.current,
      slides,
      durationMs: animationDurationMs,
    });
  }, [fen, flipped, lastMove, animationDurationMs]);

  // Trigger Web Animations API glide on the rendered sliding elements
  useLayoutEffect(() => {
    if (!activeSlide) return;
    const container = layerRef.current;
    const key = activeSlide.key;
    const duration = activeSlide.durationMs;

    const animations: Animation[] = [];
    if (container) {
      const nodes = container.querySelectorAll<HTMLElement>('[data-slide-from]');
      nodes.forEach((el) => {
        const fromSq = el.dataset.slideFrom;
        const toSq = el.dataset.slideTo;
        if (!fromSq || !toSq) return;
        const fromCoords = squareToBoardGridCoords(fromSq, flipped);
        const toCoords = squareToBoardGridCoords(toSq, flipped);
        if (!fromCoords || !toCoords) return;

        const fromTransform = `translate3d(${fromCoords.col * 100}%, ${fromCoords.row * 100}%, 0)`;
        const toTransform = `translate3d(${toCoords.col * 100}%, ${toCoords.row * 100}%, 0)`;

        if (typeof el.animate === 'function') {
          const anim = el.animate(
            [{ transform: fromTransform }, { transform: toTransform }],
            {
              duration,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'forwards',
            }
          );
          animations.push(anim);
        } else {
          el.style.transform = toTransform;
        }
      });

      const capturedNodes = container.querySelectorAll<HTMLElement>('[data-slide-captured]');
      capturedNodes.forEach((el) => {
        if (typeof el.animate === 'function') {
          const anim = el.animate(
            [
              { opacity: 1, transform: el.style.transform || undefined },
              { opacity: 0, transform: el.style.transform || undefined },
            ],
            {
              duration: Math.max(70, Math.round(duration * 0.72)),
              easing: 'ease-out',
              fill: 'forwards',
            }
          );
          animations.push(anim);
        }
      });
    }

    const timer = window.setTimeout(() => {
      setActiveSlide((curr) => (curr?.key === key ? null : curr));
    }, duration + 16);

    return () => {
      window.clearTimeout(timer);
      animations.forEach((a) => {
        try {
          a.cancel();
        } catch {
          // ignore already finished animation
        }
      });
    };
  }, [activeSlide, flipped]);

  const hiddenDestSquares = new Set(activeSlide?.slides.map((s) => s.to) ?? []);

  return {
    layerRef,
    activeSlide,
    hiddenDestSquares,
  };
}
