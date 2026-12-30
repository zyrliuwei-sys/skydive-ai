import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUp,
  ChevronDown,
  Coins,
  ImagePlus,
  LoaderCircle,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { useSession } from '@/core/auth/client';
import { useRouter } from '@/core/i18n/navigation';
import {
  generationModels,
  modeFor,
  resolveSettings,
  type GenerationMedia,
  type GenerationSettings,
  type GenerationView,
} from '@/config/generation';
import { apiPost, apiUpload } from '@/lib/api-client';
import { saveDraft, takeDraft } from '@/lib/composer-draft';
import { track } from '@/lib/track';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';

const IMAGE_TYPES = ['image/jpeg', 'image/png'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function Chip<T extends string | number>({
  label,
  value,
  options,
  format,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  format?: (value: T) => string;
  onChange: (value: T) => void;
}) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        title={label}
        onChange={(e) =>
          onChange(options.find((o) => String(o) === e.target.value) as T)
        }
        className="focus-visible:ring-ring h-9 cursor-pointer appearance-none rounded-md bg-white/10 pr-7 pl-3 text-sm text-white transition-colors outline-none hover:bg-white/15 focus-visible:ring-2 [&>option]:text-black"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {format ? format(o) : o}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 size-3.5 text-white/70" />
    </label>
  );
}

function MediaTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'focus-visible:ring-ring h-9 -skew-x-12 rounded-md px-5 text-sm font-semibold outline-none focus-visible:ring-2',
        active
          ? 'bg-white text-black'
          : 'bg-black/45 text-white hover:bg-black/65'
      )}
    >
      <span className="block skew-x-12">{children}</span>
    </button>
  );
}

