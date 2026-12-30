import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { useSession } from '@/core/auth/client';
import { Link } from '@/core/i18n/navigation';
import { envConfigs } from '@/config';
import { GENERATION_MODES } from '@/config/generation';
import { apiGet } from '@/lib/api-client';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Composer } from '@/blocks/composer';
import { Creations } from '@/blocks/creations';
import { Footer } from '@/blocks/footer';
import { Header } from '@/blocks/header';
import { Scenes } from '@/blocks/scenes';

export const Route = createFileRoute('/create')({
  validateSearch: z.object({
    media: z.enum(['video', 'image']).optional().catch(undefined),
    // A specific tool; wins over `media`.
    tool: z.enum(GENERATION_MODES).optional().catch(undefined),
    prompt: z.string().max(2000).optional().catch(undefined),
  }),
  loader: () => {
    const locale = getLocale();
    return {
      title: m['create.metadata_title']({}, { locale }),
      description: m['create.metadata_description']({}, { locale }),
    };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.title} | ${envConfigs.app_name}` },
          { name: 'description', content: loaderData.description },
        ]
      : [],
    // Prompt links all point at the same page.
    links: [{ rel: 'canonical', href: `${envConfigs.app_url}/create` }],
  }),
  component: CreatePage,
});

function CreatePage() {
  const { media, tool, prompt } = Route.useSearch();
  const { data: session } = useSession();
  const credits = useQuery({
    queryKey: ['user-credits', 'balance'],
    queryFn: () => apiGet<{ balance: number }>('/api/credits'),
    enabled: !!session?.user,
  });

  return (
    <div className="bg-muted text-foreground flex min-h-screen flex-col">
      <Header tinted />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-10 pb-12 sm:px-6 sm:pt-14 min-[83rem]:px-0">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="display text-4xl sm:text-6xl">
              {m['create.headline']()}
            </h1>
            <p className="text-muted-foreground mt-3 text-lg">
              {m['create.lead']()}
            </p>
          </div>
          {credits.data && (
            <Link
              href="/pricing"
              className="decoration-primary font-semibold tabular-nums underline decoration-2 underline-offset-6"
            >
              {m['create.balance']({ count: credits.data.balance })}
            </Link>
          )}
        </div>
        <Composer
          key={`${media}|${tool}|${prompt}`}
          initialMode={
            tool ?? (media === 'image' ? 'text-to-image' : 'text-to-video')
          }
          initialPrompt={prompt}
          restoreDraft
        />
        <h2 className="display mt-16 mb-6 text-2xl sm:text-3xl">
          {m['create.your_work']()}
        </h2>
        <Creations />
      </main>
      <Scenes />
      <Footer />
    </div>
  );
}
