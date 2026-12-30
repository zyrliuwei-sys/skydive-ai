import { Link } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { LoopVideo } from '@/components/loop-video';

/** One scene in three frames: aspect ratio is chosen before generating. */
export function Formats() {
  const frame = (art: string, ratio: string, label: string, cls?: string) => (
    <figure className={cls}>
      <LoopVideo
        src={`/media/${art}.mp4`}
        poster={`/media/${art}.jpg`}
        className={cn('rounded-xl', ratio)}
      />
      <figcaption className="mt-2 text-sm font-medium">{label}</figcaption>
    </figure>
  );

  return (
    <section className="px-4 py-10 sm:px-6 sm:py-16">
      <div className="bg-dusk mx-auto grid max-w-[90rem] items-center gap-10 rounded-3xl bg-origin-border p-6 text-white sm:p-12 lg:grid-cols-[5fr_7fr] lg:gap-16 lg:p-16">
        <div>
          <h2 className="display text-5xl sm:text-6xl">
            {m['landing.formats.title']()}
          </h2>
          <p className="mt-5 max-w-md text-lg">
            {m['landing.formats.description']()}
          </p>
          <Link
            href="/create"
            className="focus-visible:ring-ring mt-8 inline-flex h-12 items-center rounded-lg bg-white px-6 font-semibold text-black outline-none hover:bg-white/90 focus-visible:ring-2"
          >
            {m['landing.formats.cta']()}
          </Link>
        </div>
        <div className="grid grid-cols-[3fr_5fr] items-start gap-4 sm:gap-6">
          {frame('dunes', 'aspect-9/16', m['landing.formats.tall']())}
          <div className="grid gap-4 sm:gap-6">
            {frame('hero', 'aspect-video', m['landing.formats.wide']())}
            {frame(
              'peaks',
              'aspect-square',
              m['landing.formats.square'](),
              'w-3/5'
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
