import { SeeApiError, SeeApiProvider } from '@/core/ai/seeapi';
import { AIMediaType } from '@/core/ai/types';
import {
  findGenerationModel,
  GENERATION_MODES,
  resolveSettings,
  type GenerationMode,
  type GenerationRequest,
  type GenerationView,
} from '@/config/generation';
import { normalizeSeeApiBaseUrl } from '@/config/seeapi';
import {
  ACTIVE_STATUSES,
  AITaskStatus,
  attachProviderTask,
  createTask,
  findTask,
  getTasks,
  saveTaskProgress,
  updateTask,
} from '@/modules/ai-tasks/service';
import { getAllConfigs } from '@/modules/config/service';
import { getBalance } from '@/modules/credits/service';
import { recordEvent } from '@/modules/events/service';
import { getStorage } from '@/modules/storage/service';

import {
  checkInputs,
  CheckUnavailableError,
  reviewAssets,
  type AssetReview,
} from './moderation';

/** A message that is safe to show the user. */
export class GenerationError extends Error {}

type Task = NonNullable<Awaited<ReturnType<typeof findTask>>>;

/** Unsubmitted tasks are given up (and refunded) after this long. */
const SUBMIT_DEADLINE_MS = 10 * 60 * 1000;

async function getProvider(): Promise<SeeApiProvider | null> {
  const configs = await getAllConfigs();
  if (!configs.seeapi_api_key) return null;
  return new SeeApiProvider({
    baseUrl: normalizeSeeApiBaseUrl(configs.seeapi_base_url),
    apiKey: configs.seeapi_api_key,
  });
}

/**
 * Accept only images uploaded through /api/storage/upload-image, so the site
 * never forwards arbitrary URLs to the provider.
 */
async function assertOwnUpload(imageUrl: string) {
  const file = imageUrl.split('/').pop() ?? '';
  const storage = await getStorage();
  if (!storage) {
    throw new GenerationError('Image uploads are not available yet.');
  }
  if (
    !/^[a-f0-9]{32}\.(jpg|png)$/.test(file) ||
    storage.getPublicUrl({ key: file }) !== imageUrl
  ) {
    throw new GenerationError('Upload a JPG or PNG image and try again.');
  }
  // The provider downloads the image, so a local address can only fail.
  if (['localhost', '127.0.0.1'].includes(new URL(imageUrl).hostname)) {
    throw new GenerationError(
      'Photo tools need a public site address. They do not work on localhost.'
    );
  }
}

/** Refuse a prompt or photo that fails the content check, before charging. */
async function assertAllowed(
  userId: string,
  provider: SeeApiProvider,
  prompt: string,
  imageUrl?: string
) {
  let blocked: Awaited<ReturnType<typeof checkInputs>>;
  try {
    blocked = await checkInputs(provider, prompt, imageUrl);
  } catch (error) {
    if (!(error instanceof CheckUnavailableError)) throw error;
    console.error(`[generation] content check: ${error.message}`);
    // No verdict is not a pass.
    throw new GenerationError(
      'The safety check is not responding. Nothing was charged. Please try again in a minute.'
    );
  }
  if (!blocked) return;
  await recordEvent({
    userId,
    kind: 'content_blocked',
    detail: {
      stage: blocked.stage,
      categories: blocked.categories.join(', ').slice(0, 200),
    },
  });
  throw new GenerationError(
    blocked.stage === 'prompt'
      ? 'This prompt goes against our content rules. Change it and try again.'
      : 'This photo goes against our content rules. Choose another one.'
  );
}

export async function startGeneration(
  userId: string,
  request: GenerationRequest
): Promise<GenerationView> {
  const model = findGenerationModel(request.mode, request.model);
  if (!model)
    throw new GenerationError('Choose a model for the selected tool.');
  if (request.prompt.length > model.maxPrompt) {
    throw new GenerationError(
      `Keep the prompt under ${model.maxPrompt} characters.`
    );
  }
  if (model.needsImage) {
    if (!request.imageUrl) throw new GenerationError('Add an image first.');
    await assertOwnUpload(request.imageUrl);
  }
  // Check before charging: nothing to refund if the site isn't set up.
  const provider = await getProvider();
  if (!provider) {
    throw new GenerationError('Generation is not available yet.');
  }

  const settings = resolveSettings(model, request);
  // createTask() is what enforces this; asking first saves a pointless check.
  if ((await getBalance(userId)) < model.cost(settings)) {
    throw new GenerationError('Insufficient credits');
  }
  await assertAllowed(
    userId,
    provider,
    request.prompt,
    model.needsImage ? request.imageUrl : undefined
  );

  let task: Task;
  try {
    task = await createTask({
      userId,
      mediaType:
        model.media === 'video' ? AIMediaType.VIDEO : AIMediaType.IMAGE,
      provider: provider.name,
      model: model.model,
      prompt: request.prompt,
      costCredits: model.cost(settings),
      // The exact body is stored so a resend is identical (see submit()).
      options: {
        mode: model.mode,
        settings,
        endpoint: model.endpoint,
        provider: 'seeapi',
        input: model.input(
          request.prompt,
          settings,
          model.needsImage ? request.imageUrl : undefined
        ),
      },
    });
  } catch (error) {
    if ((error as Error).message === 'Insufficient credits') {
      throw new GenerationError('Insufficient credits');
    }
    throw error;
  }
  return toView(await advance(task, provider));
}

