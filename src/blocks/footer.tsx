import { getRouteApi } from '@tanstack/react-router';

import { openCookieSettings } from '@/lib/cookie-consent';
import { m } from '@/paraglide/messages.js';
import { FooterBadgeList } from '@/components/footer-badge-list';
import { SiteFooter, type FooterColumn } from '@/components/site-footer';

const rootRoute = getRouteApi('__root__');

export function Footer() {
  const cookieConsentEnabled =
    !!rootRoute.useLoaderData()?.cookieConsentEnabled;
  const columns: FooterColumn[] = [
    {
      title: m['landing.footer.create'](),
      links: [
        { label: m['landing.nav.video'](), href: '/create?media=video' },
        { label: m['landing.nav.image'](), href: '/create?media=image' },
        { label: m['landing.scenes.title'](), href: '/#scenes' },
        { label: m['landing.prompt.title'](), href: '/#prompts' },
      ],
    },
    {
      title: m['landing.footer.company'](),
      links: [
        { label: m['landing.nav.pricing'](), href: '/pricing' },
        { label: m['landing.faq.title'](), href: '/#faq' },
        {
          label: m['landing.footer.support_email'](),
          href: `mailto:${m['landing.footer.support_email']()}`,
        },
      ],
    },
    {
      title: m['landing.footer.legal'](),
      links: [
        { label: m['landing.footer.privacy'](), href: '/privacy-policy' },
        { label: m['landing.footer.terms'](), href: '/terms-of-service' },
        ...(cookieConsentEnabled
          ? [
              {
                label: m['landing.footer.cookie_settings'](),
                onClick: openCookieSettings,
              },
            ]
          : []),
      ],
    },
  ];

  return (
    <SiteFooter
      tagline={m['landing.footer.tagline']()}
      columns={columns}
      badges={<FooterBadgeList className="mt-10" />}
    />
  );
}
