'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Clapperboard, Coins, Images } from 'lucide-react';
import { toast } from 'sonner';

import { useSession } from '@/core/auth/client';
import { useRouter } from '@/core/i18n/navigation';
import {
  SAMPLE_IMAGE_CREDITS,
  SAMPLE_VIDEO_CREDITS,
  SAMPLE_VIDEO_MODEL,
} from '@/config/generation';
import { pricingCatalog } from '@/config/pricing';
import { apiPost } from '@/lib/api-client';
import { currentPathWithQuery } from '@/lib/redirect';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { usePublicConfig } from '@/hooks/use-public-config';
import { CostCalculator } from '@/blocks/cost-calculator';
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
    // Yearly plans show their monthly equivalent; the note states the charge.
    price: monthly ? dollars(p.priceInCents / 12) : dollars(p.priceInCents),
    originalPrice: monthly ? dollars(monthly.priceInCents) : undefined,
    priceNote: monthly
      ? m['landing.pricing.billed_yearly']({ price: dollars(p.priceInCents) })
      : undefined,
    interval: p.plan ? 'mo' : undefined,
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
          count: count(Math.floor(p.credits / SAMPLE_VIDEO_CREDITS)),
          model: SAMPLE_VIDEO_MODEL.label,
        }),
      },
      {
        icon: Images,
        label: m['landing.pricing.feature_images']({
          count: count(Math.floor(p.credits / SAMPLE_IMAGE_CREDITS)),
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

/** `page` renders it as the body of /pricing, with the page's own heading. */
export function Pricing({ page }: { page?: boolean } = {}) {
  const Heading = page ? 'h1' : 'h2';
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

    if (configsData && enabledProviders.length === 0) {
      toast.error(m['landing.pricing.checkout_unavailable']());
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
    <section
      id="pricing"
      className="bg-muted scroll-mt-16 px-4 py-20 sm:px-6 sm:py-28"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mb-10">
          <Heading className="display text-[2.75rem] sm:text-7xl">
            {m['landing.pricing.title']()}
          </Heading>
          <p className="text-muted-foreground mt-4 text-lg">
            {m['landing.pricing.description']()}
          </p>
        </div>
        <PricingTable groups={groups} onCheckout={handleCheckout} />
        <CostCalculator plans={groups[0].plans} onChoose={handleCheckout} />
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
        price={
          pendingPlan?.priceInCents
            ? dollars(pendingPlan.priceInCents)
            : undefined
        }
      />
    </section>
  );
}
