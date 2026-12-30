import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CREDIT_MULTIPLIER,
  findGenerationModel,
  modelsByMode,
  resolveSettings,
  SAMPLE_VIDEO_CREDITS,
  SAMPLE_VIDEO_MODEL,
  type GenerationMode,
} from '../src/config/generation';
import { pricingCatalog } from '../src/config/pricing';

// What SeeAPI charges (GET /v1/prices, provider "seeapi", 2026-12-30).
const RATES: Record<string, (resolution: string, seconds: number) => number> = {
  'veo-3-1-lite': (r) => ({ '720p': 40, '1080p': 50, '4k': 200 })[r]!,
  'wan-2-7': (r, s) => ({ '720p': 21, '1080p': 32 })[r]! * s,
  'kling-v2-5': (_, s) => ({ 5: 56, 10: 112 })[s]!,
  'seedance-2-mini': (r, s) => ({ '480p': 10, '720p': 20 })[r]! * s,
  'grok-imagine-video': (r, s) =>
    ({ '480p': 6, '720p': 10, '1080p': 18 })[r]! * s,
  'pixverse-v6': (r, s) =>
    ({ '360p': 6, '540p': 7, '720p': 10, '1080p': 19 })[r]! * s,
  'z-image-turbo': () => 1,
  'nano-banana': () => 6,
  'seedream-4': () => 8,
};

test('six video and three image models are offered', () => {
  assert.equal(modelsByMode['text-to-video'].length, 6);
  assert.equal(modelsByMode['image-to-video'].length, 6);
  assert.equal(modelsByMode['text-to-image'].length, 3);
  assert.equal(modelsByMode['image-edit'].length, 2);
});

test('every choice costs 7.5 times the provider price, rounded up', () => {
  assert.equal(CREDIT_MULTIPLIER, 7.5);
  for (const models of Object.values(modelsByMode)) {
    for (const model of models) {
      for (const resolution of model.resolutions ?? [undefined]) {
        for (const duration of model.durations ?? [undefined]) {
          const settings = resolveSettings(model, { resolution, duration });
          const rate = RATES[model.model](resolution ?? '', duration ?? 0);
          assert.equal(
            model.cost(settings),
            Math.ceil(rate * 7.5),
            `${model.mode} ${model.model} ${resolution} ${duration}`
          );
        }
      }
    }
  }
});

test('each photo model sends the image in the field it reads', () => {
  const fields: Record<string, string> = {
    'wan-2-7': 'first_frame_image',
    'kling-v2-5': 'first_frame_image',
    'seedance-2-mini': 'first_frame_image',
    'grok-imagine-video': 'reference_images',
  };
  for (const mode of ['image-to-video', 'image-edit'] as GenerationMode[]) {
    for (const model of modelsByMode[mode]) {
      const input = model.input('p', resolveSettings(model, {}), 'https://x/a');
      const field = fields[model.model] ?? 'input_images';
      const value =
        field === 'first_frame_image' ? 'https://x/a' : ['https://x/a'];
      assert.deepEqual(input[field], value, model.model);
    }
  }
});

test('the price sheet quotes eight seconds of 720p with the model it names', () => {
  const settings = resolveSettings(SAMPLE_VIDEO_MODEL, {});
  assert.equal(settings.duration, 8);
  assert.equal(settings.resolution, '720p');
  assert.equal(SAMPLE_VIDEO_MODEL.cost(settings), SAMPLE_VIDEO_CREDITS);
});

test('no clip is shorter than eight seconds, and the default offers three', () => {
  for (const mode of ['text-to-video', 'image-to-video'] as const) {
    for (const model of modelsByMode[mode]) {
      assert.ok(Math.min(...model.durations!) >= 8, model.model);
    }
    const model = findGenerationModel(mode)!;
    assert.deepEqual(model.durations, [8, 10, 15]);
    assert.equal(resolveSettings(model, {}).resolution, '720p');
    // Shorter lengths sent by an old page become the default.
    assert.equal(resolveSettings(model, { duration: 4 }).duration, 8);
  }
});

test('nine plans, each priced so a run keeps its margin', () => {
  const plans = Object.values(pricingCatalog).filter((p) => !p.kind);
  const count = (interval?: string) =>
    plans.filter((p) => p.plan?.interval === interval).length;
  assert.deepEqual(
    [count(undefined), count('month'), count('year')],
    [3, 3, 3]
  );
  // The price sheet shows yearly plans per month, in whole dollars.
  for (const p of plans.filter((p) => p.plan?.interval === 'year')) {
    assert.equal(p.priceInCents % 1200, 0, p.productId);
  }
  // $0.005 buys one SeeAPI credit on its entry plan.
  for (const p of plans) {
    const perCredit = p.priceInCents / 100 / p.credits;
    const markup = (perCredit * CREDIT_MULTIPLIER) / 0.005;
    assert.ok(markup > 6 && markup < 9, `${p.productId}: ${markup}`);
  }
});
