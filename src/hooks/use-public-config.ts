import { useSyncExternalStore } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { apiGet } from '@/lib/api-client';

export type PublicConfig = Record<string, string>;

const subscribeNever = () => () => {};

// Public runtime config (auth methods, social login ids, …) — shared by
// sign-in/sign-up/forgot-password/google-one-tap/pricing. Deduped and
// cached by react-query.
//
// The first render on the client always reads as "loading", like the server's.
// Otherwise a config that arrives before a lazy route hydrates would make that
// route's first render differ from the HTML it was sent.
export function usePublicConfig(): UseQueryResult<PublicConfig, Error> {
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  );
  const query = useQuery({
    queryKey: ['public-config'],
    queryFn: () =>
      apiGet<PublicConfig>('/api/config/public', { cache: 'no-store' }),
    staleTime: 0,
  });
  if (hydrated || !query.isSuccess) return query;
  return {
    ...query,
    data: undefined,
    status: 'pending',
    isPending: true,
    isLoading: true,
    isSuccess: false,
    isFetched: false,
  } as unknown as UseQueryResult<PublicConfig, Error>;
}
