import { useEffect } from 'react';

import { usePathname } from '@/core/i18n/navigation';
import { safeEmbedSetting } from '@/lib/embed-ids';

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[][] };

// Account and admin pages show orders, API keys and other people's data, so
// session recording never runs there.
const PRIVATE_PATH = /^\/(admin|settings)(\/|$)/;

/**
 * Microsoft Clarity (heatmaps and session recordings). Loaded from an effect
 * rather than a <script> tag: it must wait for the cookie choice, and skip the
 * private pages. It sets cookies, so with the banner on it needs an "accept".
 */
export function Clarity({
  projectId: raw,
  allowed,
  consentMode = false,
}: {
  projectId: string;
  allowed: boolean;
  consentMode?: boolean;
}) {
  const projectId = safeEmbedSetting('clarity_project_id', raw);
  const active =
    !!projectId && allowed && !PRIVATE_PATH.test(usePathname() || '/');

  useEffect(() => {
    const w = window as unknown as { clarity?: ClarityFn };
    const loaded = !!document.getElementById('clarity-loader');
    if (!active) {
      // Stays off until the next full page load. Pausing instead would record
      // whatever was on the private page once resumed.
      if (loaded) w.clarity?.('stop');
      return;
    }
    if (loaded) return;
    const queue: ClarityFn = (...args) => {
      (queue.q ??= []).push(args);
    };
    w.clarity ??= queue;
    const script = document.createElement('script');
    script.id = 'clarity-loader';
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${projectId}`;
    document.head.appendChild(script);
    if (consentMode) {
      w.clarity?.('consentv2', {
        ad_Storage: 'denied',
        analytics_Storage: 'granted',
      });
    }
  }, [active, projectId, consentMode]);

  return null;
}
