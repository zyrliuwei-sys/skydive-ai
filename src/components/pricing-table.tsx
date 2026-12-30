'use client';

import { useState, type ComponentType, type SVGProps } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check } from 'lucide-react';

import { apiPost } from '@/lib/api-client';
import { track } from '@/lib/track';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Button } from '@/components/ui/button';

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

export type PricingFeature =
  string | { icon?: IconComponent; label: string; tooltip?: string };

export interface PricingPlan {
  id: string;
  name: string;
  description?: string;
  price: string;
  originalPrice?: string;
  /** Shown under the price, e.g. what is charged and when. */
  priceNote?: string;
  currency?: string;
  interval?: string;
  featured?: boolean;
  badge?: string;
  features: PricingFeature[];
  buttonText?: string;
  productId?: string;
  productName?: string;
  paymentProvider?: string;
  priceInCents?: number;
  credits?: number;
  creditsValidDays?: number;
  plan?: {
    name: string;
    interval: string;
    intervalCount: number;
  };
}

export interface PricingGroup {
  key: string;
  label: string;
  plans: PricingPlan[];
}

export function PricingTable({
  groups,
  onCheckout,
}: {
  groups: PricingGroup[];
  onCheckout?: (plan: PricingPlan) => void;
}) {
  const [activeGroup, setActiveGroup] = useState(groups[0]?.key || '');
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const currentGroup = groups.find((g) => g.key === activeGroup) || groups[0];

  const checkoutMutation = useMutation({
    mutationFn: (plan: PricingPlan) =>
      apiPost<{ checkout_url?: string }>('/api/payment/checkout', {
        product_id: plan.productId,
        product_name: plan.productName || plan.name,
        plan_name: plan.plan?.name || plan.name,
        price: plan.priceInCents,
        currency: plan.currency || 'usd',
        type: plan.plan ? 'subscription' : 'one-time',
        description: plan.name,
        plan: plan.plan,
        credits: plan.credits,
        credits_valid_days: plan.creditsValidDays,
        payment_provider: plan.paymentProvider || 'stripe',
        // Land on the order list so the user sees the payment they just made,
        // in the language they paid in.
        redirect: '/settings/payments',
        locale: getLocale(),
      }),
    onSuccess: (data) => {
      if (data?.checkout_url) {
        window.location.href = data.checkout_url;
      }
    },
    onSettled: () => {
      setLoadingId(null);
    },
  });

  function handleCheckout(plan: PricingPlan) {
    // Shows in the admin user timeline; ignored for signed-out visitors.
    track('plan_selected', {
      plan: plan.id,
      product: plan.productId ?? null,
      interval: plan.plan?.interval ?? plan.interval ?? null,
    });
    if (onCheckout) {
      onCheckout(plan);
      return;
    }

    if (!plan.productId || !plan.priceInCents) return;

    setLoadingId(plan.id);
    checkoutMutation.mutate(plan);
  }

  return (
    <div className="space-y-6">
      {groups.length > 1 && (
        <div className="bg-card inline-flex rounded-lg p-1">
          {groups.map((group) => (
            <button
              key={group.key}
              type="button"
              aria-pressed={activeGroup === group.key}
              onClick={() => setActiveGroup(group.key)}
              className={cn(
                'focus-visible:ring-ring h-10 rounded-[calc(var(--radius-md)-3px)] px-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 sm:px-6',
                activeGroup === group.key
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {group.label}
            </button>
          ))}
        </div>
      )}

      <div
        className={cn(
          'grid gap-4 lg:gap-5',
          currentGroup?.plans.length === 2
            ? 'lg:grid-cols-2'
            : currentGroup?.plans.length === 3
              ? 'lg:grid-cols-3'
              : 'lg:grid-cols-4'
        )}
      >
        {currentGroup?.plans.map((plan) => (
          <div
            key={plan.id}
            className={cn(
              'flex flex-col rounded-2xl p-6 sm:p-8',
              plan.featured
                ? 'bg-primary text-primary-foreground [&_.text-muted-foreground]:text-current'
                : 'bg-card'
            )}
          >
            {plan.name && <p className="text-2xl font-semibold">{plan.name}</p>}
            {plan.description && (
              <p className="text-muted-foreground mt-1">{plan.description}</p>
            )}

            <div className="mt-8 flex flex-wrap items-baseline gap-x-2">
              <span className="poster text-7xl sm:text-8xl">{plan.price}</span>
              {plan.interval && (
                <span className="text-muted-foreground">/{plan.interval}</span>
              )}
              {plan.originalPrice && (
                <span className="text-muted-foreground line-through">
                  {plan.originalPrice}
                </span>
              )}
            </div>
            {plan.priceNote && (
              <p className="text-muted-foreground mt-2">{plan.priceNote}</p>
            )}

            <ul className="mt-8 mb-9 space-y-3">
              {plan.features.map((feature, i) => {
                const isObj = typeof feature !== 'string';
                const Icon: IconComponent = (isObj && feature.icon) || Check;
                const label = isObj ? feature.label : feature;
                return (
                  <li key={i} className="flex items-start gap-3">
                    <Icon className="text-muted-foreground mt-1 size-4 shrink-0" />
                    <span>{label}</span>
                  </li>
                );
              })}
            </ul>

            <Button
              variant={plan.featured ? 'default' : 'secondary'}
              className={cn(
                'mt-auto h-12 w-full text-base font-semibold',
                plan.featured && 'bg-cloud text-ink hover:bg-cloud/85'
              )}
              onClick={() => handleCheckout(plan)}
              disabled={loadingId === plan.id}
            >
              {loadingId === plan.id
                ? m['common.pricing.processing']()
                : plan.buttonText || m['common.pricing.get_started']()}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
