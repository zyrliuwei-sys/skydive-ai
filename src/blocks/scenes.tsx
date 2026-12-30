import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { tDynamic } from '@/core/i18n/dynamic';
import { Link } from '@/core/i18n/navigation';
import { m } from '@/paraglide/messages.js';
import { LoopVideo } from '@/components/loop-video';

const SCENES = ['dunes', 'city', 'sea', 'chrome', 'peaks', 'paper', 'deep'];

/** A rail of example scenes; each opens the composer with its prompt. */
export function Scenes() {
  const railRef = useRef<HTMLUListElement>(null);
  const scroll = (direction: 1 | -1) =>
    railRef.current?.scrollBy({
      left: direction * railRef.current.clientWidth * 0.8,
      behavior: 'smooth',
    });
  const arrow =
    'focus-visible:ring-ring flex h-11 w-12 -skew-x-12 items-center justify-center rounded-sm bg-white/12 outline-none transition-colors hover:bg-white/20 focus-visible:ring-2 [&_svg]:skew-x-12';

  return (
    <section
      id="scenes"
      className="scroll-mt-10 pt-10 pb-8 sm:scroll-mt-4 sm:pt-14 sm:pb-10"
    >
      <div className="mx-auto flex max-w-[90rem] items-end justify-between gap-6 px-4 sm:px-6">
        <div>
          <h2 className="display text-3xl sm:text-4xl">
            {m['landing.scenes.title']()}
          </h2>
          <p className="text-muted-foreground mt-2">
            {m['landing.scenes.description']()}
          </p>
        </div>
        <div className="hidden gap-1 pr-2 sm:flex">
          <button
            type="button"
            className={arrow}
            aria-label={m['landing.scenes.previous']()}
            onClick={() => scroll(-1)}
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            className={arrow}
            aria-label={m['landing.scenes.next']()}
            onClick={() => scroll(1)}
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
      </div>
      <ul
        ref={railRef}
        className="mt-7 flex snap-x scroll-px-4 [scrollbar-width:none] gap-4 overflow-x-auto px-4 sm:scroll-px-6 sm:px-6 min-[90rem]:scroll-px-[calc((100vw-90rem)/2+1.5rem)] min-[90rem]:px-[calc((100vw-90rem)/2+1.5rem)]"
      >
        {SCENES.map((id) => {
          const prompt = tDynamic(`landing.scenes.${id}.prompt`);
          return (
            <li key={id} className="w-64 shrink-0 snap-start sm:w-76">
              <Link
                href={`/create?${new URLSearchParams({ media: 'video', prompt })}`}
                className="group focus-visible:ring-ring block rounded-2xl outline-none focus-visible:ring-2"
              >
                <LoopVideo
                  src={`/media/${id}.mp4`}
                  poster={`/media/${id}.jpg`}
                  className="aspect-4/5 rounded-2xl"
                />
                <h3 className="mt-4 text-lg font-semibold underline-offset-4 group-hover:underline">
                  {tDynamic(`landing.scenes.${id}.title`)}
                </h3>
                <p className="text-muted-foreground mt-1 line-clamp-2 text-sm leading-relaxed">
                  {prompt}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="text-muted-foreground mx-auto mt-6 max-w-[90rem] px-4 text-sm sm:px-6">
        {m['landing.scenes.note']()}
      </p>
    </section>
  );
}
