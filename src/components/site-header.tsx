'use client';

import { useState } from 'react';
import { Menu, X } from 'lucide-react';

import { useSession } from '@/core/auth/client';
import { Link } from '@/core/i18n/navigation';
import { envConfigs } from '@/config';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { LocaleSelector } from '@/components/locale-selector';
import { SiteUserMenu } from '@/components/site-user-menu';

export interface NavLink {
  href: string;
  label: string;
  /** Open in a new tab. Off-site (http) hrefs always open in a new tab. */
  external?: boolean;
}

/** Off-site URLs render as plain <a>; internal paths use the locale-aware Link. */
const isExternalHref = (href: string) => /^https?:\/\//.test(href);

const ctaClass =
  'bg-foreground text-background hover:bg-foreground/85 focus-visible:ring-ring inline-flex h-10 items-center rounded-md px-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-2';

export function SiteHeader({
  navLinks,
  ctaHref = '/settings',
  tinted,
}: {
  navLinks?: NavLink[];
  /** Where the main button leads. */
  ctaHref?: string;
  /** Sit on the muted ground instead of the page background. */
  tinted?: boolean;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data: session } = useSession();
  const user = session?.user;

  return (
    <header
      className={cn(
        'text-foreground sticky top-0 z-50 w-full',
        tinted ? 'bg-muted' : 'bg-background'
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-10 px-4 sm:px-6 min-[83rem]:px-0">
        {/* Brand. It and the actions share the spare width, which centres the nav. */}
        <Link href="/" className="flex items-center gap-2.5 md:flex-1">
          <img src={envConfigs.app_logo} alt="" className="size-8" />
          <span className="wordmark text-lg whitespace-nowrap">
            {envConfigs.app_name}
          </span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-7 whitespace-nowrap md:flex">
          {navLinks?.map((link) =>
            isExternalHref(link.href) ? (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground/85 hover:text-foreground text-[0.95rem] font-medium transition-colors"
              >
                {link.label}
              </a>
            ) : (
              <Link
                key={link.href}
                href={link.href}
                target={link.external ? '_blank' : undefined}
                className="text-foreground/85 hover:text-foreground text-[0.95rem] font-medium transition-colors"
              >
                {link.label}
              </Link>
            )
          )}
        </nav>

        {/* Desktop actions */}
        <div className="hidden flex-1 items-center justify-end gap-3 md:flex">
          <LocaleSelector />
          {user ? (
            <SiteUserMenu
              name={user.name || 'User'}
              email={user.email}
              image={user.image}
            />
          ) : (
            <>
              <Link
                href="/sign-in"
                className="hover:bg-secondary focus-visible:ring-ring inline-flex h-10 items-center rounded-md px-4 text-sm font-semibold outline-none focus-visible:ring-2"
              >
                {m['common.sign.sign_in_title']()}
              </Link>
              <Link href={ctaHref} className={ctaClass}>
                {m['common.nav.get_started']()}
              </Link>
            </>
          )}
        </div>

        {/* Mobile toggle */}
        <button
          className="ml-auto p-2 md:hidden"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="border-border border-t px-4 pt-2 pb-4 md:hidden">
          <nav className="flex flex-col gap-2">
            {navLinks?.map((link) =>
              isExternalHref(link.href) ? (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:bg-accent rounded-md px-3 py-2.5 text-base font-medium transition-colors"
                  onClick={() => setMobileOpen(false)}
                >
                  {link.label}
                </a>
              ) : (
                <Link
                  key={link.href}
                  href={link.href}
                  target={link.external ? '_blank' : undefined}
                  className="hover:bg-accent rounded-md px-3 py-2.5 text-base font-medium transition-colors"
                  onClick={() => setMobileOpen(false)}
                >
                  {link.label}
                </Link>
              )
            )}
          </nav>
          <div className="border-border mt-3 flex items-center gap-2 border-t pt-3">
            <LocaleSelector />
            <div className="flex-1" />
            {user ? (
              <SiteUserMenu
                name={user.name || 'User'}
                email={user.email}
                image={user.image}
              />
            ) : (
              <Link
                href={ctaHref}
                className={ctaClass}
                onClick={() => setMobileOpen(false)}
              >
                {m['common.nav.get_started']()}
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
