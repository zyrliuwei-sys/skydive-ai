// Shared by the composer, price sheet and server. No client-supplied prices.
import { z } from 'zod';

export const GENERATION_MODES = [
  'text-to-video',
  'image-to-video',
  'text-to-image',
  'image-edit',
] as const;
export type GenerationMode = (typeof GENERATION_MODES)[number];
export type GenerationMedia = 'video' | 'image';

export interface GenerationSettings {
  aspectRatio?: string;
  resolution?: string;
  duration?: number;
}

export interface GenerationModel {
  mode: GenerationMode;
  media: GenerationMedia;
  label: string;
  model: string;
  endpoint: string;
  needsImage: boolean;
  maxPrompt: number;
  aspectRatios?: readonly string[];
  resolutions?: readonly string[];
  durations?: readonly number[];
  cost: (s: GenerationSettings) => number;
  input: (
    prompt: string,
    s: GenerationSettings,
    imageUrl?: string
  ) => Record<string, unknown>;
}

// SeeAPI /v1/prices, provider "seeapi". Round once on the whole job.
export const CREDIT_MULTIPLIER = 7.5;
export function siteCredits(credits: number) {
  if (!Number.isFinite(credits) || credits <= 0)
    throw new Error('Missing generation rate');
  return Math.ceil(credits * CREDIT_MULTIPLIER);
}

const RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4'];
// Eight seconds is the shortest clip on offer. Veo stops at 8 and Kling only
// makes 5 or 10, so those two have a single length.
const DURATIONS = [8, 10, 15];
type VideoSpec = {
  model: string;
  label: string;
  ratios: string[];
  durations: number[];
  imageField: 'first_frame_image' | 'input_images' | 'reference_images';
  imageRatio?: boolean;
  // One rate per supported resolution, or a flat rate by duration.
  rates:
    | { perSecond: Record<string, number> }
    | { perClip: Record<string, number> }
    | { byDuration: Record<number, number> };
  qualityField?: 'quality';
  extra?: Record<string, boolean | string>;
};

// The first model is the default, and so is the first resolution and length.
const videos: VideoSpec[] = [
  {
    model: 'grok-imagine-video',
    label: 'Grok Imagine Video',
    ratios: ['16:9', '9:16', '1:1', '3:2', '2:3'],
    durations: DURATIONS,
    rates: { perSecond: { '720p': 10, '1080p': 18, '480p': 6 } },
    imageField: 'reference_images',
    extra: { mode: 'normal', nsfw_checker: true },
  },
  {
    model: 'veo-3-1-lite',
    label: 'Veo 3.1 Lite',
    ratios: ['16:9', '9:16'],
    durations: [8],
    rates: { perClip: { '720p': 40, '1080p': 50, '4k': 200 } },
    imageField: 'input_images',
    imageRatio: true,
    extra: { is_public: false },
  },
  {
    model: 'wan-2-7',
    label: 'Wan 2.7',
    ratios: RATIOS,
    durations: DURATIONS,
    rates: { perSecond: { '720p': 21, '1080p': 32 } },
    imageField: 'first_frame_image',
    extra: { nsfw_checker: true },
  },
  {
    model: 'kling-v2-5',
    label: 'Kling 2.5',
    ratios: ['16:9', '9:16', '1:1'],
    durations: [10],
    rates: { byDuration: { 10: 112 } },
    imageField: 'first_frame_image',
  },
  {
    model: 'seedance-2-mini',
    label: 'Seedance 2.0 Mini',
    ratios: [...RATIOS, '21:9'],
    durations: DURATIONS,
    rates: { perSecond: { '480p': 10, '720p': 20 } },
    imageField: 'first_frame_image',
    imageRatio: true,
    extra: { generate_audio: false, nsfw_checker: true },
  },
  {
    model: 'pixverse-v6',
    label: 'PixVerse V6',
    ratios: [...RATIOS, '21:9', '2:3', '3:2'],
    durations: DURATIONS,
    rates: { perSecond: { '360p': 6, '540p': 7, '720p': 10, '1080p': 19 } },
    qualityField: 'quality',
    imageField: 'input_images',
    extra: { generate_audio_switch: false },
  },
];

