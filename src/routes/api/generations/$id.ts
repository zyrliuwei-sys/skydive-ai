import { createFileRoute } from '@tanstack/react-router';
import { refreshGeneration } from '@/server/generations/service';

import { getAuth } from '@/core/auth';
import { respData, respErr } from '@/lib/resp';

/** Polled by the studio while a task is running. */
async function GET({
  request,
  params,
}: {
  request: Request;
  params: { id: string };
}) {
  try {
    const session = await getAuth().api.getSession({
      headers: request.headers,
    });
    if (!session?.user) return respErr('Unauthorized');
    const view = await refreshGeneration(session.user.id, params.id);
    return view ? respData(view) : respErr('Not found');
  } catch (error) {
    console.error('refresh generation failed:', error);
    return respErr('Could not check this creation.');
  }
}

export const Route = createFileRoute('/api/generations/$id')({
  server: { handlers: { GET } },
});
