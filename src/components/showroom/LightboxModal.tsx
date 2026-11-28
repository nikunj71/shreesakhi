'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X, Camera } from 'lucide-react';

interface LightboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  images: string[];
  title: string;
  sku: string;
  initialIndex?: number;
}

export function LightboxModal({
  isOpen,
  onClose,
  images,
  title,
  sku,
  initialIndex = 0,
}: LightboxModalProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);
  const [dragOffset, setDragOffset] = useState<number>(0);
  const [isDragging, setIsDragging] = useState(false);
  const isHorizontalSwipe = useRef(false);
  const thumbStripRef = useRef<HTMLDivElement | null>(null);

  const safeImages = images && images.length > 0
    ? images
    : ['https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?q=80&w=1200&auto=format&fit=crop'];

  // Sync index when initialIndex changes or modal opens
  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(Math.min(Math.max(0, initialIndex), safeImages.length - 1));
      setDragOffset(0);
      setIsDragging(false);
    }
  }, [isOpen, initialIndex, safeImages.length]);

  // Lock background body scroll when lightbox is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  // Smoothly scroll active thumbnail into view
  useEffect(() => {
    if (isOpen && thumbStripRef.current) {
      const activeEl = thumbStripRef.current.children[currentIndex] as HTMLElement | undefined;
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  }, [currentIndex, isOpen]);

  // Keyboard navigation (Arrow keys + Esc)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((prev) => (prev === 0 ? safeImages.length - 1 : prev - 1));
      } else if (e.key === 'ArrowRight') {
        setCurrentIndex((prev) => (prev === safeImages.length - 1 ? 0 : prev + 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, safeImages.length, onClose]);

  if (!isOpen) return null;

  const handlePrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setCurrentIndex((prev) => (prev === 0 ? safeImages.length - 1 : prev - 1));
  };

  const handleNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setCurrentIndex((prev) => (prev === safeImages.length - 1 ? 0 : prev + 1));
  };

  // Mobile Touch Swipe Handling with Smooth Physics
  const handleTouchStart = (e: React.TouchEvent) => {
    if (safeImages.length <= 1) return;
    const touch = e.touches[0];
    setTouchStartX(touch.clientX);
    setTouchStartY(touch.clientY);
    setDragOffset(0);
    setIsDragging(true);
    isHorizontalSwipe.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || touchStartX === null || touchStartY === null) return;
    const touch = e.touches[0];
    const diffX = touch.clientX - touchStartX;
    const diffY = touch.clientY - touchStartY;

    if (!isHorizontalSwipe.current) {
      if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 8) {
        isHorizontalSwipe.current = true;
      } else if (Math.abs(diffY) > 8) {
        setIsDragging(false);
        setDragOffset(0);
        return;
      }
    }

    if (isHorizontalSwipe.current) {
      setDragOffset(diffX);
    }
  };

  const handleTouchEnd = () => {
    if (!isDragging) return;

    const threshold = 35; // responsive drag threshold
    if (isHorizontalSwipe.current && Math.abs(dragOffset) > threshold) {
      if (dragOffset < -threshold) {
        // Swiped Left -> Next Image
        setCurrentIndex((prev) => (prev === safeImages.length - 1 ? 0 : prev + 1));
      } else if (dragOffset > threshold) {
        // Swiped Right -> Previous Image
        setCurrentIndex((prev) => (prev === 0 ? safeImages.length - 1 : prev - 1));
      }
    }

    setIsDragging(false);
    setDragOffset(0);
    setTouchStartX(null);
    setTouchStartY(null);
    isHorizontalSwipe.current = false;
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-xl flex flex-col justify-between p-3 sm:p-6 select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Top Header Bar */}
      <div
        className="flex items-center justify-between text-white max-w-5xl w-full mx-auto pb-3 border-b border-white/10 z-30 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 sm:gap-3 truncate pr-2">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#DFBD76] text-[#041A17] shrink-0">
            {sku}
          </span>
          <div className="truncate">
            <h3 className="font-serif font-bold text-xs sm:text-base text-white truncate max-w-[200px] sm:max-w-md">
              {title}
            </h3>
            <span className="text-[10px] sm:text-xs text-white/70 block">
              Photo {currentIndex + 1} of {safeImages.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline text-xs text-white/40">
            Swipe or use arrows • Esc to close
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-2 sm:p-2.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white transition-all border border-white/10"
            title="Close Fullscreen View"
            aria-label="Close Fullscreen View"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>
      </div>

      {/* Center Main Sliding Canvas with Touch Swipe */}
      <div
        className="relative flex-1 w-full max-w-5xl mx-auto flex items-center justify-center overflow-hidden touch-pan-y select-none py-2"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {/* Continuous Horizontal Sliding Track for Silk-Smooth Switching */}
        <div
          className="flex w-full h-full items-center"
          style={{
            transform: isDragging && dragOffset !== 0
              ? `translateX(calc(-${currentIndex * 100}% + ${dragOffset}px))`
              : `translateX(-${currentIndex * 100}%)`,
            transition: isDragging ? 'none' : 'transform 380ms cubic-bezier(0.25, 1, 0.5, 1)',
            willChange: 'transform',
          }}
        >
          {safeImages.map((img, idx) => (
            <div
              key={`lightbox-slide-${idx}`}
              className="w-full h-full flex-shrink-0 flex items-center justify-center p-2 sm:p-4"
            >
              <img
                src={img}
                alt={`${title} - Photo ${idx + 1}`}
                className="max-h-[72dvh] sm:max-h-[76dvh] max-w-full w-auto rounded-2xl object-contain shadow-2xl border border-white/15 pointer-events-none select-none"
                draggable={false}
                loading={Math.abs(idx - currentIndex) <= 1 ? 'eager' : 'lazy'}
              />
            </div>
          ))}
        </div>

        {/* Left Arrow Navigation Button */}
        {safeImages.length > 1 && (
          <button
            type="button"
            onClick={handlePrev}
            className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/75 hover:bg-[#084C42] border border-[#DFBD76]/50 text-[#DFBD76] hover:text-white flex items-center justify-center transition-all shadow-2xl backdrop-blur-md active:scale-90 z-20"
            title="Previous Photo"
            aria-label="Previous Photo"
          >
            <ChevronLeft className="w-6 h-6 sm:w-7 sm:h-7" />
          </button>
        )}

        {/* Right Arrow Navigation Button */}
        {safeImages.length > 1 && (
          <button
            type="button"
            onClick={handleNext}
            className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/75 hover:bg-[#084C42] border border-[#DFBD76]/50 text-[#DFBD76] hover:text-white flex items-center justify-center transition-all shadow-2xl backdrop-blur-md active:scale-90 z-20"
            title="Next Photo"
            aria-label="Next Photo"
          >
            <ChevronRight className="w-6 h-6 sm:w-7 sm:h-7" />
          </button>
        )}

        {/* Floating Shot Pill (Mobile Only Overlay) */}
        {safeImages.length > 1 && (
          <div className="sm:hidden absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[10px] font-bold bg-black/70 text-[#DFBD76] backdrop-blur-md border border-[#DFBD76]/30 shadow-lg flex items-center gap-1.5 z-20 pointer-events-none">
            <Camera className="w-3 h-3" />
            <span>{currentIndex + 1} / {safeImages.length}</span>
          </div>
        )}
      </div>

      {/* Bottom Thumbnail Strip with Smooth Centering */}
      {safeImages.length > 1 && (
        <div
          ref={thumbStripRef}
          className="max-w-xl mx-auto w-full flex items-center justify-center gap-2 overflow-x-auto py-2 z-30 shrink-0 scrollbar-none scroll-smooth"
          onClick={(e) => e.stopPropagation()}
        >
          {safeImages.map((img, idx) => (
            <button
              key={`thumb-${idx}`}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`w-12 h-14 sm:w-14 sm:h-16 rounded-xl overflow-hidden border-2 flex-shrink-0 transition-all duration-300 ${
                currentIndex === idx
                  ? 'border-[#DFBD76] scale-105 shadow-lg shadow-[#DFBD76]/40 opacity-100 ring-2 ring-[#DFBD76]/40'
                  : 'border-white/20 opacity-40 hover:opacity-80'
              }`}
              title={`View Photo ${idx + 1}`}
              aria-label={`View Photo ${idx + 1}`}
            >
              <img src={img} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
