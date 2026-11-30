import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ShowcaseCarouselProps {
  children: React.ReactNode[];
  ariaLabel: string;
}

export const ShowcaseCarousel: React.FC<ShowcaseCarouselProps> = ({ children, ariaLabel }) => {
  const items = useMemo(() => React.Children.toArray(children), [children]);
  const count = items.length;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const settleTimerRef = useRef<number | null>(null);
  const rafFocusRef = useRef<number | null>(null);
  const lastViewportWidthRef = useRef<number>(typeof window !== 'undefined' ? window.innerWidth : 0);

  const dragStateRef = useRef<{ isDown: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  // Use 5 copies for smaller product sets so rapid swipes/clicks always have ample buffer on both sides
  const copies = count <= 1 ? 1 : count <= 6 ? 5 : 3;
  const midCopyIndex = Math.floor(copies / 2);
  const anchorIndex = midCopyIndex * count;

  const replicatedItems = useMemo(() => {
    if (count <= 1) return items.map((node, idx) => ({ node, key: `single-${idx}` }));
    const result: { node: React.ReactNode; key: string }[] = [];
    for (let copy = 0; copy < copies; copy++) {
      for (let idx = 0; idx < count; idx++) {
        result.push({ node: items[idx], key: `copy-${copy}-item-${idx}` });
      }
    }
    return result;
  }, [copies, count, items]);

  const getCycleWidth = useCallback(() => {
    if (count <= 1) return 0;
    const first = itemRefs.current[0];
    const nextCycle = itemRefs.current[count];
    if (!first || !nextCycle) return 0;
    return nextCycle.offsetLeft - first.offsetLeft;
  }, [count]);

  const getAnchorScrollLeft = useCallback(() => {
    const track = trackRef.current;
    const anchorEl = itemRefs.current[anchorIndex];
    if (!track || !anchorEl) return 0;
    if (window.innerWidth < 768) {
      return anchorEl.offsetLeft - (track.clientWidth - anchorEl.offsetWidth) / 2;
    }
    return anchorEl.offsetLeft;
  }, [anchorIndex]);

  const updateMobileFocus = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;

    const isMobile = window.innerWidth < 768;
    if (!isMobile) {
      for (let i = 0; i < itemRefs.current.length; i++) {
        const el = itemRefs.current[i];
        if (!el) continue;
        if (el.style.transform) el.style.transform = '';
        if (el.style.opacity) el.style.opacity = '';
      }
      return;
    }

    const trackCenter = track.scrollLeft + track.clientWidth / 2;
    for (let i = 0; i < itemRefs.current.length; i++) {
      const el = itemRefs.current[i];
      if (!el || el.offsetWidth === 0) continue;
      const elCenter = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(trackCenter - elCenter);
      const norm = Math.min(1, dist / Math.max(1, el.offsetWidth));
      const scale = 1 - norm * 0.08;
      const opacity = 1 - norm * 0.26;
      el.style.transform = `scale(${scale.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(3);
    }
  }, []);

  const jumpWithoutSnap = useCallback((nextScrollLeft: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.scrollSnapType = 'none';
    track.scrollLeft = nextScrollLeft;
    // Force synchronous layout flush before restoring scroll-snap
    void track.offsetLeft;
    requestAnimationFrame(() => {
      if (trackRef.current) {
        trackRef.current.style.scrollSnapType = '';
      }
    });
  }, []);

  const normalizeLoopPosition = useCallback(() => {
    if (count <= 1) return;
    const track = trackRef.current;
    if (!track) return;
    const cycleWidth = getCycleWidth();
    if (cycleWidth <= 0) return;

    const anchorLeft = getAnchorScrollLeft();
    const minThreshold = anchorLeft - cycleWidth * 0.5;
    const maxThreshold = anchorLeft + cycleWidth - 4;

    let current = track.scrollLeft;
    let adjusted = false;

    while (current < minThreshold) {
      current += cycleWidth;
      adjusted = true;
    }
    while (current >= maxThreshold) {
      current -= cycleWidth;
      adjusted = true;
    }

    if (adjusted) {
      jumpWithoutSnap(current);
      updateMobileFocus();
    }
  }, [count, getAnchorScrollLeft, getCycleWidth, jumpWithoutSnap, updateMobileFocus]);

  const positionAtAnchor = useCallback(() => {
    if (count <= 1) return;
    const track = trackRef.current;
    if (!track) return;
    const anchorLeft = getAnchorScrollLeft();
    jumpWithoutSnap(anchorLeft);
    updateMobileFocus();
  }, [count, getAnchorScrollLeft, jumpWithoutSnap, updateMobileFocus]);

  useEffect(() => {
    itemRefs.current = itemRefs.current.slice(0, replicatedItems.length);
    const raf = requestAnimationFrame(() => {
      positionAtAnchor();
    });

    const handleResize = () => {
      const nextWidth = window.innerWidth;
      if (Math.abs(nextWidth - lastViewportWidthRef.current) > 2) {
        lastViewportWidthRef.current = nextWidth;
        positionAtAnchor();
      } else {
        updateMobileFocus();
      }
    };

    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(raf);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      if (rafFocusRef.current !== null) cancelAnimationFrame(rafFocusRef.current);
      window.removeEventListener('resize', handleResize);
    };
  }, [positionAtAnchor, replicatedItems.length, updateMobileFocus]);

  const scheduleSettleNormalize = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      if (!dragStateRef.current.isDown) {
        normalizeLoopPosition();
      }
    }, 150);
  }, [normalizeLoopPosition]);

  const handleScroll = () => {
    if (rafFocusRef.current !== null) {
      cancelAnimationFrame(rafFocusRef.current);
    }
    rafFocusRef.current = requestAnimationFrame(() => {
      updateMobileFocus();
    });
    scheduleSettleNormalize();
  };

  const scrollByStep = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track || count <= 1) return;

    normalizeLoopPosition();
    const firstCard = itemRefs.current[0];
    const secondCard = itemRefs.current[1];
    const step =
      firstCard && secondCard
        ? secondCard.offsetLeft - firstCard.offsetLeft
        : firstCard
          ? firstCard.offsetWidth + 24
          : 300;

    track.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (window.innerWidth < 768) return;
    const el = trackRef.current;
    if (!el) return;
    dragStateRef.current = {
      isDown: true,
      startX: e.pageX - el.offsetLeft,
      scrollLeft: el.scrollLeft,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    const state = dragStateRef.current;
    if (!el || !state.isDown) return;
    const x = e.pageX - el.offsetLeft;
    const delta = x - state.startX;
    if (Math.abs(delta) > 6) {
      state.moved = true;
    }
    if (state.moved) {
      e.preventDefault();
      el.scrollLeft = state.scrollLeft - delta * 1.15;
    }
  };

  const handleMouseUpOrLeave = () => {
    const wasDown = dragStateRef.current.isDown;
    dragStateRef.current.isDown = false;
    if (wasDown) {
      scheduleSettleNormalize();
    }
    setTimeout(() => {
      dragStateRef.current.moved = false;
    }, 50);
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragStateRef.current.moved) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  if (count === 0) return null;

  if (count === 1) {
    return (
      <div className="relative flex justify-center md:justify-start" role="region" aria-label={ariaLabel}>
        <div className="w-[66vw] max-w-[260px] md:w-[calc((100%-72px)/4)] md:max-w-none">
          {items[0]}
        </div>
      </div>
    );
  }

  return (
    <div className="relative group/carousel -mx-4 md:mx-0" role="region" aria-label={ariaLabel}>
      {/* Desktop Left Circular Arrow Button (always loops continuously) */}
      <button
        type="button"
        onClick={() => scrollByStep(-1)}
        aria-label={`Previous ${ariaLabel}`}
        className="hidden md:flex items-center justify-center absolute left-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 lg:w-11 lg:h-11 rounded-full bg-white/90 backdrop-blur-sm border border-neutral-900/75 text-neutral-900 hover:bg-neutral-950 hover:text-white hover:border-neutral-950 hover:scale-105 cursor-pointer transition-all duration-200 shadow-xs"
      >
        <ChevronLeft className="w-5 h-5" strokeWidth={1.65} />
      </button>

      {/* Infinite Loop Horizontal Slider: 1 centered card with side peeks on mobile, 4-up on desktop */}
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        onClickCapture={handleClickCapture}
        className="flex items-stretch gap-3 sm:gap-4 md:gap-6 py-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory touch-pan-x md:cursor-grab md:active:cursor-grabbing select-none"
      >
        {replicatedItems.map((item, idx) => (
          <div
            key={item.key}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            className="w-[66vw] max-w-[260px] md:w-[calc((100%-72px)/4)] md:max-w-none shrink-0 snap-center md:snap-start transition-transform duration-150 ease-out will-change-transform"
          >
            {item.node}
          </div>
        ))}
      </div>

      {/* Desktop Right Circular Arrow Button (always loops continuously) */}
      <button
        type="button"
        onClick={() => scrollByStep(1)}
        aria-label={`Next ${ariaLabel}`}
        className="hidden md:flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 lg:w-11 lg:h-11 rounded-full bg-white/90 backdrop-blur-sm border border-neutral-900/75 text-neutral-900 hover:bg-neutral-950 hover:text-white hover:border-neutral-950 hover:scale-105 cursor-pointer transition-all duration-200 shadow-xs"
      >
        <ChevronRight className="w-5 h-5" strokeWidth={1.65} />
      </button>
    </div>
  );
};
