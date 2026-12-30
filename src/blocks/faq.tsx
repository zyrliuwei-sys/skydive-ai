import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

import { tDynamic } from '@/core/i18n/dynamic';
import { modelsByMode, type GenerationMode } from '@/config/generation';
import { m } from '@/paraglide/messages.js';
import { LoopVideo } from '@/components/loop-video';

export const HOME_FAQ = [
  'myself',
  'footage',
  'length',
  'cost',
  'failed',
  'time',
  'post',
  'other',
];
export const PRICING_FAQ = ['credits', 'cost', 'failed'];

/** The picture beside the list follows the open question. */
const PICTURES: Record<string, string> = {
  myself: 'beachwalk',
  footage: 'detective',
  length: 'fireworks',
  cost: 'pizza',
  credits: 'pizza',
  failed: 'kitten',
  time: 'swamp',
  post: 'golf',
  other: 'paper',
};

/** Cheapest run of a tool, so the answer follows the catalog. */
const lowest = (mode: GenerationMode) => {
  const n = Math.min(...modelsByMode[mode].map((model) => model.cost({})));
  return n === 1
    ? m['landing.pricing.cost_credit']()
    : n.toLocaleString('en-US');
};

export function faqItems(keys: string[]) {
  return keys.map((key) => ({
    question: tDynamic(`landing.faq.${key}.question`),
    answer:
      key === 'cost'
        ? m['landing.faq.cost.answer']({
            video: lowest('text-to-video'),
            photo: lowest('image-to-video'),
            image: lowest('text-to-image'),
            edit: lowest('image-edit'),
          })
        : tDynamic(`landing.faq.${key}.answer`),
  }));
}

/**
 * Native disclosure elements: every answer is in the served page, so search
 * engines and find-in-page see it while it is closed.
 */
export function FAQ({
  keys = HOME_FAQ,
  title = m['landing.faq.title'](),
  description = m['landing.faq.description'](),
}: {
  keys?: string[];
  title?: string;
  description?: string;
}) {
  const [open, setOpen] = useState(keys[0]);
  const picture = PICTURES[open] ?? 'paper';

  return (
    <section id="faq" className="scroll-mt-16 px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[5fr_7fr] lg:gap-20">
        <div>
          <h2 className="display text-[2.75rem] sm:text-6xl">{title}</h2>
          <p className="text-muted-foreground mt-4 text-lg">{description}</p>
          <LoopVideo
            key={picture}
            src={`/media/${picture}.mp4`}
            poster={`/media/${picture}.jpg`}
            className="animate-in fade-in mt-10 aspect-[4/5] rounded-2xl duration-500 motion-reduce:animate-none max-lg:hidden"
          />
        </div>
        <div className="divide-y">
          {faqItems(keys).map((item, i) => (
            <details
              key={item.question}
              name="faq"
              open={i === 0}
              onToggle={(e) => {
                if (e.currentTarget.open) setOpen(keys[i]);
              }}
              className="group"
            >
              <summary className="focus-visible:ring-ring flex cursor-pointer list-none items-center justify-between gap-6 rounded-md py-5 text-xl font-semibold tracking-tight outline-none focus-visible:ring-2 sm:py-6 sm:text-2xl [&::-webkit-details-marker]:hidden">
                {item.question}
                <ChevronDown className="text-muted-foreground size-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <p className="text-muted-foreground max-w-[60ch] pb-7 text-lg leading-relaxed">
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
