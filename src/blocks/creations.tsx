import { useEffect } from 'react';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { ArrowUpRight, LoaderCircle, RotateCcw } from 'lucide-react';

import { useSession } from '@/core/auth/client';
import { Link } from '@/core/i18n/navigation';
import {
  GENERATIONS_PAGE_SIZE,
  type GenerationView,
} from '@/config/generation';
import { apiGet } from '@/lib/api-client';
import { m } from '@/paraglide/messages.js';
import { Button, buttonVariants } from '@/components/ui/button';

const POLL_MS = 5000;

function Creation({ initial }: { initial: GenerationView }) {
  const queryClient = useQueryClient();
  const running = initial.status === 'processing';
  const { data = initial } = useQuery({
    queryKey: ['generation', initial.id],
    queryFn: () => apiGet<GenerationView>(`/api/generations/${initial.id}`),
    enabled: running,
    refetchInterval: (query) =>
      query.state.data && query.state.data.status !== 'processing'
        ? false
        : POLL_MS,
  });
  const item = running ? data : initial;

  // A failure returns credits, so refresh the balance when a run settles.
  const settled = running && item.status !== 'processing';
  useEffect(() => {
    if (!settled) return;
    queryClient.invalidateQueries({ queryKey: ['user-credits'] });
    queryClient.invalidateQueries({ queryKey: ['generations'] });
  }, [settled, queryClient]);

  const asset = item.assets[0];
  return (
    <li className="bg-card mb-4 break-inside-avoid overflow-hidden rounded-2xl">
      {item.status === 'success' && asset ? (
        item.media === 'video' ? (
          <video
            src={asset.url}
            controls
            loop
            playsInline
            preload="metadata"
            className="w-full bg-black"
          />
        ) : (
          <img
            src={asset.url}
            alt={item.prompt}
            loading="lazy"
            className="w-full"
          />
        )
      ) : (
        <div
          className="bg-muted text-muted-foreground flex min-h-44 w-full flex-col items-center justify-center gap-3 p-6 text-center text-sm"
          style={{
            // Hold the result's shape while it renders; a failure has none.
            aspectRatio:
              item.status === 'processing'
                ? (item.aspectRatio?.replace(':', ' / ') ?? '16 / 9')
                : undefined,
          }}
          aria-live="polite"
        >
          {item.status === 'processing' ? (
            <>
              <LoaderCircle className="size-6 animate-spin" />
              {item.media === 'video'
                ? m['create.processing_video']()
                : m['create.processing_image']()}
            </>
          ) : (
            m['create.failed']()
          )}
        </div>
      )}
      <div className="p-4">
        <p className="line-clamp-3 text-sm leading-relaxed">{item.prompt}</p>
        <div className="text-muted-foreground mt-3 flex items-center gap-4 text-sm">
          <span className="mr-auto truncate">{item.modelLabel}</span>
          <Link
            href={`/create?${new URLSearchParams({ media: item.media, prompt: item.prompt })}`}
            className="hover:text-foreground inline-flex items-center gap-1"
          >
            <RotateCcw className="size-3.5" />
            {m['create.reuse']()}
          </Link>
          {asset && (
            <a
              href={asset.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground inline-flex items-center gap-1"
            >
              <ArrowUpRight className="size-3.5" />
              {m['create.open']()}
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

/** Everything the signed-in user has made, newest first. */
export function Creations() {
  const { data: session, isPending } = useSession();
  const signedIn = !!session?.user;
  const list = useInfiniteQuery({
    queryKey: ['generations'],
    queryFn: ({ pageParam }) =>
      apiGet<GenerationView[]>(`/api/generations?page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: (last, pages) =>
      last.length === GENERATIONS_PAGE_SIZE ? pages.length + 1 : undefined,
    enabled: signedIn,
  });
  // A new item shifts later pages, so the same one can arrive twice.
  const items = [
    ...new Map(list.data?.pages.flat().map((i) => [i.id, i])).values(),
  ];

  if (isPending) return null;
  if (!signedIn) {
    return (
      <div className="flex flex-col items-start gap-4 py-4">
        <p className="text-muted-foreground">{m['create.signed_out']()}</p>
        <Link
          href="/sign-in?callbackUrl=/create"
          className={buttonVariants({ variant: 'outline' })}
        >
          {m['create.sign_in']()}
        </Link>
      </div>
    );
  }
  if (list.isPending) {
    return <LoaderCircle className="text-muted-foreground animate-spin" />;
  }
  if (list.isError) {
    return (
      <div className="flex items-center gap-4">
        <p>{m['create.load_failed']()}</p>
        <Button variant="outline" onClick={() => list.refetch()}>
          {m['create.retry']()}
        </Button>
      </div>
    );
  }
  if (items.length === 0) {
    return <p className="text-muted-foreground">{m['create.empty']()}</p>;
  }
  return (
    <>
      <ul className="gap-4 sm:columns-2 lg:columns-3">
        {items.map((item) => (
          <Creation key={item.id} initial={item} />
        ))}
      </ul>
      {list.hasNextPage && (
        <Button
          variant="outline"
          className="mx-auto mt-4 flex h-10 px-6"
          disabled={list.isFetchingNextPage}
          onClick={() => list.fetchNextPage()}
        >
          {m['create.load_more']()}
        </Button>
      )}
    </>
  );
}
