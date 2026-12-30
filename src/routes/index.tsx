import { createFileRoute } from '@tanstack/react-router';

import { envConfigs } from '@/config';
import { m } from '@/paraglide/messages.js';
import { getLocale, locales, localizeUrl } from '@/paraglide/runtime.js';
import { Campaign } from '@/blocks/campaign';
import { CTA } from '@/blocks/cta';
import { FAQ, faqItems, HOME_FAQ } from '@/blocks/faq';
import { Footer } from '@/blocks/footer';
import { Header } from '@/blocks/header';
import { Hero } from '@/blocks/hero';
import { Intro } from '@/blocks/intro';
import { MakeImage } from '@/blocks/make-image';
import { MakeVideo } from '@/blocks/make-video';
import { Pricing } from '@/blocks/pricing';
import { PromptGuide } from '@/blocks/prompt-guide';
import { Scenes } from '@/blocks/scenes';
import { SupportWidget } from '@/blocks/support-widget';

function HomePage() {
  return (
    <div className="bg-background text-foreground flex min-h-screen flex-col">
      <Header tinted />
      <main>
        <Hero />
        <Campaign />
        <MakeVideo />
        <Scenes />
        <MakeImage />
        <Intro />
        <PromptGuide />
        <Pricing />
        <FAQ />
        <CTA />
      </main>
      <Footer />
      <SupportWidget />
    </div>
  );
}

export const Route = createFileRoute('/')({
  loader: () => ({ locale: getLocale() }),
  head: ({ loaderData }) => {
    const locale = loaderData?.locale ?? 'en';
    const urlFor = (loc: string) =>
      localizeUrl(`${envConfigs.app_url}/`, { locale: loc as any }).href;
    const title = `${m['landing.metadata.title']({}, { locale: locale as any })} | ${envConfigs.app_name}`;
    const description = m['landing.metadata.description'](
      {},
      { locale: locale as any }
    );
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: urlFor(locale) },
        { property: 'og:image', content: `${envConfigs.app_url}/media/og.jpg` },
        { name: 'twitter:card', content: 'summary_large_image' },
      ],
      links: [
        { rel: 'canonical', href: urlFor(locale) },
        ...locales.map((loc) => ({
          rel: 'alternate',
          hrefLang: loc,
          href: urlFor(loc),
        })),
        { rel: 'alternate', hrefLang: 'x-default', href: urlFor('en') },
      ],
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'WebApplication',
                name: envConfigs.app_name,
                url: urlFor(locale),
                description,
                applicationCategory: 'MultimediaApplication',
                operatingSystem: 'Web',
              },
              {
                '@type': 'FAQPage',
                mainEntity: faqItems(HOME_FAQ).map((item) => ({
                  '@type': 'Question',
                  name: item.question,
                  acceptedAnswer: { '@type': 'Answer', text: item.answer },
                })),
              },
            ],
          }),
        },
      ],
    };
  },
  component: HomePage,
});
