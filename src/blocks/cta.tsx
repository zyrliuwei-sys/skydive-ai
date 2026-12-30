import { Link } from '@/core/i18n/navigation';
import { envConfigs } from '@/config';
import { m } from '@/paraglide/messages.js';

/** Closing call to action over the oversized wordmark. */
export function CTA() {
  return (
    <section className="relative isolate overflow-hidden px-4 pt-20 sm:pt-28">
      <div className="mx-auto max-w-3xl text-center">
        <h2 className="display text-5xl sm:text-7xl">
          {m['landing.cta.headline']()}
        </h2>
        <p className="text-muted-foreground mt-4 text-lg">
          {m['landing.cta.subheadline']()}
        </p>
        <Link
          href="/create"
          className="bg-dusk focus-visible:ring-ring mt-8 inline-flex h-13 items-center rounded-lg px-9 text-lg font-semibold text-white outline-none hover:brightness-110 focus-visible:ring-2"
        >
          {m['landing.cta.button']()}
        </Link>
      </div>
      <div
        aria-hidden="true"
        className="from-dusk-2/70 via-dusk-3/45 absolute inset-x-0 bottom-0 -z-10 h-72 bg-linear-to-t to-transparent"
      />
      <p
        aria-hidden="true"
        className="display mt-16 -mb-[0.16em] text-center text-[23vw] leading-[0.85] whitespace-nowrap text-white/18 select-none"
      >
        {envConfigs.app_name}
      </p>
    </section>
  );
}
