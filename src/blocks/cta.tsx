import { m } from '@/paraglide/messages.js';
import { AdBand } from '@/components/ad-band';

/** Closing call to action. */
export function CTA() {
  return (
    <AdBand
      clip="smoke"
      color="#14161c"
      light
      scrim
      mediaClassName="object-[60%_50%]"
      alt={m['landing.cta.alt']()}
      title={m['landing.cta.headline']()}
      body={m['landing.cta.subheadline']()}
      cta={m['landing.cta.button']()}
      href="/create"
    />
  );
}
