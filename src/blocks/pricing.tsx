'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Clapperboard, Coins, Images } from 'lucide-react';
import { toast } from 'sonner';

import { useSession } from '@/core/auth/client';
import { tDynamic } from '@/core/i18n/dynamic';
import { useRouter } from '@/core/i18n/navigation';
import { generationModels } from '@/config/generation';
import { pricingCatalog } from '@/config/pricing';
import { apiPost } from '@/lib/api-client';
import { currentPathWithQuery } from '@/lib/redirect';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { usePublicConfig } from '@/hooks/use-public-config';
import {
  PaymentProviderModal,
  type PaymentProvider,
} from '@/components/payment-provider-modal';
import {
  PricingTable,
  type PricingGroup,
  type PricingPlan,
} from '@/components/pricing-table';

const ALL_PROVIDERS: PaymentProvider[] = [
  'stripe',
  'creem',
  'paypal',
  'alipay',
  'wechat',
];

// What a credit balance buys, worked out from the generation catalog.
const VIDEO_COST = generationModels['text-to-video'].cost({
  resolution: '720p',
  duration: 5,
});
const IMAGE_COST = generationModels['text-to-image'].cost({});
const count = (n: number) => n.toLocaleString('en-US');
const dollars = (cents: number) => `$${count(cents / 100)}`;

function toPlan(
  productId: string,
  opts: { description: string; featured?: boolean; monthlyId?: string }
): PricingPlan {
  const p = pricingCatalog[productId];
  const credits = { count: count(p.credits) };
  const monthly = opts.monthlyId ? pricingCatalog[opts.monthlyId] : undefined;
  return {
    id: productId.replace('_', '-'),
    name: p.planName,
    description: opts.description,
    price: dollars(p.priceInCents),
    originalPrice: monthly ? dollars(monthly.priceInCents * 12) : undefined,
    interval: p.plan ? (monthly ? 'yr' : 'mo') : undefined,
    featured: opts.featured,
    features: [
      {
        icon: Coins,
        label: !p.plan
          ? m['landing.pricing.feature_credits_pack'](credits)
          : monthly
            ? m['landing.pricing.feature_credits_year'](credits)
            : m['landing.pricing.feature_credits_month'](credits),
      },
      {
        icon: Clapperboard,
        label: m['landing.pricing.feature_videos']({
          count: count(Math.floor(p.credits / VIDEO_COST)),
        }),
      },
      {
        icon: Images,
        label: m['landing.pricing.feature_images']({
          count: count(Math.floor(p.credits / IMAGE_COST)),
        }),
      },
      { label: m['landing.pricing.feature_tools']() },
    ],
    productId,
    priceInCents: p.priceInCents,
    currency: p.currency,
    credits: p.credits,
    plan: p.plan,
    buttonText: p.plan ? undefined : m['landing.pricing.buy_pack'](),
  };
}

function pricingGroups(): PricingGroup[] {
  const tiers = [
    { id: 'starter', description: m['landing.pricing.starter_desc']() },
    { id: 'pro', description: m['landing.pricing.pro_desc'](), featured: true },
    { id: 'enterprise', description: m['landing.pricing.enterprise_desc']() },
  ];
  return [
    {
      key: 'monthly',
      label: m['landing.pricing.monthly'](),
      plans: tiers.map((t) => toPlan(`${t.id}_monthly`, t)),
    },
    {
      key: 'yearly',
      label: m['landing.pricing.yearly'](),
      plans: tiers.map((t) =>
        toPlan(`${t.id}_yearly`, { ...t, monthlyId: `${t.id}_monthly` })
      ),
    },
    {
      key: 'packs',
      label: m['landing.pricing.packs'](),
      plans: ['pack_small', 'pack_medium', 'pack_large'].map((id) =>
        toPlan(id, { description: m['landing.pricing.pack_desc']() })
      ),
    },
  ];
}

