import { createFileRoute } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';

import { Link } from '@/core/i18n/navigation';
import { envConfigs } from '@/config';
import { m } from '@/paraglide/messages.js';
import { getLocale, locales, localizeUrl } from '@/paraglide/runtime.js';
import { Footer } from '@/blocks/footer';
import { Header } from '@/blocks/header';
import { BlogCard } from '@/components/blog-card';
import { formatPostDate } from '@/content/posts';
import { getBlogPostsFn, getGuestPostsOpenFn } from '@/content/posts/server';

export const Route = createFileRoute('/blog/')({
  loader: async () => {
    const locale = getLocale();
    const [{ posts, empty }, guestPostsOpen] = await Promise.all([
      getBlogPostsFn({ data: { locale } }),
      getGuestPostsOpenFn(),
    ]);
    return { locale, posts, empty, guestPostsOpen };
  },
  head: ({ loaderData }) => {
    const locale = loaderData?.locale;
    const urlFor = (loc: string) =>
      localizeUrl(`${envConfigs.app_url}/blog`, { locale: loc as any }).href;
    return {
      meta: [
        {
          title: `${m['blog.title']({}, { locale: locale as any })} | ${envConfigs.app_name}`,
        },
        {
          name: 'description',
          content: m['blog.description']({}, { locale: locale as any }),
        },
        // An empty blog stays out of search (and the sitemap) until a post is up.
        ...(loaderData?.empty ? [{ name: 'robots', content: 'noindex' }] : []),
      ],
      links: [
        { rel: 'canonical', href: urlFor(locale ?? 'en') },
        ...locales.map((loc) => ({
          rel: 'alternate',
          hrefLang: loc,
          href: urlFor(loc),
        })),
      ],
    };
  },
  component: BlogPage,
});

function BlogPage() {
  const { locale, posts, guestPostsOpen } = Route.useLoaderData();

  return (
    <div className="bg-background text-foreground flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 px-4 py-14 sm:px-6 sm:py-20 min-[83rem]:px-0">
        <div className="mx-auto max-w-7xl">
          <div className="mb-14">
            <h1 className="display text-4xl sm:text-6xl">
              {m['blog.title']()}
            </h1>
            <p className="text-muted-foreground mt-4 max-w-xl text-lg">
              {m['blog.description']()}
            </p>
            {guestPostsOpen && (
              <Link
                href="/guest-post"
                className="text-muted-foreground hover:text-foreground mt-4 inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
              >
                {m['blog.write_for_us']()}
                <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>
          {posts.length === 0 ? (
            <p className="text-lg">{m['blog.no_posts']()}</p>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <BlogCard
                  key={post.slug}
                  href={`/blog/${post.slug}`}
                  title={post.title}
                  description={post.description}
                  image={post.image}
                  date={formatPostDate(post.createdAt, locale)}
                  authorName={post.authorName}
                  authorImage={post.authorImage}
                  badge={post.sponsored ? m['blog.sponsored']() : undefined}
                />
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