/**
 * Move an unfinished task along: submit it if the provider never confirmed it,
 * otherwise ask for its state. Submitting is safe to repeat because the task
 * id is the provider's idempotency key.
 */
async function advance(
  task: Task,
  provider: SeeApiProvider | null
): Promise<Task> {
  if (!provider || !ACTIVE_STATUSES.includes(task.status)) return task;
  try {
    if (!task.taskId) {
      if (Date.now() - task.createdAt.getTime() > SUBMIT_DEADLINE_MS) {
        await updateTask({ taskId: task.id, status: AITaskStatus.FAILED });
      } else {
        const {
          endpoint,
          input,
          provider: route,
        } = JSON.parse(task.options ?? '{}');
        const submitted = await provider.generate({
          params: {
            mediaType: task.mediaType as AIMediaType,
            model: task.model,
            prompt: task.prompt,
            options: {
              endpoint,
              input,
              provider: route,
              idempotencyKey: task.id,
            },
          },
        });
        await attachProviderTask(task.id, submitted.taskId);
      }
    } else if (task.taskResult) {
      await review(task, provider, JSON.parse(task.taskResult));
    } else {
      const result = await provider.query({ taskId: task.taskId });
      if (result.taskStatus === 'success') {
        const { assets } = result.taskResult;
        if (assets.length > 0) {
          // The user sees nothing until the files pass the content check.
          await review(task, provider, { assets, startedAt: Date.now() });
        } else {
          // Succeeded without a file is a failure to the user: refund it.
          await updateTask({ taskId: task.id, status: AITaskStatus.FAILED });
        }
      } else if (result.taskStatus === 'failed') {
        await updateTask({ taskId: task.id, status: AITaskStatus.FAILED });
      }
    }
  } catch (error) {
    if (!(error instanceof SeeApiError)) throw error;
    console.error(`[generation] ${task.id}: ${error.message}`);
    // A rejected submission never ran, so refund it. A failed status lookup
    // says nothing about the job (except 404), so keep waiting.
    if (!error.retryable && (!task.taskId || error.status === 404)) {
      await updateTask({ taskId: task.id, status: AITaskStatus.FAILED });
    }
  }
  return (await findTask(task.id)) ?? task;
}

/** Check finished files, then deliver them or withhold them and refund. */
async function review(task: Task, provider: SeeApiProvider, from: AssetReview) {
  // Saved first, so every later check sends the same file addresses.
  if (!task.taskResult) await saveTaskProgress(task.id, from);
  const { verdict, review, categories } = await reviewAssets(
    provider,
    task.id,
    from
  );
  if (verdict === 'pending') {
    await saveTaskProgress(task.id, review);
  } else if (verdict === 'clean') {
    await updateTask({
      taskId: task.id,
      status: AITaskStatus.SUCCESS,
      taskResult: { assets: review.assets },
    });
  } else {
    const blocked = verdict === 'flagged';
    const settled = await updateTask({
      taskId: task.id,
      status: AITaskStatus.FAILED,
      taskResult: blocked ? { blocked, categories } : { unchecked: true },
    });
    if (blocked && settled) {
      await recordEvent({
        userId: task.userId,
        kind: 'content_blocked',
        detail: {
          stage: 'result',
          categories: categories.join(', ').slice(0, 200),
          taskId: task.id,
        },
      });
    }
  }
}

/** The user's own task, refreshed from the provider; null if not theirs. */
export async function refreshGeneration(
  userId: string,
  id: string
): Promise<GenerationView | null> {
  const task = await findTask(id);
  if (!task || task.userId !== userId || task.deletedAt) return null;
  return toView(await advance(task, await getProvider()));
}

export async function listGenerations(
  userId: string,
  page: number,
  limit: number
): Promise<GenerationView[]> {
  const tasks: Task[] = await getTasks({ userId, page, limit });
  return tasks.map(toView);
}

function toView(task: Task): GenerationView {
  const options = JSON.parse(task.options || '{}');
  const mode = options.mode as GenerationMode;
  const result = JSON.parse(task.taskResult || '{}');
  const known = GENERATION_MODES.includes(mode);
  return {
    id: task.id,
    mode: known ? mode : '',
    media: task.mediaType === 'video' ? 'video' : 'image',
    modelLabel: known
      ? (findGenerationModel(mode, task.model)?.label ?? task.model)
      : task.model,
    prompt: task.prompt,
    status:
      task.status === AITaskStatus.SUCCESS
        ? 'success'
        : ACTIVE_STATUSES.includes(task.status)
          ? 'processing'
          : 'failed',
    aspectRatio: options.settings?.aspectRatio,
    costCredits: task.costCredits,
    blocked: task.status === AITaskStatus.FAILED && result.blocked === true,
    assets: task.status === AITaskStatus.SUCCESS ? (result.assets ?? []) : [],
    createdAt: task.createdAt.toISOString(),
  };
}
