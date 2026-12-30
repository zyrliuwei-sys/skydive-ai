import { useState } from 'react';
import { Clapperboard, ImagePlay, Images, WandSparkles } from 'lucide-react';

import { tDynamic } from '@/core/i18n/dynamic';
import { Link } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { LoopVideo } from '@/components/loop-video';

const WORKFLOWS = [
  { key: 'text_to_video', icon: Clapperboard, art: 'seawide', media: 'video' },
  { key: 'image_to_video', icon: ImagePlay, art: 'citywide', media: 'video' },
  { key: 'text_to_image', icon: Images, art: 'chromewide', media: 'image' },
  { key: 'image_edit', icon: WandSparkles, art: 'paperwide', media: 'image' },
];

export function Workflows() {
  const [active, setActive] = useState(WORKFLOWS[0]);
  const t = (part: string) =>
    tDynamic(`landing.workflows.${active.key}.${part}`);

  return (
    <section id="workflows" className="px-4 py-16 sm:px-6 sm:py-24">
      <div className="mx-auto max-w-[90rem]">
        <h2 className="display text-dusk mx-auto w-fit text-center text-5xl sm:text-7xl lg:text-[5rem]">
          {m['landing.workflows.title']()}
        </h2>
        <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-center text-lg">
          {m['landing.workflows.description']()}
        </p>
        <div className="mt-9 grid grid-cols-2 gap-2 sm:flex sm:justify-center">
          {WORKFLOWS.map((w) => (
            <button
              key={w.key}
              type="button"
              aria-pressed={w.key === active.key}
              onClick={() => setActive(w)}
              className={cn(
                'focus-visible:ring-ring inline-flex h-12 items-center justify-center gap-2 rounded-md border px-4 font-medium outline-none focus-visible:ring-2 sm:px-6',
                w.key === active.key
                  ? 'border-white bg-white text-black'
                  : 'bg-card hover:bg-secondary'
              )}
            >
              <w.icon className="size-4.5" />
              {tDynamic(`landing.workflows.${w.key}.tab`)}
            </button>
          ))}
        </div>
        <div className="relative isolate mt-6 flex min-h-120 items-end overflow-hidden rounded-3xl sm:min-h-140">
          <LoopVideo
            src={`/media/${active.art}.mp4`}
            poster={`/media/${active.art}.jpg`}
            className="absolute inset-0 -z-10"
          />
          <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/35 to-transparent" />
          <div className="max-w-2xl p-6 text-white sm:p-10">
            <h3 className="display text-4xl sm:text-6xl">{t('title')}</h3>
            <p className="mt-3 text-lg text-white/90">{t('description')}</p>
            <Link
              href={`/create?media=${active.media}`}
              className="focus-visible:ring-ring mt-6 inline-flex h-12 items-center rounded-lg bg-white px-6 font-semibold text-black outline-none hover:bg-white/90 focus-visible:ring-2"
            >
              {t('cta')}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
