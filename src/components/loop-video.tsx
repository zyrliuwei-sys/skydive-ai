import { useEffect, useRef } from 'react';

import { cn } from '@/lib/utils';

/**
 * Silent looping clip. Loads and plays only while on screen, and stays on its
 * poster for visitors who prefer reduced motion.
 */
export function LoopVideo({
  src,
  poster,
  className,
  eager,
}: {
  src: string;
  poster: string;
  className?: string;
  /** Above the fold: fetch the poster at high priority. */
  eager?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, [src]);

  return (
    <div className={cn('relative overflow-hidden', className)}>
      <img
        src={poster}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : undefined}
        className="absolute inset-0 size-full object-cover"
      />
      <video
        ref={ref}
        key={src}
        src={src}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        className="absolute inset-0 size-full object-cover"
      />
    </div>
  );
}
