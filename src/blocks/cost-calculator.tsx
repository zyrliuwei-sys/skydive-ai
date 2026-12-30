import { useId, useState } from 'react';

import {
  SAMPLE_IMAGE_CREDITS as IMAGE,
  SAMPLE_VIDEO_MODEL,
  SAMPLE_VIDEO_CREDITS as VIDEO,
} from '@/config/generation';
import { m } from '@/paraglide/messages.js';
import type { PricingPlan } from '@/components/pricing-table';
import { Button } from '@/components/ui/button';

const count = (n: number) => n.toLocaleString('en-US');

function Amount({
  label,
  value,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-lg font-medium">
          {label}
        </label>
        <output htmlFor={id} className="wordmark text-3xl">
          {count(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${(value / max) * 100}%` } as React.CSSProperties}
        className="range mt-3 w-full"
      />
    </div>
  );
}

/** Turns "how much do I make" into credits and the smallest plan that fits. */
export function CostCalculator({
  plans,
  onChoose,
}: {
  /** Monthly plans, cheapest first. */
  plans: PricingPlan[];
  onChoose: (plan: PricingPlan) => void;
}) {
  // Both sliders at max must still fit the largest plan, whatever the prices.
  const top = plans[plans.length - 1].credits ?? 0;
  const maxImages = Math.max(10, Math.floor((top * 0.4) / IMAGE / 10) * 10);
  const maxVideos = Math.max(1, Math.floor((top - maxImages * IMAGE) / VIDEO));
  const [videos, setVideos] = useState(Math.ceil(maxVideos / 3));
  const [images, setImages] = useState(Math.min(100, maxImages));
  const credits = videos * VIDEO + images * IMAGE;
  const plan =
    plans.find((p) => (p.credits ?? 0) >= credits) ?? plans[plans.length - 1];

  return (
    <div className="bg-ink text-cloud dark:bg-secondary mt-4 grid gap-10 rounded-2xl p-6 sm:p-10 lg:mt-5 lg:grid-cols-2 lg:gap-20">
      <div>
        <h3 className="display text-3xl sm:text-4xl">
          {m['landing.pricing.calc_title']()}
        </h3>
        <div className="mt-8 space-y-8">
          <Amount
            label={m['landing.pricing.calc_videos']({
              model: SAMPLE_VIDEO_MODEL.label,
            })}
            value={videos}
            max={maxVideos}
            step={1}
            onChange={setVideos}
          />
          <Amount
            label={m['landing.pricing.calc_images']()}
            value={images}
            max={maxImages}
            step={10}
            onChange={setImages}
          />
        </div>
      </div>
      <div className="flex flex-col justify-between gap-8">
        <p aria-live="polite">
          <span className="poster block text-8xl tabular-nums sm:text-[9rem]">
            {count(credits)}
          </span>
          <span className="mt-3 block text-lg">
            {m['landing.pricing.calc_result']({
              plan: plan.name,
              price: plan.price,
              credits: count(plan.credits ?? 0),
            })}
          </span>
        </p>
        <Button
          className="bg-cloud text-ink hover:bg-cloud/85 h-12 self-start px-7 text-base font-semibold"
          onClick={() => onChoose(plan)}
        >
          {m['landing.pricing.calc_choose']({ plan: plan.name })}
        </Button>
      </div>
    </div>
  );
}
