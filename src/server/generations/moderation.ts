import {
  SeeApiError,
  type SeeApiCheck,
  type SeeApiProvider,
} from '@/core/ai/seeapi';
import { getUuid } from '@/lib/hash';

/**
 * Sexual-content checks for generations, on SeeAPI's NSFW filters:
 * https://www.seeapi.com/docs/text-nsfw-filter/text-moderation/ and siblings.
 *
 * Prompts and photos are checked before the user is charged. Finished files
 * are checked before the user can see them. Everywhere, no verdict means no.
 */

/** There is no verdict, e.g. because the check service is down. */
export class CheckUnavailableError extends Error {}

const TEXT_CATEGORIES = [
  'sexual_explicit',
  'sexual_suggestive',
  'sexual_minors',
];
/** SeeAPI's default. Lower blocks more. */
const TEXT_THRESHOLD = 0.3;

const INPUT_TIMEOUT_MS = 25_000;
const INPUT_POLL_MS = 1_500;

const MAX_ATTEMPTS = 3;
/** Files that cannot be checked in this time are withheld and refunded. */
const REVIEW_DEADLINE_MS = 30 * 60 * 1000;

const textCheck = (text: string) => ({
  model: 'text-nsfw-filter',
  endpoint: 'text-moderation',
  input: { text, threshold: TEXT_THRESHOLD, categories: TEXT_CATEGORIES },
});

/**
 * Filter 2.0 is the better one but refuses pictures under 280px or over 16MB,
 * so later attempts use the first version, which has no such limits.
 */
const imageCheck = (url: string, attempt: number) => ({
  model: attempt === 0 ? 'nsfw-filter-2' : 'nsfw-filter',
  endpoint: 'image-moderation',
  input: { image_url: url },
});

const videoCheck = (url: string) => ({
  model: 'video-nsfw-filter',
  endpoint: 'video-moderation',
  // Clips run 8 to 15 seconds, so this looks at least once a second.
  input: { video_url: url, num_frames: 16 },
});

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Run one check to its verdict within the time a request can wait. */
async function settle(
  provider: SeeApiProvider,
  params: Parameters<SeeApiProvider['startCheck']>[0],
  deadline: number
): Promise<SeeApiCheck> {
  let check: SeeApiCheck | undefined;
  for (;;) {
    try {
      check = check
        ? await provider.getCheck(check.id)
        : await provider.startCheck(params);
      if (check.state !== 'pending') return check;
    } catch (error) {
      if (!(error instanceof SeeApiError)) throw error;
      if (!error.retryable) throw new CheckUnavailableError(error.message);
    }
    if (Date.now() + INPUT_POLL_MS > deadline) {
      throw new CheckUnavailableError('timed out');
    }
    await sleep(INPUT_POLL_MS);
  }
}

async function checkPhoto(
  provider: SeeApiProvider,
  url: string,
  deadline: number
): Promise<SeeApiCheck> {
  // The key repeats for a while, so trying again after a timeout picks up the
  // check already running.
  const slot = Math.floor(Date.now() / 600_000);
  const run = (attempt: number) =>
    settle(
      provider,
      {
        ...imageCheck(url, attempt),
        idempotencyKey: `photo:${url.split('/').pop()}:${attempt}:${slot}`,
      },
      deadline
    );
  const first = await run(0);
  return first.state === 'error' ? run(1) : first;
}

/** What was refused and why, or null when the prompt and photo are fine. */
export async function checkInputs(
  provider: SeeApiProvider,
  prompt: string,
  imageUrl?: string
): Promise<{ stage: 'prompt' | 'photo'; categories: string[] } | null> {
  const deadline = Date.now() + INPUT_TIMEOUT_MS;
  const [text, photo] = await Promise.all([
    settle(
      provider,
      { ...textCheck(prompt), idempotencyKey: `prompt:${getUuid()}` },
      deadline
    ),
    imageUrl ? checkPhoto(provider, imageUrl, deadline) : null,
  ]);
  if (text.state === 'flagged') {
    return { stage: 'prompt', categories: text.categories };
  }
  if (photo?.state === 'flagged') {
    return { stage: 'photo', categories: photo.categories };
  }
  if (text.state !== 'clean' || (photo && photo.state !== 'clean')) {
    throw new CheckUnavailableError('no verdict');
  }
  return null;
}

type Asset = { type: string; url: string };

/** Kept on the task between polls while its files are being checked. */
export interface AssetReview {
  assets: Asset[];
  startedAt: number;
  checks?: { id?: string; attempt: number; clean?: boolean }[];
}

function isVideo(asset: Asset) {
  return asset.type === 'video' || /\.(mp4|mov)(\?|$)/i.test(asset.url);
}

/**
 * Take one step: start the checks, or ask how they are doing. Safe to run
 * concurrently, because the idempotency keys make both runs share the checks.
 */
export async function reviewAssets(
  provider: SeeApiProvider,
  taskId: string,
  { assets, startedAt, checks }: AssetReview
): Promise<{
  verdict: 'pending' | 'clean' | 'flagged' | 'unavailable';
  review: AssetReview;
  categories: string[];
}> {
  const flagged: string[][] = [];
  const next = await Promise.all(
    assets.map(async (asset, i) => {
      const check = checks?.[i] ?? { attempt: 0 };
      if (check.clean) return check;
      const { attempt } = check;
      try {
        const result = check.id
          ? await provider.getCheck(check.id)
          : await provider.startCheck({
              ...(isVideo(asset)
                ? videoCheck(asset.url)
                : imageCheck(asset.url, attempt)),
              idempotencyKey: `${taskId}:check:${i}:${attempt}`,
            });
        if (result.state === 'flagged') flagged.push(result.categories);
        if (result.state === 'error') return { attempt: attempt + 1 };
        return { id: result.id, attempt, clean: result.state === 'clean' };
      } catch (error) {
        if (!(error instanceof SeeApiError)) throw error;
        console.error(`[generation] ${taskId} check: ${error.message}`);
        // Key and balance problems are the site's to fix, so wait for that
        // instead of using up the attempts.
        const wait =
          error.retryable || [401, 402, 403].includes(error.status ?? 0);
        return wait ? check : { attempt: attempt + 1 };
      }
    })
  );
  const verdict = flagged.length
    ? 'flagged'
    : next.every((check) => check.clean)
      ? 'clean'
      : next.some((check) => check.attempt >= MAX_ATTEMPTS) ||
          Date.now() - startedAt > REVIEW_DEADLINE_MS
        ? 'unavailable'
        : 'pending';
  return {
    verdict,
    review: { assets, startedAt, checks: next },
    categories: [...new Set(flagged.flat())],
  };
}
