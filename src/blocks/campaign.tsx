import { ArrowRight } from 'lucide-react';

import { Link } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { LoopVideo } from '@/components/loop-video';
import { buttonVariants } from '@/components/ui/button';

/** One picture, then two videos made for different places. */
export function Campaign() {
  const frame = 'h-72 rounded-2xl sm:h-[30rem]';
  return (
    <section
      id="campaign"
      className="scroll-mt-16 px-4 py-20 sm:px-6 sm:py-28 min-[83rem]:px-0"
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end lg:gap-20">
          <h2 className="display max-w-[16ch] text-[2.75rem] sm:text-7xl">
            {m['landing.campaign.title']()}
          </h2>
          <div>
            <p className="text-lg leading-relaxed">
              {m['landing.campaign.body']()}
            </p>
            <Link
              href="/create?tool=image-to-video"
              className={cn(buttonVariants(), 'mt-6 h-12 px-6 text-base')}
            >
              {m['landing.campaign.cta']()}
            </Link>
          </div>
        </div>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-[1fr_auto_2.4fr_1.1fr] lg:gap-5">
          <figure>
            <img
              src="/media/boatphoto.jpg"
              alt={m['landing.campaign.alt_photo']()}
              loading="lazy"
              className={cn(frame, 'w-full object-cover')}
            />
            <figcaption className="mt-3 font-semibold">
              {m['landing.campaign.photo']()}
            </figcaption>
          </figure>
          <div
            aria-hidden="true"
            className="bg-primary text-primary-foreground hidden size-12 items-center justify-center self-center rounded-full lg:flex"
          >
            <ArrowRight className="size-5" />
          </div>
          <figure className="max-lg:order-last max-lg:col-span-2">
            <LoopVideo
              src="/media/boatwide.mp4"
              poster="/media/boatwide.jpg"
              alt={m['landing.campaign.alt_wide']()}
              className={frame}
            />
            <figcaption className="mt-3 font-semibold">
              {m['landing.campaign.wide']()}
            </figcaption>
          </figure>
          <figure>
            <LoopVideo
              src="/media/boatfront.mp4"
              poster="/media/boatfront.jpg"
              alt={m['landing.campaign.alt_tall']()}
              className={frame}
            />
            <figcaption className="mt-3 font-semibold">
              {m['landing.campaign.tall']()}
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
