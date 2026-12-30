import { useState } from 'react';

import { cn } from '@/lib/utils';

/** Two versions of one picture with a divider to drag (or move by arrow key). */
export function CompareSlider({
  before,
  after,
  alt,
  label,
  className,
}: {
  before: string;
  after: string;
  alt: string;
  /** Names the control for screen readers. */
  label: string;
  className?: string;
}) {
  const [at, setAt] = useState(50);
  const picture = 'absolute inset-0 size-full object-cover';
  return (
    <div className={cn('relative overflow-hidden select-none', className)}>
      <img src={after} alt={alt} loading="lazy" className={picture} />
      <img
        src={before}
        alt=""
        loading="lazy"
        className={picture}
        style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}
      />
      <input
        type="range"
        min={0}
        max={100}
        value={at}
        onChange={(e) => setAt(Number(e.target.value))}
        aria-label={label}
        className="peer absolute inset-0 z-10 size-full cursor-ew-resize touch-pan-y opacity-0"
      />
      <div
        aria-hidden="true"
        style={{ left: `${at}%` }}
        className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-white peer-focus-visible:[&>span]:ring-4"
      >
        <span className="bg-cloud text-ink ring-ring absolute top-1/2 left-1/2 flex size-14 -translate-1/2 items-center justify-center rounded-full shadow-lg">
          <svg viewBox="0 0 24 24" className="size-7" fill="none">
            <path
              d="M9 6l-6 6 6 6M15 6l6 6-6 6"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
    </div>
  );
}
