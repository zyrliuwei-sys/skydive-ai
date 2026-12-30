import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

import { tDynamic } from '@/core/i18n/dynamic';
import { Link } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { LoopVideo } from '@/components/loop-video';

/** Each part of the prompt, and the picture once that part is written. */
const PARTS = ['subject', 'motion', 'place', 'light', 'camera'];
const STEP_MS = 3800;

/**
 * One worked prompt, built up part by part: every step adds words and the
 * picture behind them changes to match. It plays by itself while on screen,
 * until the visitor picks a step or pauses it.
 */
export function PromptGuide() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [inView, setInView] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const clips = useRef<(HTMLVideoElement | null)[]>([]);
  const still = useRef(false);

  useEffect(() => {
    still.current = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still.current) setStep(PARTS.length - 1);
    else setPlaying(true);
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.35 }
    );
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !inView) return;
    const timer = setTimeout(
      () => setStep((s) => (s + 1) % PARTS.length),
      STEP_MS
    );
    return () => clearTimeout(timer);
  }, [playing, inView, step]);

  // The clips share one turntable, so the next one picks up where the last was.
  useEffect(() => {
    const clip = clips.current[step];
    if (!clip || !inView || still.current) return;
    const from = clips.current.find((c) => c && c !== clip && !c.paused);
    if (from) clip.currentTime = from.currentTime;
    clip.play().catch(() => {});
    const timer = setTimeout(() => {
      clips.current.forEach((c) => c !== clip && c?.pause());
    }, 700);
    return () => clearTimeout(timer);
  }, [step, inView]);

  const pick = (index: number) => {
    setPlaying(false);
    setStep(index);
  };

  const example = m['landing.prompt.example']();
  let index = 0;

  return (
    <section id="prompts" className="scroll-mt-16 pt-24 sm:pt-32">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-[3fr_2fr] lg:items-end lg:gap-20 min-[83rem]:px-0">
        <h2 className="display text-[2.75rem] sm:text-7xl">
          {m['landing.prompt.title']()}
        </h2>
        <p className="text-muted-foreground max-w-xl text-lg leading-relaxed">
          {m['landing.prompt.description']()}
        </p>
      </div>

      <div
        ref={stage}
        className="text-ink relative isolate mt-12 flex flex-col overflow-hidden bg-[#d0d1d4] sm:mt-16 lg:h-[min(44rem,calc(100svh-12rem))] lg:min-h-[34rem] lg:justify-center"
      >
        <div className="mx-auto w-full max-w-7xl px-4 pt-10 sm:px-6 lg:py-10 min-[83rem]:px-0">
          <p className="max-w-[19ch] text-[2rem] leading-[1.22] font-semibold tracking-tight sm:text-[2.5rem] xl:text-[3.25rem]">
            {example
              .split(/(\[[^\]]+\])/)
              .filter(Boolean)
              .map((piece, i) => {
                const part = piece.startsWith('[') ? index++ : index - 1;
                return (
                  <span
                    key={i}
                    className={cn(
                      'transition-opacity duration-500',
                      part > step && 'opacity-25'
                    )}
                  >
                    <span
                      className={cn(
                        'underline decoration-transparent decoration-[0.11em] underline-offset-[0.16em] transition-[text-decoration-color] duration-500',
                        piece.startsWith('[') &&
                          part === step &&
                          'decoration-primary'
                      )}
                    >
                      {piece.replace(/[[\]]/g, '')}
                    </span>
                  </span>
                );
              })}
          </p>
          <div className="mt-8 flex items-center gap-3">
            <Link
              href={`/create?${new URLSearchParams({ media: 'video', prompt: example.replace(/[[\]]/g, '') })}`}
              className="bg-ink text-cloud focus-visible:ring-ring inline-flex h-13 items-center rounded-lg px-7 text-lg font-semibold transition-opacity outline-none hover:opacity-85 focus-visible:ring-2"
            >
              {m['landing.prompt.cta']()}
            </Link>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={
                playing
                  ? m['landing.prompt.pause']()
                  : m['landing.prompt.play']()
              }
              className="border-ink/30 hover:bg-ink/10 focus-visible:ring-ring flex size-13 items-center justify-center rounded-lg border transition-colors outline-none focus-visible:ring-2"
            >
              {playing ? (
                <Pause className="size-5" />
              ) : (
                <Play className="size-5" />
              )}
            </button>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="relative -z-10 aspect-square w-full sm:aspect-[4/3] lg:absolute lg:inset-0 lg:aspect-auto"
        >
          {PARTS.map((part, i) => {
            const media = cn(
              'absolute inset-0 size-full object-cover object-[82%_50%] transition-opacity duration-700 lg:object-center',
              i > step && 'opacity-0'
            );
            const src = `/media/step${part}`;
            return (
              <div key={part}>
                <img
                  src={`${src}.jpg`}
                  alt=""
                  loading="lazy"
                  className={media}
                />
                {i > 0 && (
                  <video
                    ref={(el) => {
                      clips.current[i] = el;
                    }}
                    src={`${src}.mp4`}
                    muted
                    loop
                    playsInline
                    preload={inView ? 'auto' : 'none'}
                    className={media}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ol className="mx-auto grid max-w-7xl sm:px-6 lg:grid-cols-5 min-[83rem]:px-0">
        {PARTS.map((part, i) => (
          <li key={part} className="max-lg:border-b">
            <button
              type="button"
              aria-pressed={i === step}
              onClick={() => pick(i)}
              className="group focus-visible:ring-ring relative flex size-full flex-col justify-start px-4 py-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset sm:px-0 lg:py-8 lg:pr-8"
            >
              <span
                aria-hidden="true"
                className="bg-border absolute inset-x-0 top-0 h-1 overflow-hidden max-lg:hidden"
              >
                {i === step && (
                  <span
                    key={`${step}-${playing}-${inView}`}
                    style={{ animationDuration: `${STEP_MS}ms` }}
                    className={cn(
                      'bg-primary block size-full origin-left',
                      playing && inView && 'step-progress'
                    )}
                  />
                )}
              </span>
              <span
                className={cn(
                  'block text-2xl font-semibold tracking-tight transition-colors',
                  i !== step &&
                    'text-muted-foreground group-hover:text-foreground'
                )}
              >
                {tDynamic(`landing.prompt.${part}.title`)}
              </span>
              <span
                className={cn(
                  'text-muted-foreground mt-2 block leading-relaxed',
                  i !== step && 'max-lg:hidden'
                )}
              >
                {tDynamic(`landing.prompt.${part}.body`)}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 min-[83rem]:px-0">
        <div className="bg-ink text-cloud dark:bg-secondary grid overflow-hidden rounded-2xl md:grid-cols-2">
          <div className="flex flex-col justify-center p-7 sm:p-12 lg:p-16">
            <h3 className="poster text-6xl sm:text-7xl lg:text-8xl">
              {m['landing.honest.title']()}
            </h3>
            <p className="text-cloud/80 mt-6 max-w-lg text-lg leading-relaxed">
              {m['landing.honest.body']()}
            </p>
          </div>
          <figure className="relative">
            <LoopVideo
              src="/media/kitten.mp4"
              poster="/media/kitten.jpg"
              className="h-full min-h-96"
            />
            <figcaption className="bg-cloud text-ink absolute bottom-5 left-5 rounded-md px-3 py-1.5 font-semibold">
              {m['landing.honest.tag']()}
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
