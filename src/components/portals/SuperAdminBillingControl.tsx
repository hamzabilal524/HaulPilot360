import React, { useState } from 'react';
import { useTrucking } from '../../context/TruckingContext';
import {
  ShieldCheck,
  TrendingUp,
  Webhook,
  CheckCircle2,
  AlertTriangle,
  X,
  Code,
  Tag,
  Plus,
  RefreshCw,
  CreditCard,
  Users,
} from 'lucide-react';
import { WebhookEventRecord, AuthRole } from '../../types/trucking';

export const SuperAdminBillingControl: React.FC = () => {
  const {
    carriers,
    webhookLogs,
    paymentTransactions,
    discountCodes,
    adminUsers,
    updateAdminUser,
    billingStatus,
    adminTotals,
    refreshAdminOverview,
    updateCarrierStatus,
    showToast,
  } = useTrucking();

  const [activeTab, setActiveTab] = useState<'metrics' | 'webhooks' | 'pricing' | 'discounts' | 'carriers' | 'users'>('metrics');
  const [inspectWebhook, setInspectWebhook] = useState<WebhookEventRecord | null>(null);

  // Discount create form
  const [promoCode, setPromoCode] = useState('');
  const [promoPercentOff, setPromoPercentOff] = useState(20);
  const [promoMaxUses, setPromoMaxUses] = useState(100);
  const [promoExpiresAt, setPromoExpiresAt] = useState('');
  const [creatingPromo, setCreatingPromo] = useState(false);

  // Fixed subscription model: $10 per active truck per month.
  const totalCarriers = carriers.length;
  const activeCarriers = carriers.filter((c) => c.subscriptionStatus === 'ACTIVE').length;
  const activeTrucks = carriers.reduce(
    (sum, carrier) => sum + (carrier.subscriptionStatus === 'ACTIVE' ? (carrier.activeTruckCount ?? 0) : 0),
    0
  );
  const mrr = activeTrucks * 10;
  const arr = mrr * 12;
  const totalCollected = adminTotals?.totalRevenueCollected ?? paymentTransactions
    .filter((t) => t.status === 'SUCCEEDED')
    .reduce((sum, t) => sum + t.amount, 0);

  const handleCreateDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    setCreatingPromo(true);
    try {
      const res = await fetch('/api/admin/discounts', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: promoCode.trim().toUpperCase(),
          percentOff: Number(promoPercentOff),
          maxUses: Number(promoMaxUses),
          expiresAt: promoExpiresAt || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to create promo code.');
      setPromoCode('');
      setPromoExpiresAt('');
      await refreshAdminOverview();
      showToast('SUCCESS', 'Promo Code Created', `${data.discount.code} (${data.discount.percentOff}% off) saved.`);
    } catch (err) {
      showToast('ERROR', 'Promo Creation Failed', err instanceof Error ? err.message : 'Unable to save discount code.');
    } finally {
      setCreatingPromo(false);
    }
  };

  const handleToggleDiscount = async (id: string, active: boolean) => {
    try {
      const res = await fetch(`/api/admin/discounts/${id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active }),
      });
      if (!res.ok) throw new Error('Unable to update promo status.');
      await refreshAdminOverview();
      showToast('INFO', 'Promo Updated', `Discount code ${active ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      showToast('ERROR', 'Update Failed', err instanceof Error ? err.message : 'Request failed.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-semibold mb-2 font-mono">
            <ShieldCheck className="w-4 h-4 text-rose-400" />
            <span>CENTRAL SUPER ADMIN SaaS BILLING CONTROL</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            Subscriptions, Stripe Webhooks & Carrier Governance
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            Monitor carrier workspaces, Stripe-verified transactions and webhook events, subscription tier pricing, and promo codes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => refreshAdminOverview()}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>

          <div className="flex flex-wrap items-center p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold">
            <button
              onClick={() => setActiveTab('metrics')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeTab === 'metrics' ? 'bg-[#F28C28] text-black font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              Metrics
            </button>
            <button
              onClick={() => setActiveTab('webhooks')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                activeTab === 'webhooks' ? 'bg-[#F28C28] text-black font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Webhook className="w-3.5 h-3.5" />
              Webhooks ({webhookLogs.length})
            </button>
            <button
              onClick={() => setActiveTab('pricing')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeTab === 'pricing' ? 'bg-[#F28C28] text-black font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              Plans
            </button>
            <button
              onClick={() => setActiveTab('discounts')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeTab === 'discounts' ? 'bg-[#F28C28] text-black font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              Discounts ({discountCodes.length})
            </button>
            <button
              onClick={() => setActiveTab('carriers')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeTab === 'carriers' ? 'bg-[#F28C28] text-black font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              Carriers ({carriers.length})
            </button>
            <button
              onClick={() => setActiveTab('users')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                activeTab === 'users' ? 'bg-[#F28C28] text-black font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Users ({adminUsers.length})
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: SaaS Metrics & Transactions */}
      {activeTab === 'metrics' && (
        <div className="space-y-6">
          {/* Executive Metrics HUD */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] uppercase font-mono text-slate-400 font-bold block">Total Carriers</span>
              <span className="text-2xl font-black text-white font-mono mt-1 block">{totalCarriers}</span>
              <span className="text-[10px] text-slate-400 block mt-1">
                {adminTotals?.activeCompanies ?? activeCarriers} Active · {adminTotals?.suspendedCompanies ?? 0} Suspended
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] uppercase font-mono text-slate-400 font-bold block">Active MRR</span>
              <span className="text-2xl font-black text-[#FFAA4C] font-mono mt-1 block">${mrr.toLocaleString()}</span>
              <span className="text-[10px] text-slate-400 font-mono block mt-1">ARR ${arr.toLocaleString()}</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] uppercase font-mono text-slate-400 font-bold block">Active Subscriptions</span>
              <span className="text-2xl font-black text-emerald-400 font-mono mt-1 block">{activeCarriers}</span>
              <span className="text-[10px] text-slate-400 block mt-1">{adminTotals?.expiredSubscriptions ?? 0} Expired</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] uppercase font-mono text-slate-400 font-bold block">Active Trucks</span>
              <span className="text-2xl font-black text-amber-400 font-mono mt-1 block">{activeTrucks}</span>
              <span className="text-[10px] text-slate-400 block mt-1">$10 per truck · Drivers included</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] uppercase font-mono text-slate-400 font-bold block">Collected Rev</span>
              <span className="text-2xl font-black text-cyan-400 font-mono mt-1 block">
                ${totalCollected.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-[10px] text-slate-400 block mt-1">
                {adminTotals?.successfulPayments ?? paymentTransactions.length} Succeeded
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] uppercase font-mono text-slate-400 font-bold block">Failures & Refunds</span>
              <span className="text-2xl font-black text-rose-400 font-mono mt-1 block">
                {adminTotals?.failedPayments ?? 0} / {adminTotals?.refunds ?? 0}
              </span>
              <span className="text-[10px] text-slate-400 block mt-1">
                ${(adminTotals?.totalRefunded ?? 0).toFixed(2)} Refunded
              </span>
            </div>
          </div>

          {/* Carrier Revenue Breakdown */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#F28C28]" />
              Multi-Carrier Subscription Distribution
            </h3>
            {carriers.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-slate-950 border border-dashed border-slate-800 text-xs text-slate-400">
                No carrier workspaces registered yet. Public signups appear here immediately.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 text-xs">
                {carriers.map((car) => {
                  const truckCount = car.activeTruckCount ?? 0;
                  const fee = car.subscriptionStatus === 'ACTIVE' ? truckCount * 10 : 0;
                  return (
                    <div key={car.id} className="py-3 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-white block text-sm">{car.name}</span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          DOT #{car.dotNumber} · PER_TRUCK · MONTHLY · {truckCount} Active Trucks
                        </span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          car.subscriptionStatus === 'ACTIVE'
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                        }`}>
                          {car.subscriptionStatus}
                        </span>
                        <span className="font-mono font-black text-white text-base">${fee.toLocaleString()}/mo</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {/* Payment Transactions */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-emerald-400" />
              Verified Payment Transactions Ledger
            </h3>
            {paymentTransactions.length === 0 ? (
              <div className="p-6 text-center rounded-xl bg-slate-950 border border-dashed border-slate-800 text-xs text-slate-400">
                No Stripe payment transactions recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left font-mono">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Txn ID</th>
                      <th className="px-4 py-2.5">Carrier ID</th>
                      <th className="px-4 py-2.5">Plan / Cycle</th>
                      <th className="px-4 py-2.5">Amount</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {paymentTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="px-4 py-2.5 text-white font-bold">{tx.transactionId}</td>
                        <td className="px-4 py-2.5 text-slate-300">{tx.carrierId}</td>
                        <td className="px-4 py-2.5 text-amber-400">
                          {tx.planId} ({tx.billingCycle})
                        </td>
                        <td className="px-4 py-2.5 text-emerald-400 font-bold">
                          ${tx.amount.toFixed(2)} {tx.currency}
                        </td>
                        <td className="px-4 py-2.5">{tx.status}</td>
                        <td className="px-4 py-2.5 text-slate-400">{new Date(tx.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Authentic Stripe Webhooks Audit Log (No Simulator) */}
      {activeTab === 'webhooks' && (
        <div className="space-y-6">
          <div
            className={`p-4 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              billingStatus.stripeConfigured && billingStatus.webhookSecretConfigured
                ? 'bg-emerald-950/20 border-emerald-800/40 text-emerald-300'
                : 'bg-amber-950/20 border-amber-800/40 text-amber-200'
            }`}
          >
            <div>
              <span className="font-bold block">
                Stripe Webhook Endpoint: <code className="font-mono">POST /api/stripe/webhook</code>
              </span>
              <span className="text-slate-300">
                {billingStatus.webhookSecretConfigured
                  ? 'HMAC-SHA256 signature verification via STRIPE_WEBHOOK_SECRET is active. Unsigned or tampered payloads are rejected with HTTP 400.'
                  : `Waiting for credentials: ${billingStatus.missingKeys.join(', ')}. Real Stripe webhooks cannot be verified until these environment secrets are set.`}
              </span>
            </div>
            <span className="px-3 py-1 rounded bg-slate-900 border border-slate-700 font-mono text-[11px] shrink-0">
              Zero Simulated Events
            </span>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Webhook className="w-5 h-5 text-indigo-400" />
                Stripe Webhook Ingestion Audit ({webhookLogs.length} events)
              </h3>
              <span className="text-[11px] text-slate-400 font-mono">
                Cryptographic Signature & Idempotency Guarded
              </span>
            </div>

            {webhookLogs.length === 0 ? (
              <div className="p-10 text-center rounded-xl bg-slate-950 border border-dashed border-slate-800 text-xs text-slate-400">
                No Stripe webhook events received yet. Real events delivered to <code>/api/stripe/webhook</code> will be logged here.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-950 text-slate-400 uppercase font-mono text-[10px]">
                    <tr>
                      <th className="px-4 py-3 rounded-l-lg">Event ID</th>
                      <th className="px-4 py-3">Event Type</th>
                      <th className="px-4 py-3">Carrier ID</th>
                      <th className="px-4 py-3">Provider</th>
                      <th className="px-4 py-3">Signature</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Received</th>
                      <th className="px-4 py-3 text-right rounded-r-lg">Payload</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {webhookLogs.map((whk) => (
                      <tr key={whk.id} className="hover:bg-slate-800/50 transition-colors">
                        <td className="px-4 py-3 font-mono font-semibold text-white">{whk.eventId}</td>
                        <td className="px-4 py-3 font-mono text-[#FFAA4C] font-semibold">{whk.eventType}</td>
                        <td className="px-4 py-3 text-slate-300 font-mono">{whk.carrierId || '—'}</td>
                        <td className="px-4 py-3 text-slate-400 font-mono">{whk.provider}</td>
                        <td className="px-4 py-3">
                          {whk.signatureVerified ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-mono">
                              <CheckCircle2 className="w-3 h-3" /> VERIFIED
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30 font-mono">
                              <AlertTriangle className="w-3 h-3" /> INVALID
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              whk.status === 'PROCESSED'
                                ? 'bg-blue-500/15 text-blue-400'
                                : whk.status === 'IDEMPOTENT_IGNORED'
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-rose-500/15 text-rose-400'
                            }`}
                          >
                            {whk.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-400 font-mono text-[11px]">
                          {new Date(whk.receivedAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => setInspectWebhook(whk)}
                            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-[11px] inline-flex items-center gap-1"
                          >
                            <Code className="w-3 h-3 text-[#FFAA4C]" />
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Fixed Subscription Pricing */}
      {activeTab === 'pricing' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
            <div>
              <h3 className="text-base font-bold text-white">Fixed Subscription Pricing</h3>
              <p className="text-xs text-slate-400 mt-1">
                One transparent subscription model for every carrier workspace.
              </p>
            </div>
            <div className="rounded-2xl bg-slate-950 border border-slate-700 p-6">
              <span className="text-xs font-mono text-blue-300 font-bold">PER_TRUCK · MONTHLY</span>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-5xl font-black text-white">$10</span>
                <span className="text-sm text-slate-400">per active truck / month</span>
              </div>
              <ul className="mt-5 space-y-3 text-sm text-slate-300">
                <li>Drivers included at no additional charge</li>
                <li>Billing quantity follows active truck count</li>
                <li>Monthly billing only</li>
                <li>No free trial</li>
                <li>No additional subscription plans</li>
              </ul>
            </div>
          </div>
        </div>
      )}
      {/* TAB 4: Discount Codes */}
      {activeTab === 'discounts' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#F28C28]" />
              Create Promotional Discount Code
            </h3>
            <form onSubmit={handleCreateDiscount} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Promo Code *</label>
                <input
                  type="text"
                  required
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="FLEET20"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Percent Off (%) *</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={promoPercentOff}
                  onChange={(e) => setPromoPercentOff(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Max Redemptions</label>
                <input
                  type="number"
                  min={1}
                  value={promoMaxUses}
                  onChange={(e) => setPromoMaxUses(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Expires At (Optional)</label>
                <input
                  type="date"
                  value={promoExpiresAt}
                  onChange={(e) => setPromoExpiresAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={creatingPromo}
                  className="w-full py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  {creatingPromo ? 'Saving...' : 'Create Code'}
                </button>
              </div>
            </form>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <h4 className="text-sm font-bold text-white mb-3">Active & Archived Discount Codes</h4>
            {discountCodes.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-slate-950 border border-dashed border-slate-800 text-xs text-slate-400">
                No promotional discount codes configured yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left font-mono">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Discount</th>
                      <th className="px-4 py-2.5">Redemptions</th>
                      <th className="px-4 py-2.5">Expires</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {discountCodes.map((d) => (
                      <tr key={d.id}>
                        <td className="px-4 py-2.5 font-bold text-amber-400">{d.code}</td>
                        <td className="px-4 py-2.5 text-white">{d.percentOff}% OFF</td>
                        <td className="px-4 py-2.5 text-slate-300">
                          {d.usedCount} / {d.maxUses}
                        </td>
                        <td className="px-4 py-2.5 text-slate-400">{d.expiresAt || 'No expiry'}</td>
                        <td className="px-4 py-2.5">
                          <span className={d.active ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                            {d.active ? 'ACTIVE' : 'DISABLED'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            onClick={() => handleToggleDiscount(d.id, !d.active)}
                            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-sans"
                          >
                            {d.active ? 'Disable' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Carrier Account Governance */}
      {activeTab === 'carriers' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-base font-bold text-white">Carrier Workspace Governance & Overrides</h3>
              <p className="text-xs text-slate-400">
                Manage carrier subscription status and account access. All carriers use the fixed $10 per active truck monthly subscription.
              </p>
            </div>
          </div>

          {carriers.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-slate-950 border border-dashed border-slate-800 text-xs text-slate-400">
              No carrier accounts registered yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950 text-slate-400 uppercase font-mono text-[10px]">
                  <tr>
                    <th className="px-4 py-3 rounded-l-lg">Carrier Name</th>
                    <th className="px-4 py-3">DOT / MC</th>
                    <th className="px-4 py-3">Subscription</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Cycle</th>
                    <th className="px-4 py-3 text-right rounded-r-lg">Super Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {carriers.map((car) => (
                    <tr key={car.id} className="hover:bg-slate-800/50 transition-colors">
                      <td className="px-4 py-3.5 font-bold text-white">
                        {car.name}
                        <span className="block text-[10px] text-slate-400 font-mono">{car.email}</span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-300">
                        DOT #{car.dotNumber} · MC #{car.mcNumber}
                      </td>
                      <td className="px-4 py-3.5 font-mono font-bold text-[#FFAA4C]">
                        <span>PER_TRUCK</span>
                        <span className="block text-[10px] text-slate-400">$10 / active truck</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            car.subscriptionStatus === 'ACTIVE'
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : car.subscriptionStatus === 'GRACE_PERIOD' || car.subscriptionStatus === 'TRIALING'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                          }`}
                        >
                          {car.subscriptionStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-300">MONTHLY</td>
                      <td className="px-4 py-3.5 text-right space-x-1.5">
                        <button
                          onClick={() => updateCarrierStatus(car.id, 'ACTIVE', car.planId)}
                          className="px-2 py-1 rounded-md bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 font-semibold text-[11px]"
                        >
                          Activate
                        </button>
                        <button
                          onClick={() => updateCarrierStatus(car.id, 'GRACE_PERIOD', car.planId)}
                          className="px-2 py-1 rounded-md bg-amber-600/30 hover:bg-amber-600/50 text-amber-300 font-semibold text-[11px]"
                        >
                          Grace Period
                        </button>
                        <button
                          onClick={() => updateCarrierStatus(car.id, 'SUSPENDED', car.planId)}
                          className="px-2 py-1 rounded-md bg-rose-600/30 hover:bg-rose-600/50 text-rose-300 font-semibold text-[11px]"
                        >
                          Suspend
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: Platform Users Governance */}
      {activeTab === 'users' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#F28C28]" />
                Platform Users & Role Access Governance ({adminUsers.length})
              </h3>
              <p className="text-xs text-slate-400">
                Inspect all registered SaaS users across carrier workspaces, adjust RBAC roles, or suspend/activate accounts.
              </p>
            </div>
          </div>

          {adminUsers.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-slate-950 border border-dashed border-slate-800 text-xs text-slate-400">
              No platform users loaded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950 text-slate-400 uppercase font-mono text-[10px]">
                  <tr>
                    <th className="px-4 py-3 rounded-l-lg">User Name</th>
                    <th className="px-4 py-3">Email & Verification</th>
                    <th className="px-4 py-3">Carrier Workspace</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right rounded-r-lg">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {adminUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-800/50 transition-colors">
                      <td className="px-4 py-3 font-bold text-white">{u.name}</td>
                      <td className="px-4 py-3 font-mono text-slate-300">
                        {u.email}
                        <span
                          className={`ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            u.emailVerified ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {u.emailVerified ? 'VERIFIED' : 'UNVERIFIED'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-300">{u.carrierName || 'Platform Core'}</td>
                      <td className="px-4 py-3">
                        <select
                          value={u.role}
                          onChange={(e) => updateAdminUser(u.id, { role: e.target.value as AuthRole })}
                          className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-[#FFAA4C]"
                        >
                          <option value="OWNER">OWNER</option>
                          <option value="DISPATCHER">DISPATCHER</option>
                          <option value="DRIVER">DRIVER</option>
                          <option value="STAFF">STAFF</option>
                          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            u.isActive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {u.isActive ? 'ACTIVE' : 'DISABLED'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => updateAdminUser(u.id, { isActive: !u.isActive })}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                            u.isActive
                              ? 'bg-rose-600/30 hover:bg-rose-600/50 text-rose-300'
                              : 'bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300'
                          }`}
                        >
                          {u.isActive ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL: Inspect JSON Payload */}
      {inspectWebhook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-950 border border-slate-700 rounded-2xl max-w-xl w-full p-6 shadow-2xl text-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Code className="w-5 h-5 text-[#FFAA4C]" />
                <h3 className="font-bold text-white text-base">Webhook Raw Payload Inspector</h3>
              </div>
              <button
                onClick={() => setInspectWebhook(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-400">HMAC-SHA256:</span>
                <span className="text-emerald-400 truncate max-w-xs">{inspectWebhook.hmacSignature}</span>
              </div>
              <pre className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-80">
                {JSON.stringify(inspectWebhook.payload, null, 2)}
              </pre>
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-800">
              <button
                onClick={() => setInspectWebhook(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  );
};
