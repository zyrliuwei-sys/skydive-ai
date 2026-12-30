import { createFileRoute } from '@tanstack/react-router';
import {
  GenerationError,
  listGenerations,
  startGeneration,
} from '@/server/generations/service';

import { getAuth } from '@/core/auth';
import {
  generationRequestSchema,
  GENERATIONS_PAGE_SIZE,
} from '@/config/generation';
import { enforceMinIntervalRateLimit } from '@/lib/rate-limit';
import { respData, respErr } from '@/lib/resp';

async function GET({ request }: { request: Request }) {
  try {
    const session = await getAuth().api.getSession({
      headers: request.headers,
    });
    if (!session?.user) return respErr('Unauthorized');
    const page = Math.max(
      1,
      Math.floor(Number(new URL(request.url).searchParams.get('page')) || 1)
    );
    return respData(
      await listGenerations(session.user.id, page, GENERATIONS_PAGE_SIZE)
    );
  } catch (error) {
    console.error('list generations failed:', error);
    return respErr('Could not load your creations.');
  }
}

async function POST({ request }: { request: Request }) {
  const limit = { intervalMs: 1500, keyPrefix: 'generate' };
  const limited = enforceMinIntervalRateLimit(request, limit);
  if (limited) return limited;
  try {
    const session = await getAuth().api.getSession({
      headers: request.headers,
    });
    if (!session?.user) return respErr('Unauthorized');
    const userLimited = enforceMinIntervalRateLimit(request, {
      ...limit,
      extraKey: session.user.id,
    });
    if (userLimited) return userLimited;

    const parsed = generationRequestSchema.safeParse(
      await request.json().catch(() => null)
    );
    if (!parsed.success) {
      return respErr('Describe what you want in at least 3 characters.');
    }
    return respData(await startGeneration(session.user.id, parsed.data));
  } catch (error) {
    if (error instanceof GenerationError) return respErr(error.message);
    console.error('start generation failed:', error);
    return respErr('Generation could not start. Please try again.');
  }
}

export const Route = createFileRoute('/api/generations')({
  server: { handlers: { GET, POST } },
});
