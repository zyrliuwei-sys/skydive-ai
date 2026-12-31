import { normalizeSeeApiConfigs } from '@/config/seeapi';

import {
  AITaskStatus,
  type AIConfigs,
  type AIGenerateParams,
  type AIProvider,
  type AITaskResult,
} from './types';

export interface SeeApiConfigs extends AIConfigs {
  baseUrl: string;
  apiKey: string;
}

/**
 * A SeeAPI call that failed. `retryable` means the outcome is unknown or
 * temporary (network, timeout, 409 in progress, 429, 5xx): the task may exist,
 * so resend with the same idempotency key instead of refunding.
 */
export class SeeApiError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly status?: number
  ) {
    super(message);
    this.name = 'SeeApiError';
  }
}

/** SeeAPI generations. Docs: https://www.seeapi.com/docs/create-generation/ */
export class SeeApiProvider implements AIProvider {
  readonly name = 'seeapi';

  constructor(readonly configs: SeeApiConfigs) {}

  /**
   * `options`: { endpoint, input, idempotencyKey }. Resending the same key
   * with an identical body returns the original task.
   */
  async generate({
    params,
  }: {
    params: AIGenerateParams;
  }): Promise<AITaskResult> {
    const { endpoint, input, provider, idempotencyKey } = params.options;
    return this.request('/v1/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({ model: params.model, endpoint, provider, input }),
    });
  }

  async query({ taskId }: { taskId: string }): Promise<AITaskResult> {
    return this.request(`/v1/generations/${encodeURIComponent(taskId)}`);
  }

  /**
   * Start a content check. Resending the same key with an identical body
   * returns the original check without another charge.
   */
  async startCheck(params: {
    model: string;
    endpoint: string;
    input: Record<string, unknown>;
    idempotencyKey: string;
  }): Promise<SeeApiCheck> {
    const { model, endpoint, input, idempotencyKey } = params;
    return toCheck(
      await this.fetchJson('/v1/inferences', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({ model, endpoint, provider: 'seeapi', input }),
      })
    );
  }

  async getCheck(id: string): Promise<SeeApiCheck> {
    return toCheck(
      await this.fetchJson(`/v1/inferences/${encodeURIComponent(id)}`)
    );
  }

  private async fetchJson(path: string, init: RequestInit = {}): Promise<any> {
    let response: Response;
    let data: any;
    try {
      response = await fetch(`${this.configs.baseUrl}${path}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.configs.apiKey}`,
          ...init.headers,
        },
        // Workers reject 'error'. A 3xx is not ok, so the key is never forwarded.
        redirect: 'manual',
        signal: AbortSignal.timeout(20_000),
      });
      data = response.ok ? await response.json() : undefined;
    } catch {
      throw new SeeApiError('SeeAPI could not be reached', true);
    }
    // Provider error bodies can contain diagnostics. Report the status only.
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new SeeApiError(
        `SeeAPI request failed (HTTP ${response.status})`,
        [408, 409, 425, 429].includes(response.status) ||
          response.status >= 500,
        response.status
      );
    }
    return data;
  }

  private async request(
    path: string,
    init: RequestInit = {}
  ): Promise<AITaskResult> {
    const data = await this.fetchJson(path, init);
    const generation = data?.generation;
    if (typeof generation?.id !== 'string') {
      throw new SeeApiError('SeeAPI returned an unexpected response', true);
    }
    const assets = (generation.result?.assets ?? []).filter(
      (a: any) => typeof a?.url === 'string' && a.url.startsWith('https://')
    );
    return {
      taskId: generation.id,
      taskStatus: mapSeeApiStatus(generation.status),
      taskResult: {
        assets: assets.map((a: any) => ({
          type: String(a.type ?? ''),
          url: a.url,
        })),
      },
    };
  }
}

/**
 * `error` means there is no verdict: the check failed or covered only part of
 * the file. It must never be read as a pass.
 */
export interface SeeApiCheck {
  id: string;
  state: 'pending' | 'clean' | 'flagged' | 'error';
  /** Matched labels, e.g. sexual_explicit or nudity. */
  categories: string[];
}

function toCheck(data: any): SeeApiCheck {
  if (typeof data?.id !== 'string') {
    throw new SeeApiError('SeeAPI returned an unexpected response', true);
  }
  const { id, status } = data;
  if (status === 'queued' || status === 'processing') {
    return { id, state: 'pending', categories: [] };
  }
  const verdict = status === 'succeeded' ? data.result?.data : undefined;
  if (typeof verdict?.flagged !== 'boolean') {
    return { id, state: 'error', categories: [] };
  }
  if (verdict.flagged) {
    return { id, state: 'flagged', categories: flaggedLabels(verdict) };
  }
  const partial = verdict.output?.sampling_complete === false;
  return { id, state: partial ? 'error' : 'clean', categories: [] };
}

/** Text checks score each category; image and video checks list labels. */
function flaggedLabels(verdict: any): string[] {
  const labels: unknown[] = [];
  for (const [name, value] of Object.entries<any>(verdict.categories ?? {})) {
    if (Array.isArray(value)) labels.push(...value);
    else if (value?.flagged === true) labels.push(name);
  }
  for (const frame of verdict.output?.frames ?? []) {
    labels.push(...(frame?.nsfw ?? []), ...(frame?.special ?? []));
  }
  return [...new Set(labels.map(String))];
}

function mapSeeApiStatus(status: string): AITaskStatus {
  switch (status) {
    case 'succeeded':
      return AITaskStatus.SUCCESS;
    case 'failed':
    case 'canceled':
    case 'refunded':
    case 'expired':
      return AITaskStatus.FAILED;
    default:
      return AITaskStatus.PROCESSING;
  }
}

/** Verify credentials without creating a generation or consuming model credits. */
export async function testSeeApiConnection(
  configs: Record<string, string>
): Promise<{ success: boolean; message: string }> {
  let values: Record<string, string>;
  try {
    values = normalizeSeeApiConfigs({
      seeapi_base_url: configs.seeapi_base_url || '',
      seeapi_api_key: configs.seeapi_api_key || '',
    });
  } catch (error) {
    return { success: false, message: (error as Error).message };
  }
  const key = values.seeapi_api_key;
  if (!key || key.startsWith('••••••••'))
    return {
      success: false,
      message: 'Enter a complete SeeAPI API Key before testing.',
    };

  try {
    const response = await fetch(`${values.seeapi_base_url}/v1/credits`, {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${key}` },
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
    // Provider error bodies can contain credentials or diagnostics. Never echo them.
    if (!response.ok) {
      await response.body?.cancel();
      const messages: Record<number, string> = {
        401: 'SeeAPI rejected the API Key. Check that it is complete and active.',
        402: 'SeeAPI reports insufficient credits. Check your account balance.',
        403: 'This SeeAPI key cannot access the credits endpoint. Check its permissions.',
        429: 'SeeAPI rate limit reached. Try again later.',
      };
      return {
        success: false,
        message:
          messages[response.status] ||
          `SeeAPI connection check failed (HTTP ${response.status}).`,
      };
    }
    const data: unknown = await response.json();
    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      ('error' in data && data.error) ||
      ('success' in data && data.success === false)
    ) {
      return {
        success: false,
        message: 'SeeAPI returned an unexpected credits response.',
      };
    }
    return {
      success: true,
      message: 'SeeAPI accepted the API Key. No generation task was created.',
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error &&
        ['TimeoutError', 'AbortError'].includes(error.name)
          ? 'SeeAPI connection timed out. Try again later.'
          : 'Could not verify the SeeAPI connection. Check the service and try again.',
    };
  }
}