/** Credit price of each tool, read from the generation catalog. */
function RunCosts() {
  const price = (n: number) =>
    n === 1
      ? m['landing.pricing.cost_credit']()
      : m['landing.pricing.cost_credits']({ count: count(n) });
  const rows = Object.values(generationModels).flatMap((model) =>
    (model.resolutions ?? [undefined]).map((resolution) => ({
      key: `${model.mode}-${resolution}`,
      name: tDynamic(
        `landing.workflows.${model.mode.replaceAll('-', '_')}.tab`
      ),
      detail: [model.label, resolution].filter(Boolean).join(', '),
      prices: (model.durations ?? [undefined]).map((duration) => ({
        key: String(duration),
        length: duration
          ? m['landing.pricing.cost_seconds']({ seconds: duration })
          : null,
        price: price(model.cost({ resolution, duration })),
      })),
    }))
  );
  return (
    <div className="mt-16">
      <h3 className="display text-3xl">{m['landing.pricing.costs_title']()}</h3>
      <dl className="divide-border mt-5 divide-y">
        {rows.map((row) => (
          <div
            key={row.key}
            className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <dt>
              <span className="font-semibold">{row.name}</span>{' '}
              <span className="text-muted-foreground">{row.detail}</span>
            </dt>
            <dd className="flex flex-wrap gap-x-8 gap-y-1 tabular-nums">
              {row.prices.map((p) => (
                <span key={p.key}>
                  {p.length && (
                    <span className="text-muted-foreground">{p.length} </span>
                  )}
                  {p.price}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function Pricing({ title }: { title?: string } = {}) {
  const router = useRouter();
  const { data: session } = useSession();

  const { data: configsData } = usePublicConfig();
  const configs = configsData ?? {};
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingPlan, setPendingPlan] = useState<PricingPlan | null>(null);
  const [loadingProvider, setLoadingProvider] =
    useState<PaymentProvider | null>(null);

  const enabledProviders = useMemo<PaymentProvider[]>(
    () => ALL_PROVIDERS.filter((p) => configs[`${p}_enabled`] === 'true'),
    [configs]
  );

  const groups = pricingGroups();

  const checkoutMutation = useMutation({
    mutationFn: ({
      plan,
      provider,
    }: {
      plan: PricingPlan;
      provider: PaymentProvider;
    }) =>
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
        payment_provider: provider,
        // Land on the order list so the user sees the payment they just made.
        redirect: '/settings/payments',
        locale: getLocale(),
      }),
    onSuccess: (data) => {
      if (!data?.checkout_url) {
        toast.error('Checkout failed');
        setLoadingProvider(null);
        return;
      }
      window.location.href = data.checkout_url;
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Checkout failed');
      setLoadingProvider(null);
    },
  });

  function startCheckout(plan: PricingPlan, provider: PaymentProvider) {
    setLoadingProvider(provider);
    checkoutMutation.mutate({ plan, provider });
  }

  async function handleCheckout(plan: PricingPlan) {
    if (!session?.user) {
      const callbackUrl = encodeURIComponent(currentPathWithQuery('/pricing'));
      router.push(`/sign-in?callbackUrl=${callbackUrl}`);
      return;
    }

    const selectEnabled = configs.select_payment_enabled === 'true';
    const defaultProvider = (configs.default_payment_provider ||
      enabledProviders[0] ||
      'stripe') as PaymentProvider;

    if (selectEnabled && enabledProviders.length > 1) {
      setPendingPlan(plan);
      setModalOpen(true);
      return;
    }

    await startCheckout(plan, defaultProvider);
  }

  function handleProviderSelect(provider: PaymentProvider) {
    if (!pendingPlan) return;
    startCheckout(pendingPlan, provider);
  }

  return (
    <section id="pricing" className="px-4 py-16 sm:px-6 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 text-center">
          <h2 className="display text-5xl sm:text-6xl">
            {title ?? m['landing.pricing.title']()}
          </h2>
          <p className="text-muted-foreground mt-3 text-lg">
            {m['landing.pricing.description']()}
          </p>
        </div>
        <PricingTable groups={groups} onCheckout={handleCheckout} />
        <RunCosts />
      </div>

      <PaymentProviderModal
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) {
            setPendingPlan(null);
            setLoadingProvider(null);
          }
        }}
        providers={enabledProviders.length ? enabledProviders : ['stripe']}
        loadingProvider={loadingProvider}
        onSelect={handleProviderSelect}
        planName={pendingPlan?.name}
        price={pendingPlan?.price}
      />
    </section>
  );
}
