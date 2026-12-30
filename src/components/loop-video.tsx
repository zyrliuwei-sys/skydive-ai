import { useEffect, useRef } from 'react';

import { cn } from '@/lib/utils';

/**
 * Silent looping clip. Loads and plays only while on screen, and stays on its
 * poster for visitors who prefer reduced motion.
 */
export function LoopVideo({
  src,
  poster,
  alt = '',
  className,
  mediaClassName,
  eager,
  paused,
}: {
  src: string;
  poster: string;
  /** Describes the picture. Leave empty when nearby text already does. */
  alt?: string;
  className?: string;
  /** Applied to the picture itself, e.g. `object-right`. */
  mediaClassName?: string;
  /** Above the fold: fetch the poster at high priority. */
  eager?: boolean;
  /** Hold still, e.g. while another clip covers this one. */
  paused?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [src, paused]);

  const media = cn('absolute inset-0 size-full object-cover', mediaClassName);
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <img
        src={poster}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : undefined}
        className={media}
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
        className={media}
      />
    </div>
  );
}