function videoModel(spec: VideoSpec, needsImage: boolean): GenerationModel {
  const { model, label, durations, rates, imageField } = spec;
  const mode = needsImage ? 'image-to-video' : 'text-to-video';
  const aspectRatios = needsImage && !spec.imageRatio ? undefined : spec.ratios;
  const resolutions =
    'byDuration' in rates
      ? undefined
      : Object.keys('perClip' in rates ? rates.perClip : rates.perSecond);
  return {
    mode,
    media: 'video',
    label,
    model,
    endpoint: mode,
    needsImage,
    maxPrompt: 2000,
    aspectRatios,
    resolutions,
    durations,
    cost: (s) => {
      const duration = s.duration ?? durations[0];
      const resolution = s.resolution ?? resolutions?.[0] ?? '';
      if ('byDuration' in rates) return siteCredits(rates.byDuration[duration]);
      if ('perClip' in rates) return siteCredits(rates.perClip[resolution]);
      return siteCredits(rates.perSecond[resolution] * duration);
    },
    input: (prompt, s, imageUrl) => ({
      prompt,
      ...(aspectRatios && { aspect_ratio: s.aspectRatio }),
      ...(resolutions && { [spec.qualityField ?? 'resolution']: s.resolution }),
      duration_seconds: s.duration,
      ...(needsImage && {
        [imageField]:
          imageField === 'first_frame_image' ? imageUrl : [imageUrl],
      }),
      ...spec.extra,
    }),
  };
}

const images = [
  { model: 'z-image-turbo', label: 'Z-Image Turbo', credits: 1, edit: false },
  { model: 'nano-banana', label: 'Nano Banana', credits: 6, edit: true },
  { model: 'seedream-4', label: 'Seedream 4.0', credits: 8, edit: true },
];
function imageModel(
  spec: (typeof images)[number],
  needsImage: boolean
): GenerationModel {
  const { model, label, credits } = spec;
  const resolutions = model === 'seedream-4' ? ['1K', '2K', '4K'] : undefined;
  return {
    mode: needsImage ? 'image-edit' : 'text-to-image',
    media: 'image',
    label,
    model,
    endpoint: needsImage ? 'image-to-image' : 'text-to-image',
    needsImage,
    maxPrompt: model === 'z-image-turbo' ? 1000 : 2000,
    aspectRatios: RATIOS,
    resolutions,
    cost: () => siteCredits(credits),
    input: (prompt, s, imageUrl) => ({
      prompt,
      aspect_ratio: s.aspectRatio,
      nsfw_checker: true,
      ...(resolutions && { resolution: s.resolution }),
      ...(needsImage && { input_images: [imageUrl] }),
    }),
  };
}

export const modelsByMode: Record<GenerationMode, readonly GenerationModel[]> =
  {
    'text-to-video': videos.map((spec) => videoModel(spec, false)),
    'image-to-video': videos.map((spec) => videoModel(spec, true)),
    'text-to-image': images.map((spec) => imageModel(spec, false)),
    'image-edit': images
      .filter((spec) => spec.edit)
      .map((spec) => imageModel(spec, true)),
  };

/** The runs quoted on the price sheet: 8 seconds of 720p with Veo, one image. */
export const SAMPLE_VIDEO_MODEL = modelsByMode['text-to-video'].find(
  (option) => option.model === 'veo-3-1-lite'
)!;
export const SAMPLE_VIDEO_CREDITS = SAMPLE_VIDEO_MODEL.cost({});
export const SAMPLE_IMAGE_CREDITS = modelsByMode['text-to-image'][0].cost({});

export function findGenerationModel(mode: GenerationMode, model?: string) {
  const options = modelsByMode[mode];
  return model === undefined
    ? options[0]
    : options.find((option) => option.model === model);
}

/** Keep only settings the model supports; anything else becomes its default. */
export function resolveSettings(
  model: GenerationModel,
  s: GenerationSettings
): GenerationSettings {
  const pick = <T>(options: readonly T[] | undefined, value: T | undefined) =>
    options &&
    (value !== undefined && options.includes(value) ? value : options[0]);
  return {
    aspectRatio: pick(model.aspectRatios, s.aspectRatio),
    resolution: pick(model.resolutions, s.resolution),
    duration: pick(model.durations, s.duration),
  };
}

export const generationRequestSchema = z.object({
  mode: z.enum(GENERATION_MODES),
  model: z.string().min(1).max(80).optional(),
  prompt: z.string().trim().min(3).max(2000),
  imageUrl: z.string().max(1000).optional(),
  aspectRatio: z.string().max(10).optional(),
  resolution: z.string().max(10).optional(),
  duration: z.number().int().optional(),
});
export type GenerationRequest = z.infer<typeof generationRequestSchema>;

/** What the API returns for a task; provider details stay on the server. */
export interface GenerationView {
  id: string;
  mode: string;
  media: GenerationMedia;
  modelLabel: string;
  prompt: string;
  status: 'processing' | 'success' | 'failed';
  /** Failed because the result did not pass the content check. */
  blocked: boolean;
  aspectRatio?: string;
  costCredits: number;
  assets: { type: string; url: string }[];
  createdAt: string;
}

export const GENERATIONS_PAGE_SIZE = 24;
