import { envConfigs } from '@/config';

/** Head for sign-in and account pages: a title of its own, kept out of search. */
export function privatePageHead(title: string) {
  return {
    meta: [
      { title: `${title} | ${envConfigs.app_name}` },
      { name: 'robots', content: 'noindex' },
    ],
  };
}
