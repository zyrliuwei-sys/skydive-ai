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
  findGenerationModel,
  modelsByMode,
  resolveSettings,
  type GenerationMode,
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

const TOOLS: { mode: GenerationMode; label: () => string }[] = [
  { mode: 'text-to-video', label: m['landing.workflows.text_to_video.tab'] },
  { mode: 'image-to-video', label: m['landing.workflows.image_to_video.tab'] },
  { mode: 'text-to-image', label: m['landing.workflows.text_to_image.tab'] },
  { mode: 'image-edit', label: m['landing.workflows.image_edit.tab'] },
];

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
  const fixed = options.length < 2;
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        disabled={fixed}
        title={label}
        onChange={(e) =>
          onChange(options.find((o) => String(o) === e.target.value) as T)
        }
        className={cn(
          'focus-visible:ring-ring bg-secondary [&>option]:bg-card h-10 appearance-none rounded-md pl-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2',
          fixed ? 'pr-3 opacity-100' : 'hover:bg-border cursor-pointer pr-8'
        )}
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {format ? format(o) : o}
          </option>
        ))}
      </select>
      {!fixed && (
        <ChevronDown className="pointer-events-none absolute right-2.5 size-3.5 opacity-70" />
      )}
    </label>
  );
}

function ToolTab({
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
        'focus-visible:ring-ring h-11 rounded-md px-3 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 sm:text-base',
        active
          ? 'bg-foreground text-background'
          : 'text-muted-foreground hover:text-foreground'
      )}
    >
      {children}
    </button>
  );
}

/** Prompt box used on the homepage hero and the create page. */
export function Composer({
  initialMode = 'text-to-video',
  initialPrompt = '',
  restoreDraft,
  onCreated,
}: {
  initialMode?: GenerationMode;
  initialPrompt?: string;
  /** Pick up what a visitor typed before signing in. */
  restoreDraft?: boolean;
  onCreated?: (generation: GenerationView) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<GenerationMode>(initialMode);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [modelId, setModelId] = useState<string>();
  const [chosen, setChosen] = useState<GenerationSettings>({});

  useEffect(() => {
    if (!restoreDraft) return;
    const draft = takeDraft();
    if (!draft || initialPrompt) return;
    setMode(draft.mode);
    setPrompt(draft.prompt);
    setModelId(draft.model);
    setChosen(draft.settings ?? {});
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const options = modelsByMode[mode];
  const model = findGenerationModel(mode, modelId) ?? options[0];
  const settings = resolveSettings(model, chosen);
  const cost = model.cost(settings);
  const set = (patch: GenerationSettings) =>
    setChosen((c) => ({ ...c, ...patch }));

  function requireSignIn(): boolean {
    if (session?.user) return false;
    saveDraft({ mode, prompt, model: model.model, settings });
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
        model: model.model,
        prompt,
        imageUrl: model.needsImage ? (imageUrl ?? undefined) : undefined,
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
    if (prompt.trim().length > model.maxPrompt) {
      toast.error(m['composer.prompt_limit']({ count: model.maxPrompt }));
      return;
    }
    if (requireSignIn()) return;
    if (model.needsImage && !imageUrl) {
      toast.error(m['composer.needs_image']());
      return;
    }
    generate.mutate();
  }

  const placeholder = {
    'text-to-video': m['composer.placeholder_video'],
    'image-to-video': m['composer.placeholder_animate'],
    'text-to-image': m['composer.placeholder_image'],
    'image-edit': m['composer.placeholder_edit'],
  }[mode]();

  return (
    <div className="bg-card text-card-foreground w-full rounded-2xl p-3 text-left shadow-[0_24px_60px_-24px_oklch(0.25_0.05_265/0.35)]">
      <div className="bg-muted mb-4 grid grid-cols-2 gap-1 rounded-lg p-1 md:grid-cols-4">
        {TOOLS.map((tool) => (
          <ToolTab
            key={tool.mode}
            active={mode === tool.mode}
            onClick={() => setMode(tool.mode)}
          >
            {tool.label()}
          </ToolTab>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex gap-3 px-1 sm:gap-4 sm:px-2">
          <div
            className={cn('relative shrink-0', !model.needsImage && 'hidden')}
          >
            <button
              type="button"
              onClick={() => {
                if (!requireSignIn()) fileRef.current?.click();
              }}
              disabled={upload.isPending}
              className="focus-visible:ring-ring bg-secondary hover:bg-border flex h-24 w-18 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-md text-xs font-medium transition-colors outline-none focus-visible:ring-2 sm:w-24"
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
                className="bg-foreground text-background absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full"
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
            className="placeholder:text-muted-foreground h-24 min-w-0 flex-1 resize-none bg-transparent pt-1 text-base leading-relaxed outline-none sm:text-xl sm:leading-relaxed"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 sm:px-1 sm:pb-1">
          <Chip
            label={m['composer.model']()}
            value={model.model}
            options={options.map((option) => option.model)}
            format={(id) => findGenerationModel(mode, id)?.label ?? id}
            onChange={(id) => {
              setModelId(id);
              setChosen({});
            }}
          />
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
          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            <span
              aria-live="polite"
              className="text-muted-foreground inline-flex items-center gap-1.5 text-sm font-medium tabular-nums"
            >
              <Coins className="size-4" />
              {cost === 1
                ? m['composer.cost_one']()
                : m['composer.cost']({ count: cost })}
            </span>
            <button
              type="submit"
              disabled={generate.isPending || upload.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring inline-flex h-12 items-center gap-2 rounded-md px-6 font-semibold transition-colors outline-none focus-visible:ring-2 disabled:opacity-60"
            >
              {generate.isPending ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <ArrowUp className="size-4" />
              )}
              {generate.isPending
                ? m['composer.generating']()
                : model.media === 'video'
                  ? m['composer.generate_video']()
                  : m['composer.generate_image']()}
            </button>
          </div>
        </div>
      </form>
      {model.mode === 'image-to-video' && !model.aspectRatios && (
        <p className="text-muted-foreground mt-3 text-sm">
          {m['composer.animate_hint']()}
        </p>
      )}
    </div>
  );
}
