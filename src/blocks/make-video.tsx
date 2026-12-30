import { useState } from 'react';

import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { AdBand } from '@/components/ad-band';
import { LoopVideo } from '@/components/loop-video';

/** Video generation: a full-width ad, then what to know about it. */
export function MakeVideo() {
  return (
    <>
      <AdBand
        id="video"
        clip="rider"
        color="#12191c"
        light
        scrim
        mediaClassName="object-[70%_50%]"
        alt={m['landing.video.alt']()}
        title={m['landing.video.title']()}
        body={m['landing.video.lead']()}
        cta={m['landing.video.cta']()}
        href="/create?media=video"
      />
      <section className="px-4 py-16 sm:px-6 sm:py-24 min-[83rem]:px-0">
        <div className="mx-auto grid max-w-7xl gap-4 lg:grid-cols-12 lg:gap-5">
          <article className="text-cloud relative isolate flex min-h-[40rem] flex-col justify-end overflow-hidden rounded-2xl p-7 sm:min-h-[38rem] sm:p-9 lg:col-span-5 lg:row-span-2">
            <h3 className="poster text-6xl sm:text-7xl">
              {m['landing.video.text.title']()}
            </h3>
            <p className="mt-4 max-w-md text-lg leading-relaxed">
              {m['landing.video.text.body']()}
            </p>
            <LoopVideo
              src="/media/castle.mp4"
              poster="/media/castle.jpg"
              className="absolute! inset-0 -z-10"
            />
            <div
              aria-hidden="true"
              className="from-ink/95 via-ink/75 absolute inset-x-0 bottom-0 -z-[5] h-3/4 bg-linear-to-t to-transparent"
            />
          </article>
          <article className="text-ink grid overflow-hidden rounded-2xl bg-[#b8d0ea] sm:grid-cols-2 lg:col-span-7">
            <div className="p-7 sm:p-9">
              <h3 className="poster text-6xl sm:text-7xl">
                {m['landing.video.photo.title']()}
              </h3>
              <p className="mt-4 text-lg leading-relaxed">
                {m['landing.video.photo.body']()}
              </p>
            </div>
            <div className="relative min-h-96">
              <LoopVideo
                src="/media/headphones.mp4"
                poster="/media/headphones.jpg"
                className="h-full"
              />
              <figure className="absolute bottom-5 left-5 w-28 sm:w-32">
                <img
                  src="/media/headplain.jpg"
                  alt=""
                  loading="lazy"
                  className="border-cloud aspect-[4/5] w-full rounded-lg border-4 object-cover shadow-xl"
                />
                <figcaption className="mt-1.5 font-semibold">
                  {m['landing.campaign.photo']()}
                </figcaption>
              </figure>
            </div>
          </article>
          <FormatCard />
        </div>
      </section>
    </>
  );
}

const FORMATS = [
  { ratio: '9:16', frame: 'h-full w-[56.25%]' },
  { ratio: '1:1', frame: 'h-[60%] sm:h-[78%] w-[78%]' },
  { ratio: '16:9', frame: 'h-[56.25%] w-full' },
];

/** One clip reframed as the visitor switches between the three shapes. */
function FormatCard() {
  const [current, setCurrent] = useState(FORMATS[0]);
  return (
    <article className="bg-ink text-cloud dark:bg-secondary grid overflow-hidden rounded-2xl sm:grid-cols-2 lg:col-span-7">
      <div className="flex flex-col p-7 sm:p-9">
        <h3 className="poster text-6xl sm:text-7xl">
          {m['landing.video.format.title']()}
        </h3>
        <p className="text-cloud/80 mt-4 text-lg leading-relaxed">
          {m['landing.video.format.body']()}
        </p>
        <div className="mt-7 flex gap-2">
          {FORMATS.map((format) => (
            <button
              key={format.ratio}
              type="button"
              aria-pressed={format === current}
              onClick={() => setCurrent(format)}
              className={cn(
                'focus-visible:ring-ring h-11 rounded-lg px-4 font-semibold tabular-nums transition-colors outline-none focus-visible:ring-2',
                format === current
                  ? 'bg-cloud text-ink'
                  : 'bg-cloud/12 hover:bg-cloud/20'
              )}
            >
              {format.ratio}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-center p-7 max-sm:pt-0">
        <div className="flex aspect-square w-full max-w-80 items-center justify-center">
          <LoopVideo
            src="/media/sunflowers.mp4"
            poster="/media/sunflowers.jpg"
            className={cn(
              'rounded-lg transition-[width,height] duration-500 ease-out motion-reduce:transition-none',
              current.frame
            )}
            mediaClassName="object-[50%_60%]"
          />
        </div>
      </div>
    </article>
  );
}
