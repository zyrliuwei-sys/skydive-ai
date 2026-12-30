/**
 * Authoritative generation catalog: which models the site offers, what each
 * accepts, and what a run costs in credits. The API trusts only this file.
 * The browser sends choices (mode, size, length) and never a price.
 *
 * Costs mirror SeeAPI's own per-run credits (1 site credit = 1 SeeAPI credit),
 * so margin comes from the credit price in src/config/pricing.ts. When SeeAPI
 * changes a price, update `cost` here.
 *
 * Imported by the browser too: no secrets or server imports.
 */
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
  /** SeeAPI `model` and `endpoint`. */
  model: string;
  endpoint: string;
  needsImage: boolean;
  maxPrompt: number;
  aspectRatios?: readonly string[];
  resolutions?: readonly string[];
  durations?: readonly number[];
  cost: (s: GenerationSettings) => number;
  /** SeeAPI `input` body, built from validated settings. */
  input: (
    prompt: string,
    s: GenerationSettings,
    imageUrl?: string
  ) => Record<string, unknown>;
}

const RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4'] as const;
const VIDEO_CREDITS_PER_SECOND: Record<string, number> = {
  '720p': 21,
  '1080p': 32,
};

export const generationModels: Record<GenerationMode, GenerationModel> = {
  'text-to-video': {
    mode: 'text-to-video',
    media: 'video',
    label: 'Wan 2.7',
    model: 'wan-2-7',
    endpoint: 'text-to-video',
    needsImage: false,
    maxPrompt: 2000,
    aspectRatios: RATIOS,
    resolutions: ['720p', '1080p'],
    durations: [5, 10, 15],
    cost: (s) =>
      VIDEO_CREDITS_PER_SECOND[s.resolution ?? '720p'] * (s.duration ?? 5),
    input: (prompt, s) => ({
      prompt,
      aspect_ratio: s.aspectRatio,
      resolution: s.resolution,
      duration_seconds: s.duration,
      nsfw_checker: true,
    }),
  },
  'image-to-video': {
    mode: 'image-to-video',
    media: 'video',
    label: 'Kling 2.1 Pro',
    model: 'kling-v2-1-pro',
    endpoint: 'image-to-video',
    needsImage: true,
    maxPrompt: 2000,
    durations: [5, 10],
    cost: (s) => (s.duration === 10 ? 140 : 70),
    input: (prompt, s, imageUrl) => ({
      prompt,
      input_images: [imageUrl],
      duration_seconds: s.duration,
    }),
  },
  'text-to-image': {
    mode: 'text-to-image',
    media: 'image',
    label: 'Z-Image Turbo',
    model: 'z-image-turbo',
    endpoint: 'text-to-image',
    needsImage: false,
    maxPrompt: 1000,
    aspectRatios: RATIOS,
    cost: () => 1,
    input: (prompt, s) => ({
      prompt,
      aspect_ratio: s.aspectRatio,
      nsfw_checker: true,
    }),
  },
  'image-edit': {
    mode: 'image-edit',
    media: 'image',
    label: 'Qwen Image Edit',
    model: 'qwen-image-edit',
    endpoint: 'image-edit',
    needsImage: true,
    maxPrompt: 2000,
    aspectRatios: RATIOS,
    cost: () => 6,
    input: (prompt, s, imageUrl) => ({
      prompt,
      input_images: [imageUrl],
      aspect_ratio: s.aspectRatio,
      nsfw_checker: true,
    }),
  },
};

/** The mode follows from what the user wants and whether an image is attached. */
export function modeFor(
  media: GenerationMedia,
  hasImage: boolean
): GenerationMode {
  if (media === 'video') return hasImage ? 'image-to-video' : 'text-to-video';
  return hasImage ? 'image-edit' : 'text-to-image';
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
  aspectRatio?: string;
  costCredits: number;
  assets: { type: string; url: string }[];
  createdAt: string;
}

export const GENERATIONS_PAGE_SIZE = 24;
