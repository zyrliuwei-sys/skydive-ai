import type { ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';

import { tDynamic } from '@/core/i18n/dynamic';
import { Link } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { LoopVideo } from '@/components/loop-video';

/** Each clip's wall color continues behind the words above it. */
const USERS = [
  { id: 'creators', clip: 'girl', color: '#08cacc' },
  { id: 'film', clip: 'city', color: '#2d40a9', light: true },
  { id: 'art', clip: 'paper', color: '#fec868', lower: true },
  { id: 'business', clip: 'cup', color: '#ecb185' },
];

const inset =
  'mx-[0.12em] inline-block h-[0.8em] w-[1.35em] rounded-[0.16em] align-[-0.06em]';

/** The pictures set into the headline, one per [n] marker in the message. */
const INSETS: Record<string, ReactNode> = {
  '[1]': (
    <LoopVideo
      src="/media/rider.mp4"
      poster="/media/rider.jpg"
      className={inset}
      mediaClassName="object-[62%_10%]"
    />
  ),
  '[2]': (
    <img
      src="/media/chamwide.jpg"
      alt=""
      loading="lazy"
      className={`${inset} object-cover object-[70%_40%]`}
    />
  ),
  '[3]': (
    <img
      src="/media/kitten.jpg"
      alt=""
      loading="lazy"
      className={`${inset} object-cover object-[50%_35%]`}
    />
  ),
};

/** What the product is, in plain words, and who it is for. */
export function Intro() {
  return (
    <section className="pt-24 sm:pt-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 min-[83rem]:px-0">
        <h2 className="display text-[2.75rem] leading-[1.12] sm:text-7xl sm:leading-[1.1] lg:text-[5.75rem]">
          {m['landing.intro.title']()
            .split(/(\[\d\])/)
            .map((piece, i) => (
              <span key={i}>{INSETS[piece] ?? piece}</span>
            ))}
        </h2>
        <div className="mt-10 grid gap-5 text-lg leading-relaxed sm:mt-14 lg:ml-auto lg:max-w-4xl lg:grid-cols-2 lg:gap-14">
          <p>{m['landing.intro.body']()}</p>
          <p>{m['landing.intro.body2']()}</p>
        </div>
      </div>
      <ul className="mt-16 flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto sm:mt-24 [&::-webkit-scrollbar]:hidden">
        {USERS.map(({ id, clip, color, light, lower }) => (
          <li
            key={id}
            style={{ backgroundColor: color }}
            className={cn(
              light ? 'text-cloud' : 'text-ink',
              '@container relative flex h-[36rem] w-[80vw] shrink-0 snap-center flex-col overflow-hidden transition-[flex-grow] duration-500 ease-out motion-reduce:transition-none sm:w-[44vw] lg:h-[max(42rem,16.5rem+19.5vw)] lg:w-0 lg:shrink lg:grow lg:max-[105rem]:focus-within:grow-[1.35] lg:max-[105rem]:hover:grow-[1.35]'
            )}
          >
            <div className="relative z-10 w-[80vw] px-6 pt-8 sm:w-[44vw] lg:w-[24vw] lg:px-8 lg:pt-10">
              <h3 className="poster max-w-[9ch] text-[3.25rem] xl:text-[4rem]">
                <Link
                  href={`/create?${new URLSearchParams({ media: 'video', prompt: tDynamic(`landing.intro.${id}.prompt`) })}`}
                  className="focus-visible:after:ring-ring outline-none after:absolute after:inset-0 after:h-[36rem] focus-visible:after:ring-4 focus-visible:after:ring-inset lg:after:h-[max(42rem,16.5rem+19.5vw)]"
                >
                  {tDynamic(`landing.intro.${id}.title`)}
                </Link>
              </h3>
              <p className="mt-4 max-w-[17rem] leading-relaxed font-medium">
                {tDynamic(`landing.intro.${id}.body`)}
              </p>
            </div>
            {/* The box keeps the clip's full 4:5 frame, so a wide tile crops the
                empty floor below the subject and never the subject itself. */}
            <LoopVideo
              src={`/media/${clip}.mp4`}
              poster={`/media/${clip}.jpg`}
              className={cn(
                'absolute! inset-x-0 bottom-[clamp(-18.75cqw,78%-125cqw,0px)] h-[max(78%,125cqw)] mask-[linear-gradient(to_bottom,transparent,black_22%)]',
                lower && 'translate-y-[9%]'
              )}
              mediaClassName="object-bottom"
            />
            <ArrowUpRight
              aria-hidden="true"
              className="absolute right-5 bottom-5 size-7"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
