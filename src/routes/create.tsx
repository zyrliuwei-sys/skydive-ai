import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { useSession } from '@/core/auth/client';
import { Link } from '@/core/i18n/navigation';
import { envConfigs } from '@/config';
import { apiGet } from '@/lib/api-client';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Composer } from '@/blocks/composer';
import { Creations } from '@/blocks/creations';
import { Footer } from '@/blocks/footer';
import { Header } from '@/blocks/header';

export const Route = createFileRoute('/create')({
  validateSearch: z.object({
    media: z.enum(['video', 'image']).optional().catch(undefined),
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
  const { media, prompt } = Route.useSearch();
  const { data: session } = useSession();
  const credits = useQuery({
    queryKey: ['user-credits', 'balance'],
    queryFn: () => apiGet<{ balance: number }>('/api/credits'),
    enabled: !!session?.user,
  });

  return (
    <div className="dark bg-background text-foreground flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-10 pb-20 sm:px-6 sm:pt-14">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h1 className="display text-5xl sm:text-6xl">
            {m['create.title']()}
          </h1>
          {credits.data && (
            <Link
              href="/pricing"
              className="text-muted-foreground hover:text-foreground pb-1 tabular-nums"
            >
              {m['create.balance']({ count: credits.data.balance })}
            </Link>
          )}
        </div>
        <Composer
          key={`${media}|${prompt}`}
          initialMedia={media}
          initialPrompt={prompt}
          restoreDraft
        />
        <h2 className="display mt-14 mb-6 text-3xl">
          {m['create.your_work']()}
        </h2>
        <Creations />
      </main>
      <Footer />
    </div>
  );
}
