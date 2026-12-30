import type { ReactNode } from 'react';

import { Link } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';
import { LoopVideo } from '@/components/loop-video';

/**
 * A full-width ad: one product clip, one poster line, one action. On phones
 * the words come first and the product fills the width below them.
 */
export function AdBand({
  id,
  clip,
  alt,
  color,
  light,
  scrim,
  title,
  body,
  cta,
  href,
  mediaClassName,
}: {
  id?: string;
  /** File name under /media, without extension. */
  clip: string;
  alt: string;
  /** The wall color of the clip, shown behind the words on small screens. */
  color: string;
  /** Light text, for dark clips. */
  light?: boolean;
  /** Darken the side with the words, for busy footage. */
  scrim?: boolean;
  title: string;
  body: ReactNode;
  cta: string;
  href: string;
  /** Position of the picture, e.g. to keep the product in a square crop. */
  mediaClassName?: string;
}) {
  return (
    <section
      id={id}
      style={{ backgroundColor: color }}
      className={cn(
        'relative isolate flex scroll-mt-16 flex-col overflow-hidden lg:min-h-[min(100svh,54rem)] lg:justify-center',
        light ? 'text-cloud' : 'text-ink'
      )}
    >
      <div className="mx-auto w-full max-w-7xl px-4 pt-16 sm:px-6 lg:py-20 min-[83rem]:px-0">
        <h2 className="poster max-w-[8ch] text-[4.75rem] sm:text-[6.5rem] lg:text-[8.5rem]">
          {title}
        </h2>
        <p className="mt-6 max-w-[25rem] text-lg leading-relaxed font-medium lg:mt-10">
          {body}
        </p>
        <Link
          href={href}
          className={cn(
            'focus-visible:ring-ring mt-7 inline-flex h-13 items-center rounded-lg px-7 text-lg font-semibold transition-opacity outline-none hover:opacity-85 focus-visible:ring-2',
            light ? 'bg-cloud text-ink' : 'bg-ink text-cloud'
          )}
        >
          {cta}
        </Link>
      </div>
      {scrim && (
        <div
          aria-hidden="true"
          className="from-ink/90 via-ink/60 absolute inset-y-0 left-0 -z-[5] w-3/4 bg-linear-to-r to-transparent max-lg:hidden"
        />
      )}
      <LoopVideo
        src={`/media/${clip}.mp4`}
        poster={`/media/${clip}.jpg`}
        alt={alt}
        className={cn(
          '-z-10 aspect-square sm:aspect-[4/3] lg:absolute! lg:inset-0 lg:aspect-auto lg:mask-none',
          scrim
            ? 'max-lg:mt-10'
            : 'mask-[linear-gradient(to_bottom,transparent,black_6rem)]'
        )}
        mediaClassName={cn('lg:object-center', mediaClassName)}
      />
    </section>
  );
}
