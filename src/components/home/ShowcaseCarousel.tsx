import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ShowcaseCarouselProps {
  children: React.ReactNode[];
  ariaLabel: string;
}

export const ShowcaseCarousel: React.FC<ShowcaseCarouselProps> = ({ children, ariaLabel }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const didInitialCenterRef = useRef(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const dragStateRef = useRef<{ isDown: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const syncScrollMetrics = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;

    setCanScrollLeft(track.scrollLeft > 4);
    setCanScrollRight(track.scrollLeft < track.scrollWidth - track.clientWidth - 4);

    if (window.innerWidth < 768) {
      const trackCenter = track.scrollLeft + track.clientWidth / 2;
      let closestIdx = 0;
      let minDist = Infinity;

      itemRefs.current.forEach((node, idx) => {
        if (!node) return;
        const center = node.offsetLeft + node.offsetWidth / 2;
        const dist = Math.abs(center - trackCenter);
        if (dist < minDist) {
          minDist = dist;
          closestIdx = idx;
        }
      });

      setActiveIndex(closestIdx);
    }
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const raf = requestAnimationFrame(() => {
      if (
        !didInitialCenterRef.current &&
        window.innerWidth < 768 &&
        children.length >= 3 &&
        itemRefs.current[1]
      ) {
        const target = itemRefs.current[1]!;
        const centerScrollLeft = target.offsetLeft - (track.clientWidth - target.offsetWidth) / 2;
        track.scrollTo({ left: Math.max(0, centerScrollLeft), behavior: 'auto' });
        setActiveIndex(1);
        didInitialCenterRef.current = true;
      }
      syncScrollMetrics();
    });

    const handleResize = () => syncScrollMetrics();
    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', handleResize);
    };
  }, [children.length, syncScrollMetrics]);

  const scrollByStep = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    const firstCard = itemRefs.current[0];
    const step = firstCard ? firstCard.offsetWidth + 24 : Math.max(280, track.clientWidth * 0.5);
    track.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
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
    dragStateRef.current.isDown = false;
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

  return (
    <div className="relative group/carousel" role="region" aria-label={ariaLabel}>
      {/* Desktop Left Circular Arrow Button */}
      <button
        type="button"
        onClick={() => scrollByStep(-1)}
        disabled={!canScrollLeft}
        aria-label={`Previous ${ariaLabel}`}
        className={`hidden md:flex items-center justify-center absolute left-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 lg:w-11 lg:h-11 rounded-full bg-white/88 backdrop-blur-sm border transition-all duration-200 shadow-xs ${
          canScrollLeft
            ? 'border-neutral-900/75 text-neutral-900 hover:bg-neutral-950 hover:text-white hover:border-neutral-950 hover:scale-105 cursor-pointer opacity-100'
            : 'border-neutral-300/80 text-neutral-400 opacity-45 cursor-default'
        }`}
      >
        <ChevronLeft className="w-5 h-5" strokeWidth={1.65} />
      </button>

      {/* Carousel Track: mobile centered snap-peek, desktop 4-up slider */}
      <div
        ref={trackRef}
        onScroll={syncScrollMetrics}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        onClickCapture={handleClickCapture}
        className="flex items-center md:items-stretch gap-3 md:gap-6 -mx-4 sm:-mx-6 md:mx-0 px-[18vw] md:px-0 py-2 overflow-x-auto no-scrollbar snap-x snap-mandatory touch-pan-x cursor-grab active:cursor-grabbing select-none"
      >
        {children.map((child, idx) => (
          <div
            key={idx}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            className={`w-[64vw] shrink-0 snap-center md:w-[calc((100%-72px)/4)] md:snap-start transition-all duration-300 ease-out md:scale-100 md:opacity-100 ${
              activeIndex === idx ? 'scale-100 opacity-100 z-10' : 'scale-[0.88] opacity-85'
            }`}
          >
            {child}
          </div>
        ))}
      </div>

      {/* Desktop Right Circular Arrow Button */}
      <button
        type="button"
        onClick={() => scrollByStep(1)}
        disabled={!canScrollRight}
        aria-label={`Next ${ariaLabel}`}
        className={`hidden md:flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 lg:w-11 lg:h-11 rounded-full bg-white/88 backdrop-blur-sm border transition-all duration-200 shadow-xs ${
          canScrollRight
            ? 'border-neutral-900/75 text-neutral-900 hover:bg-neutral-950 hover:text-white hover:border-neutral-950 hover:scale-105 cursor-pointer opacity-100'
            : 'border-neutral-300/80 text-neutral-400 opacity-45 cursor-default'
        }`}
      >
        <ChevronRight className="w-5 h-5" strokeWidth={1.65} />
      </button>
    </div>
  );
};
