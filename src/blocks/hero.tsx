import { useRouter } from '@/core/i18n/navigation';
import { m } from '@/paraglide/messages.js';
import { Composer } from '@/blocks/composer';
import { LoopVideo } from '@/components/loop-video';

export function Hero() {
  const router = useRouter();

  return (
    <section className="relative isolate flex min-h-[min(100svh,56rem)] flex-col justify-end px-4 pt-64 pb-10 sm:px-6 sm:pt-72 sm:pb-14">
      <LoopVideo
        eager
        src="/media/hero.mp4"
        poster="/media/hero.jpg"
        className="absolute inset-0 -z-10"
      />
      <div className="from-background via-background/60 absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-linear-to-t to-transparent" />
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="display text-5xl text-white sm:text-7xl">
          {m['landing.hero.headline']()}
        </h1>
        <p className="mt-3 mb-7 max-w-xl text-lg text-white/90 sm:text-xl">
          {m['landing.hero.subheadline']()}
        </p>
        <Composer onCreated={() => router.push('/create')} />
      </div>
    </section>
  );
}
