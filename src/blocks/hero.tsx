import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

import { tDynamic } from '@/core/i18n/dynamic';
import { useRouter } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { Composer } from '@/blocks/composer';
import { LoopVideo } from '@/components/loop-video';

// `wide` clips are 16:9, the rest 4:5.
const ROWS: { clip: string; wide?: boolean }[][] = [
  [
    { clip: 'dinner' },
    { clip: 'aurora', wide: true },
    { clip: 'face' },
    { clip: 'catsuit' },
    { clip: 'camels', wide: true },
    { clip: 'couple' },
    { clip: 'castle' },
    { clip: 'drummer', wide: true },
    { clip: 'detective' },
    { clip: 'golf' },
  ],
  [
    { clip: 'swamp' },
    { clip: 'chameleon', wide: true },
    { clip: 'beachwalk' },
    { clip: 'snowcats' },
    { clip: 'fireworks', wide: true },
    { clip: 'boat' },
    { clip: 'glowcat' },
    { clip: 'pizza', wide: true },
    { clip: 'globe' },
    { clip: 'chihuahua' },
    { clip: 'sunflowers', wide: true },
  ],
];

/** Prompt box, then two drifting rows of clips that load their own prompt. */
export function Hero() {
  const router = useRouter();
  const composer = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<{ clip: string; n: number }>();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!picked) return;
    const box = composer.current;
    box?.querySelector('textarea')?.focus({ preventScroll: true });
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box?.scrollIntoView({
      block: 'center',
      behavior: still ? 'auto' : 'smooth',
    });
  }, [picked]);

  return (
    <section className="bg-muted overflow-hidden pt-8 sm:pt-14">
      <div className="mx-auto flex max-w-5xl flex-col items-center px-4 text-center sm:px-6">
        <h1 className="display mx-auto max-w-[62rem] text-[2.6rem] leading-[1.02] sm:text-6xl lg:text-[4.75rem]">
          {m['landing.hero.headline']()}
        </h1>
        <p className="text-muted-foreground mt-5 max-w-[46ch] text-lg text-pretty sm:text-xl">
          {m['landing.hero.subheadline']()}
        </p>
        <div ref={composer} className="mt-8 w-full max-w-[57rem] sm:mt-9">
          <Composer
            key={picked?.n}
            initialPrompt={
              picked && tDynamic(`landing.scenes.${picked.clip}.prompt`)
            }
            onCreated={() => router.push('/create')}
          />
        </div>
      </div>
      <div className="mt-10 space-y-3 sm:mt-14 sm:space-y-4">
        {ROWS.map((row, r) => (
          <div key={r} className="drift" data-paused={paused || undefined}>
            <div className={cn('drift-track', r === 1 && 'drift-back')}>
              {/* The second copy only closes the loop. */}
              {[0, 1].map((copy) => (
                <ul key={copy} inert={copy === 1} aria-hidden={copy === 1}>
                  {row.map(({ clip, wide }, i) => (
                    <li
                      key={clip}
                      className={cn(
                        'group text-cloud relative h-60 shrink-0 overflow-hidden rounded-2xl sm:h-80',
                        wide ? 'aspect-video' : 'aspect-4/5'
                      )}
                    >
                      <LoopVideo
                        eager={copy === 0 && i < 4}
                        src={`/media/${clip}.mp4`}
                        poster={`/media/${clip}.jpg`}
                        className="absolute! inset-0"
                      />
                      <div className="from-ink/90 via-ink/65 absolute inset-x-0 bottom-0 bg-linear-to-t to-transparent p-4 pt-16 opacity-0 transition-opacity duration-300 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:pt-12 pointer-coarse:opacity-100">
                        <p className="line-clamp-4 text-[0.9375rem] leading-snug pointer-coarse:hidden">
                          {tDynamic(`landing.scenes.${clip}.prompt`)}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setPicked((p) => ({ clip, n: (p?.n ?? 0) + 1 }))
                          }
                          className="focus-visible:after:ring-ring mt-2 text-left font-semibold underline decoration-2 underline-offset-4 outline-none after:absolute after:inset-0 after:cursor-pointer focus-visible:after:ring-4 focus-visible:after:ring-inset"
                        >
                          {m['landing.hero.use']()}
                          <span className="sr-only">
                            : {tDynamic(`landing.scenes.${clip}.title`)}
                          </span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-4 px-4 py-6">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={
            paused ? m['landing.hero.play']() : m['landing.hero.pause']()
          }
          className="bg-card hover:bg-border focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2 motion-reduce:hidden"
        >
          {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
        </button>
        <p className="text-muted-foreground text-sm text-pretty">
          {m['landing.hero.note']()}
        </p>
      </div>
    </section>
  );
}
