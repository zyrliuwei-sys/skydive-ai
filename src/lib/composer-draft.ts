import type { GenerationMedia } from '@/config/generation';

export interface ComposerDraft {
  media: GenerationMedia;
  prompt: string;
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
      media: draft.media === 'image' ? 'image' : 'video',
      prompt: draft.prompt,
    };
  } catch {
    return null;
  }
}
