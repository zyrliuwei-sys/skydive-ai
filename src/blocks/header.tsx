import { m } from '@/paraglide/messages.js';
import { SiteHeader } from '@/components/site-header';

/** `tinted` matches the header to a hero on the muted ground. */
export function Header({ tinted }: { tinted?: boolean }) {
  const navLinks = [
    { href: '/create?media=video', label: m['landing.nav.video']() },
    { href: '/create?media=image', label: m['landing.nav.image']() },
    { href: '/pricing', label: m['landing.nav.pricing']() },
  ];

  return <SiteHeader navLinks={navLinks} ctaHref="/create" tinted={tinted} />;
}
