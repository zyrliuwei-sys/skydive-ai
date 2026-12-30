import {
  GENERATION_MODES,
  type GenerationMode,
  type GenerationSettings,
} from '@/config/generation';

export interface ComposerDraft {
  mode: GenerationMode;
  prompt: string;
  model?: string;
  settings?: GenerationSettings;
}

const KEY = 'composer-draft';

/** Keep what a signed-out visitor typed while they sign in. */
export function saveDraft(draft: ComposerDraft) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Storage blocked: they retype it.
  }
}

/** Read the draft once. */
export function takeDraft(): ComposerDraft | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const draft = raw ? JSON.parse(raw) : null;
    if (typeof draft?.prompt !== 'string') return null;
    return {
      mode: GENERATION_MODES.includes(draft.mode)
        ? draft.mode
        : 'text-to-video',
      prompt: draft.prompt,
      model: draft.model,
      settings: draft.settings,
    };
  } catch {
    return null;
  }
}
