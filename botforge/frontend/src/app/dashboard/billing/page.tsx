'use client';
import useSWR from 'swr';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Check, CreditCard, ExternalLink, Zap } from 'lucide-react';
import { billingApi } from '../../../lib/api';
import { useAuthStore } from '../../../store/auth';
import { format } from 'date-fns';
import { clsx } from 'clsx';

const TIER_COLORS: Record<string, string> = {
  free: 'border-surface-4',
  hobby: 'border-blue-700',
  pro: 'border-brand-600',
  business: 'border-purple-600',
};

export default function BillingPage() {
  const { user, loadUser } = useAuthStore();
  const searchParams = useSearchParams();
  const [checkoutLoading, setCheckoutLoading] = useState('');
  const [portalLoading, setPortalLoading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const { data: plans } = useSWR('billing-plans', () => billingApi.plans().then(r => r.data));
  const { data: sub } = useSWR('billing-sub', () => billingApi.subscription().then(r => r.data));
  const { data: invoices } = useSWR('billing-invoices', () => billingApi.invoices().then(r => r.data));

  useEffect(() => {
    if (searchParams.get('success')) setBanner('🎉 Subscription activated! Your plan has been upgraded.');
    if (searchParams.get('cancelled')) setBanner('Checkout cancelled. Your plan was not changed.');
    if (searchParams.get('upgrade')) {
      const tier = searchParams.get('upgrade');
      if (tier && tier !== 'free') startCheckout(tier);
    }
  }, []);

  const startCheckout = async (tier: string) => {
    setCheckoutLoading(tier);
    try {
      const res = await billingApi.checkout(tier);
      window.location.href = res.data.url;
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to start checkout');
    } finally {
      setCheckoutLoading('');
    }
  };

  const openPortal = async () => {
    setPortalLoading(true);
    try {
      const res = await billingApi.portal();
      window.location.href = res.data.url;
    } catch (err: any) {
      alert(err.response?.data?.error || 'Billing portal unavailable');
    } finally {
      setPortalLoading(false);
    }
  };

  const currentTier = user?.tier || 'free';

  return (
    <div className="p-8 animate-fade-in max-w-4xl">
      <h1 className="text-2xl font-bold mb-2">Billing & Plans</h1>
      <p className="text-slate-400 text-sm mb-8">Manage your subscription and view invoices.</p>

      {banner && (
        <div className="mb-6 p-4 bg-brand-950 border border-brand-700 rounded-xl text-brand-300 text-sm">
          {banner}
        </div>
      )}

      {/* Current plan summary */}
      <div className="card p-5 mb-8 flex items-center justify-between">
        <div>
          <div className="text-xs text-slate-500 mb-1">Current plan</div>
          <div className="text-xl font-bold capitalize">{currentTier}</div>
          {sub?.current_period_end && sub.status !== 'cancelled' && (
            <div className="text-xs text-slate-500 mt-1">
              Renews {format(new Date(sub.current_period_end), 'MMM d, yyyy')}
            </div>
          )}
          {sub?.cancel_at_period_end && (
            <div className="text-xs text-yellow-400 mt-1">
              Cancels at end of billing period
            </div>
          )}
        </div>
        {currentTier !== 'free' && (
          <button onClick={openPortal} disabled={portalLoading}
            className="btn-secondary text-sm flex items-center gap-2">
            <CreditCard className="w-4 h-4" />
            {portalLoading ? 'Loading...' : 'Manage billing'}
            <ExternalLink className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Plan cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {plans?.map((plan: any) => {
          const isCurrent = plan.id === currentTier;
          const isDowngrade = ['free','hobby','pro','business'].indexOf(plan.id) <
                              ['free','hobby','pro','business'].indexOf(currentTier);

          return (
            <div key={plan.id}
              className={clsx('card p-5 flex flex-col relative transition-all',
                TIER_COLORS[plan.id],
                isCurrent && 'ring-1 ring-current')}>
              {plan.popular && !isCurrent && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-brand-600 text-white text-xs font-bold px-3 py-0.5 rounded-full">
                  POPULAR
                </div>
              )}
              {isCurrent && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-green-700 text-white text-xs font-bold px-3 py-0.5 rounded-full">
                  CURRENT
                </div>
              )}

              <div className="mb-4">
                <h3 className="font-bold capitalize">{plan.name}</h3>
                <div className="mt-1.5">
                  <span className="text-2xl font-bold">${(plan.price / 100).toFixed(0)}</span>
                  <span className="text-slate-400 text-xs">/mo</span>
                </div>
              </div>

              <ul className="space-y-1.5 flex-1 mb-4">
                {plan.features.map((f: string) => (
                  <li key={f} className="flex items-start gap-1.5 text-xs text-slate-300">
                    <Check className="w-3.5 h-3.5 text-green-400 flex-shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>

              {isCurrent ? (
                <div className="text-center text-xs text-green-400 font-medium py-2">✓ Active</div>
              ) : plan.id === 'free' ? (
                <div className="text-center text-xs text-slate-500 py-2">Always free</div>
              ) : (
                <button
                  onClick={() => startCheckout(plan.id)}
                  disabled={!!checkoutLoading}
                  className={clsx('text-sm py-2 rounded-lg font-medium transition-all text-center',
                    plan.popular ? 'btn-primary' : 'btn-secondary'
                  )}
                >
                  {checkoutLoading === plan.id ? (
                    <span className="flex items-center justify-center gap-2">
                      <Zap className="w-3 h-3 animate-pulse" /> Loading...
                    </span>
                  ) : isDowngrade ? 'Downgrade' : 'Upgrade'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Invoices */}
      {invoices?.length > 0 && (
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-surface-3 text-sm font-medium">Invoice History</div>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-surface-2 border-b border-surface-3">
                {['Date', 'Amount', 'Status', ''].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-3">
              {invoices.map((inv: any) => (
                <tr key={inv.id} className="hover:bg-surface-2 transition-colors">
                  <td className="px-4 py-3 text-slate-300">
                    {format(new Date(inv.created_at), 'MMM d, yyyy')}
                  </td>
                  <td className="px-4 py-3 font-mono">${(inv.amount_cents / 100).toFixed(2)}</td>
                  <td className="px-4 py-3">
                    <span className={clsx('text-xs capitalize',
                      inv.status === 'paid' ? 'text-green-400' : 'text-yellow-400')}>
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {inv.invoice_url && (
                      <a href={inv.invoice_url} target="_blank" rel="noreferrer"
                        className="text-brand-400 hover:text-brand-300 text-xs flex items-center gap-1">
                        View <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