/** Prompt box used on the homepage hero and the create page. */
export function Composer({
  initialMedia = 'video',
  initialPrompt = '',
  restoreDraft,
  onCreated,
}: {
  initialMedia?: GenerationMedia;
  initialPrompt?: string;
  /** Pick up what a visitor typed before signing in. */
  restoreDraft?: boolean;
  onCreated?: (generation: GenerationView) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const fileRef = useRef<HTMLInputElement>(null);
  const [media, setMedia] = useState<GenerationMedia>(initialMedia);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [chosen, setChosen] = useState<GenerationSettings>({});

  useEffect(() => {
    if (!restoreDraft) return;
    const draft = takeDraft();
    if (!draft || initialPrompt) return;
    setMedia(draft.media);
    setPrompt(draft.prompt);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const model = generationModels[modeFor(media, !!imageUrl)];
  const settings = resolveSettings(model, chosen);
  const cost = model.cost(settings);
  const set = (patch: GenerationSettings) =>
    setChosen((c) => ({ ...c, ...patch }));

  function requireSignIn(): boolean {
    if (session?.user) return false;
    saveDraft({ media, prompt });
    router.push(`/sign-in?callbackUrl=${encodeURIComponent('/create')}`);
    return true;
  }

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('files', file);
      const { urls } = await apiUpload<{ urls: string[] }>(
        '/api/storage/upload-image',
        form
      );
      return urls[0];
    },
    onSuccess: setImageUrl,
    onError: (e: Error) => toast.error(e.message),
  });

  const generate = useMutation({
    mutationFn: () =>
      apiPost<GenerationView>('/api/generations', {
        mode: model.mode,
        prompt,
        imageUrl: imageUrl ?? undefined,
        ...settings,
      }),
    onSuccess: (generation) => {
      queryClient.invalidateQueries({ queryKey: ['generations'] });
      queryClient.invalidateQueries({ queryKey: ['user-credits'] });
      onCreated?.(generation);
    },
    onError: (e: Error) => {
      if (e.message !== 'Insufficient credits') {
        toast.error(e.message);
        return;
      }
      track('paywall_hit', { feature: model.mode, cost });
      toast.error(m['composer.no_credits'](), {
        action: {
          label: m['composer.get_credits'](),
          onClick: () => router.push('/pricing'),
        },
      });
    },
  });

  function submit() {
    if (generate.isPending || upload.isPending) return;
    if (prompt.trim().length < 3) {
      toast.error(m['composer.too_short']());
      return;
    }
    if (requireSignIn()) return;
    generate.mutate();
  }

  const placeholder =
    media === 'video'
      ? imageUrl
        ? m['composer.placeholder_animate']()
        : m['composer.placeholder_video']()
      : imageUrl
        ? m['composer.placeholder_edit']()
        : m['composer.placeholder_image']();

  return (
    <div className="w-full text-white">
      <div className="mb-3 flex gap-1.5 pl-2">
        <MediaTab active={media === 'video'} onClick={() => setMedia('video')}>
          {m['composer.video']()}
        </MediaTab>
        <MediaTab active={media === 'image'} onClick={() => setMedia('image')}>
          {m['composer.image']()}
        </MediaTab>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="rounded-3xl border border-white/20 bg-black/55 p-3 backdrop-blur-xl focus-within:border-white/45 sm:p-4"
      >
        <div className="flex gap-3 sm:gap-4">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!requireSignIn()) fileRef.current?.click();
              }}
              disabled={upload.isPending}
              className="focus-visible:ring-ring flex h-24 w-18 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-white/10 text-xs text-white/80 transition-colors outline-none hover:bg-white/15 focus-visible:ring-2 sm:h-28 sm:w-22"
            >
              {imageUrl ? (
                <img src={imageUrl} alt="" className="size-full object-cover" />
              ) : upload.isPending ? (
                <>
                  <LoaderCircle className="size-5 animate-spin" />
                  {m['composer.uploading']()}
                </>
              ) : (
                <>
                  <ImagePlus className="size-5" />
                  {m['composer.add_image']()}
                </>
              )}
            </button>
            {imageUrl && (
              <button
                type="button"
                onClick={() => setImageUrl(null)}
                aria-label={m['composer.remove_image']()}
                className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-white text-black"
              >
                <X className="size-3.5" />
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept={IMAGE_TYPES.join(',')}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (
                  !IMAGE_TYPES.includes(file.type) ||
                  file.size > MAX_IMAGE_BYTES
                ) {
                  toast.error(m['composer.bad_image']());
                  return;
                }
                upload.mutate(file);
              }}
            />
          </div>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
            }}
            maxLength={model.maxPrompt}
            aria-label={m['composer.prompt_label']()}
            placeholder={placeholder}
            className="h-24 min-w-0 flex-1 resize-none bg-transparent pt-1 text-base leading-relaxed outline-none placeholder:text-white/65 sm:h-28 sm:text-lg"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="px-1 text-sm font-medium text-white/80">
            {model.label}
          </span>
          {model.aspectRatios && settings.aspectRatio && (
            <Chip
              label={m['composer.aspect_ratio']()}
              value={settings.aspectRatio}
              options={model.aspectRatios}
              onChange={(aspectRatio) => set({ aspectRatio })}
            />
          )}
          {model.resolutions && settings.resolution && (
            <Chip
              label={m['composer.resolution']()}
              value={settings.resolution}
              options={model.resolutions}
              onChange={(resolution) => set({ resolution })}
            />
          )}
          {model.durations && settings.duration && (
            <Chip
              label={m['composer.duration']()}
              value={settings.duration}
              options={model.durations}
              format={(count) => m['composer.seconds']({ count })}
              onChange={(duration) => set({ duration })}
            />
          )}
          <div className="ml-auto flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-sm text-white/80 tabular-nums">
              <Coins className="size-4" />
              {cost === 1
                ? m['composer.cost_one']()
                : m['composer.cost']({ count: cost })}
            </span>
            <button
              type="submit"
              disabled={generate.isPending || upload.isPending}
              className="bg-dusk focus-visible:ring-ring inline-flex h-11 items-center gap-2 rounded-lg px-5 font-semibold text-white transition-[filter] outline-none hover:brightness-110 focus-visible:ring-2 disabled:opacity-60"
            >
              {generate.isPending ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <ArrowUp className="size-4" />
              )}
              {generate.isPending
                ? m['composer.generating']()
                : m['composer.generate']()}
            </button>
          </div>
        </div>
      </form>
      {model.mode === 'image-to-video' && (
        <p className="mt-2 pl-4 text-sm text-white/75">
          {m['composer.animate_hint']()}
        </p>
      )}
    </div>
  );
}
