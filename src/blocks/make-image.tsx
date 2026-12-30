import { useState } from 'react';

import { tDynamic } from '@/core/i18n/dynamic';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { AdBand } from '@/components/ad-band';
import { CompareSlider } from '@/components/compare-slider';

/** Image generation: a full-width ad, then what to know about it. */
export function MakeImage() {
  return (
    <>
      <AdBand
        id="images"
        clip="chamwide"
        color="#0b120f"
        light
        scrim
        mediaClassName="object-[80%_50%]"
        alt={m['landing.image.alt']()}
        title={m['landing.image.title']()}
        body={m['landing.image.lead']()}
        cta={m['landing.image.cta']()}
        href="/create?media=image"
      />
      <section className="px-4 pt-16 sm:px-6 sm:pt-24 min-[83rem]:px-0">
        <div className="mx-auto grid max-w-7xl gap-x-5 gap-y-14 md:grid-cols-2">
          <VersionPicker />
          <article>
            <CompareSlider
              before="/media/cupplain.jpg"
              after="/media/cup.jpg"
              alt={m['landing.image.edit.alt']()}
              label={m['landing.image.edit.slider']()}
              className="aspect-[4/5] rounded-2xl"
            />
            <h3 className="poster mt-7 text-5xl sm:text-6xl">
              {m['landing.image.edit.title']()}
            </h3>
            <p className="text-muted-foreground mt-4 max-w-lg text-lg leading-relaxed">
              {m['landing.image.edit.body']()}
            </p>
          </article>
        </div>
      </section>
    </>
  );
}

const VERSIONS = [
  { id: 'photo', image: 'facestill' },
  { id: 'paper', image: 'paper' },
  { id: 'model', image: 'mountain' },
];

/** Three styles from the same tool. */
function VersionPicker() {
  const [current, setCurrent] = useState('photo');
  return (
    <article>
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl">
        {VERSIONS.map(({ id, image }) => (
          <img
            key={id}
            src={`/media/${image}.jpg`}
            alt={
              id === current ? tDynamic(`landing.image.create.${id}_alt`) : ''
            }
            loading="lazy"
            className={cn(
              'absolute inset-0 size-full object-cover transition-opacity duration-500',
              id !== current && 'opacity-0'
            )}
          />
        ))}
        <div className="bg-cloud text-ink absolute bottom-5 left-5 flex gap-1 rounded-xl p-1.5 shadow-lg">
          {VERSIONS.map(({ id }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === current}
              onClick={() => setCurrent(id)}
              className={cn(
                'focus-visible:ring-ring h-11 rounded-lg px-4 font-semibold transition-colors outline-none focus-visible:ring-2',
                id === current ? 'bg-ink/10' : 'hover:bg-ink/5'
              )}
            >
              {tDynamic(`landing.image.create.${id}`)}
            </button>
          ))}
        </div>
      </div>
      <h3 className="poster mt-7 text-5xl sm:text-6xl">
        {m['landing.image.create.title']()}
      </h3>
      <p className="text-muted-foreground mt-4 max-w-lg text-lg leading-relaxed">
        {m['landing.image.create.body']()}
      </p>
    </article>
  );
}
