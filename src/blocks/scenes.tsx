import { useState } from 'react';

import { tDynamic } from '@/core/i18n/dynamic';
import { Link } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { LoopVideo } from '@/components/loop-video';

// `cell` is the shape in the full wall: wide clips take two columns.
const SCENES = [
  {
    id: 'couple',
    clip: 'couple',
    kind: 'people',
    media: 'video',
    cell: 'tall',
  },
  { id: 'rider', clip: 'rider', kind: 'film', media: 'video', cell: 'wide' },
  { id: 'golf', clip: 'golf', kind: 'animals', media: 'video', cell: 'tall' },
  {
    id: 'detective',
    clip: 'detective',
    kind: 'film',
    media: 'video',
    cell: 'one',
  },
  { id: 'boat', clip: 'boat', kind: 'places', media: 'video', cell: 'one' },
  { id: 'paper', clip: 'paper', kind: 'art', media: 'image', cell: 'tall' },
  { id: 'globe', clip: 'globe', kind: 'art', media: 'video', cell: 'one' },
  { id: 'swamp', clip: 'swamp', kind: 'places', media: 'video', cell: 'one' },
  { id: 'glowcat', clip: 'glowcat', kind: 'art', media: 'video', cell: 'tall' },
  {
    id: 'fireworks',
    clip: 'fireworks',
    kind: 'places',
    media: 'video',
    cell: 'wide',
  },
  {
    id: 'beachwalk',
    clip: 'beachwalk',
    kind: 'people',
    media: 'video',
    cell: 'tall',
  },
  {
    id: 'aurora',
    clip: 'aurora',
    kind: 'places',
    media: 'video',
    cell: 'wide',
  },
  { id: 'castle', clip: 'castle', kind: 'film', media: 'video', cell: 'tall' },
  {
    id: 'chameleon',
    clip: 'chameleon',
    kind: 'animals',
    media: 'video',
    cell: 'one',
  },
  { id: 'pizza', clip: 'pizza', kind: 'products', media: 'video', cell: 'one' },
] as const;
const CELLS = {
  one: '',
  tall: 'sm:row-span-2',
  wide: 'sm:col-span-2',
};
const KINDS = [
  'all',
  'people',
  'film',
  'places',
  'animals',
  'art',
  'products',
] as const;

/** Ready-made setups; each opens the generator with its prompt. */
export function Scenes() {
  const [kind, setKind] = useState<(typeof KINDS)[number]>('all');

  return (
    <section
      id="scenes"
      className="bg-muted scroll-mt-16 px-4 py-20 sm:px-6 sm:py-28 min-[83rem]:px-0"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="display text-[2.75rem] sm:text-7xl">
              {m['landing.scenes.title']()}
            </h2>
            <p className="text-muted-foreground mt-4 max-w-xl text-lg">
              {m['landing.scenes.description']()}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className={cn(
                  'focus-visible:ring-ring h-11 rounded-lg px-4 font-semibold transition-colors outline-none focus-visible:ring-2',
                  kind === k
                    ? 'bg-foreground text-background'
                    : 'bg-card hover:bg-border'
                )}
              >
                {tDynamic(`landing.scenes.kind_${k}`)}
              </button>
            ))}
          </div>
        </div>
        <ul
          className={cn(
            'mt-10 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4',
            kind === 'all'
              ? 'auto-rows-[24rem] sm:auto-rows-[17rem] lg:auto-rows-[19rem]'
              : 'auto-rows-[26rem]'
          )}
        >
          {SCENES.filter((s) => kind === 'all' || s.kind === kind).map((s) => {
            const prompt = tDynamic(`landing.scenes.${s.id}.prompt`);
            return (
              <li
                key={s.id}
                className={cn(
                  kind === 'all' || s.cell === 'wide' ? CELLS[s.cell] : ''
                )}
              >
                <Link
                  href={`/create?${new URLSearchParams({ media: s.media, prompt })}`}
                  className="group text-cloud focus-visible:ring-ring relative isolate flex size-full flex-col justify-end overflow-hidden rounded-2xl outline-none focus-visible:ring-4"
                >
                  <LoopVideo
                    src={`/media/${s.clip}.mp4`}
                    poster={`/media/${s.clip}.jpg`}
                    paused={s.media === 'image'}
                    className="absolute! inset-0 -z-10"
                    mediaClassName="transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
                  />
                  <span className="bg-cloud text-ink absolute top-3 left-3 rounded-lg px-3 py-1.5 text-sm font-semibold">
                    {tDynamic(`composer.${s.media}`)}
                  </span>
                  <div className="from-ink/90 via-ink/65 bg-linear-to-t to-transparent p-5 pt-20">
                    <h3 className="text-xl font-semibold">
                      {tDynamic(`landing.scenes.${s.id}.title`)}
                    </h3>
                    {/* Always readable on touch; slides open on hover. */}
                    <div className="grid transition-[grid-template-rows] duration-300 ease-out group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr] motion-reduce:transition-none lg:grid-rows-[0fr]">
                      <div className="overflow-hidden">
                        <p className="mt-1.5 max-w-[42ch] leading-snug">
                          {prompt}
                        </p>
                        <p className="mt-2.5 font-semibold underline decoration-2 underline-offset-4">
                          {m['landing.scenes.use']()}
                        </p>
                      </div>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="text-muted-foreground mt-10 text-sm">
          {m['landing.scenes.note']()}
        </p>
      </div>
    </section>
  );
}
