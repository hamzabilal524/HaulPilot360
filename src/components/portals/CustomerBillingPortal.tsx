import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  AlertTriangle,
  Receipt,
  Users,
  Lock,
  ExternalLink,
  RefreshCw,
  UserPlus,
  Download,
  Copy,
  KeyRound,
} from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';
import { CarrierAccount } from '../../types/trucking';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { PasswordInput } from '../common/PasswordInput';

export const CustomerBillingPortal: React.FC = () => {
  const {
    activeCarrier,
    subscriptionPlans,
    paymentTransactions,
    billingStatus,
    trucks,
    drivers,
    authUser,
    startStripeCheckout,
    openStripePortal,
    cancelSubscription,
    reactivateSubscription,
    changePassword,
    showToast,
  } = useTrucking();

  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>(activeCarrier.billingCycle);
  const [discountCode, setDiscountCode] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState<{ code: string; percentOff: number } | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  // Account Password Update State
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  // Team RBAC State
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'DISPATCHER' | 'DRIVER' | 'STAFF'>('DISPATCHER');
  const [lastInviteToken, setLastInviteToken] = useState<string | null>(null);

  const loadTeam = async () => {
    try {
      const res = await fetch('/api/auth/team', { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      setTeamMembers(data.members || []);
      setInvitations(data.invitations || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadTeam();
  }, [activeCarrier.id]);

  const currentPlan =
    subscriptionPlans.find((p) => p.id === activeCarrier.planId) || subscriptionPlans[0];

  const handleCheckoutPlan = async (planId: CarrierAccount['planId']) => {
    setCheckoutNotice(null);
    const res = await startStripeCheckout(planId, billingCycle, appliedDiscount?.code);
    if (!res.ok) {
      setCheckoutNotice(res.error || 'Stripe Checkout unavailable.');
      showToast('WARNING', 'Stripe Checkout Unavailable', res.error || 'Configure Stripe API keys on server.');
    }
  };

  const handleApplyCoupon = async () => {
    if (!discountCode.trim()) return;
    try {
      const res = await fetch('/api/billing/validate-coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: discountCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid discount code.');
      setAppliedDiscount(data.discount);
      showToast('SUCCESS', 'Discount Verified', `${data.discount.percentOff}% discount applied.`);
    } catch (err) {
      setAppliedDiscount(null);
      showToast('ERROR', 'Invalid Code', err instanceof Error ? err.message : 'Coupon expired or not found.');
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/auth/invitations', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: inviteName, email: inviteEmail, role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invite failed');
      setLastInviteToken(data.invitation.token);
      setInviteName('');
      setInviteEmail('');
      await loadTeam();
      showToast('SUCCESS', 'Team Invitation Created', `Invite issued for ${data.invitation.email}`);
    } catch (err) {
      showToast('ERROR', 'Invite Failed', err instanceof Error ? err.message : 'Could not invite member.');
    }
  };

  const handleToggleMemberStatus = async (memberId: string, currentlyActive: boolean) => {
    try {
      const res = await fetch(`/api/auth/team/${memberId}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !currentlyActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      await loadTeam();
      showToast('INFO', 'Member Updated', `Account ${!currentlyActive ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      showToast('ERROR', 'Action Failed', err instanceof Error ? err.message : 'Cannot modify member.');
    }
  };

  const handleDownloadReceipt = (txn: (typeof paymentTransactions)[number]) => {
    const content = [
      'HAULPILOT 360 - OFFICIAL PAYMENT RECEIPT',
      `Receipt Reference: ${txn.transactionId}`,
      `Carrier: ${activeCarrier.name} (DOT #${activeCarrier.dotNumber || 'N/A'})`,
      `Plan: ${txn.planId} (${txn.billingCycle})`,
      `Amount Paid: $${txn.amount.toFixed(2)} ${txn.currency}`,
      `Status: ${txn.status}`,
      `Method: ${txn.paymentMethod}`,
      `Date: ${new Date(txn.createdAt).toLocaleString()}`,
      `Description: ${txn.description}`,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Receipt_${txn.transactionId}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const isUnlimitedTrucks = (currentPlan?.maxTrucks ?? 0) >= 999;
  const isUnlimitedDrivers = (currentPlan?.maxDrivers ?? 0) >= 999;

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-3xl bg-[#101C2C] border border-slate-800 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#FFAA4C]">
            Carrier Subscription & Team RBAC
          </span>
          <h1 className="text-2xl font-black text-white mt-1">Billing, Plans & Access Control</h1>
          <p className="text-xs text-slate-400 mt-1">
            {activeCarrier.name} · Plan: <strong className="text-white">{currentPlan?.name}</strong> · Status:{' '}
            <strong className="text-emerald-400">{activeCarrier.subscriptionStatus}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={openStripePortal}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white flex items-center gap-2"
          >
            <CreditCard className="w-4 h-4 text-[#F28C28]" />
            <span>Stripe Customer Portal</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          {activeCarrier.cancelAtPeriodEnd ? (
            <button
              onClick={reactivateSubscription}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reactivate Auto-Renew</span>
            </button>
          ) : (
            activeCarrier.subscriptionStatus === 'ACTIVE' && (
              <button
                onClick={() => setConfirmCancelOpen(true)}
                className="px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold text-xs"
              >
                Cancel Subscription
              </button>
            )
          )}
        </div>
      </div>

      {/* Stripe Configuration Status Banner (Honest Reporting) */}
      {!billingStatus.stripeConfigured && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-white">Stripe Billing Keys Pending Server Configuration</div>
            <p className="mt-1 text-amber-200/90">
              Live payment collection and webhook activation require setting{' '}
              <span className="font-mono font-bold">{billingStatus.missingKeys.join(', ')}</span> in the server environment.
              Client-side mock card entry is disabled for PCI compliance.
            </p>
          </div>
        </div>
      )}

      {checkoutNotice && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
          {checkoutNotice}
        </div>
      )}

      {/* Usage Meters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Power Units Used</div>
          <div className="text-2xl font-black font-mono text-white tabular-nums">
            {trucks.length} / {isUnlimitedTrucks ? 'Unlimited' : currentPlan?.maxTrucks ?? 0}
          </div>
          {!isUnlimitedTrucks && (
            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-[#F28C28]"
                style={{ width: `${Math.min(100, (trucks.length / Math.max(1, currentPlan?.maxTrucks || 1)) * 100)}%` }}
              />
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Enrolled Drivers</div>
          <div className="text-2xl font-black font-mono text-white tabular-nums">
            {drivers.length} / {isUnlimitedDrivers ? 'Unlimited' : currentPlan?.maxDrivers ?? 0}
          </div>
          {!isUnlimitedDrivers && (
            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-emerald-400"
                style={{ width: `${Math.min(100, (drivers.length / Math.max(1, currentPlan?.maxDrivers || 1)) * 100)}%` }}
              />
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Billing Period & Status</div>
          <div className="text-lg font-black text-emerald-400 font-mono">{activeCarrier.subscriptionStatus}</div>
          <div className="text-[11px] text-slate-400 font-mono">
            {activeCarrier.currentPeriodEnd
              ? `Renews/Ends: ${new Date(activeCarrier.currentPeriodEnd).toLocaleDateString()}`
              : `${activeCarrier.trialDaysRemaining} trial days remaining`}
          </div>
        </div>
      </div>

      {/* Plans Upgrade Grid */}
      <div className="p-6 rounded-3xl bg-[#101C2C] border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-extrabold text-white">Subscription Plans & Promo Codes</h2>
            <p className="text-xs text-slate-400">Select a paid tier to launch verified Stripe Hosted Checkout.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Discount Code"
              value={discountCode}
              onChange={(e) => setDiscountCode(e.target.value.toUpperCase())}
              className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-white uppercase w-36"
            />
            <button
              onClick={handleApplyCoupon}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
            >
              Apply
            </button>
            <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
              <button
                onClick={() => setBillingCycle('MONTHLY')}
                className={`px-3 py-1 rounded-lg font-bold ${billingCycle === 'MONTHLY' ? 'bg-[#F28C28] text-black' : 'text-slate-400'}`}
              >
                Monthly
              </button>
              <button
                onClick={() => setBillingCycle('ANNUAL')}
                className={`px-3 py-1 rounded-lg font-bold ${billingCycle === 'ANNUAL' ? 'bg-emerald-500 text-black' : 'text-slate-400'}`}
              >
                Annual
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {subscriptionPlans.map((plan) => {
            const isCurrent = activeCarrier.planId === plan.id;
            const raw = billingCycle === 'ANNUAL' ? plan.annualPrice : plan.monthlyPrice;
            const price = appliedDiscount ? Number((raw * (1 - appliedDiscount.percentOff / 100)).toFixed(2)) : raw;
            return (
              <div
                key={plan.id}
                className={`p-4 rounded-2xl border flex flex-col justify-between space-y-3 ${
                  isCurrent ? 'bg-[#F28C28]/10 border-[#F28C28]' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div>
                  <div className="font-bold text-white text-sm">{plan.name}</div>
                  <div className="font-mono text-2xl font-black text-white mt-1 tabular-nums">
                    ${price}
                    <span className="text-[11px] font-normal text-slate-400">
                      {price === 0 ? ' free' : billingCycle === 'ANNUAL' ? '/yr' : '/mo'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {plan.maxTrucks >= 999 ? 'Unlimited Trucks' : `${plan.maxTrucks} Trucks`} ·{' '}
                    {plan.maxDrivers >= 999 ? 'Unlimited Drivers' : `${plan.maxDrivers} Drivers`}
                  </div>
                </div>

                {price > 0 ? (
                  <button
                    onClick={() => handleCheckoutPlan(plan.id)}
                    className="w-full py-2 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black text-xs flex items-center justify-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{isCurrent ? 'Renew via Stripe' : 'Select via Stripe'}</span>
                  </button>
                ) : (
                  <div className="text-[11px] font-mono text-slate-400 py-2 text-center border border-slate-800 rounded-xl">
                    {isCurrent ? 'Current Trial Plan' : 'Trial Tier'}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Team Members & RBAC */}
      <div className="p-6 rounded-3xl bg-[#101C2C] border border-slate-800 space-y-4">
        <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#F28C28]" />
              Workspace Team & Role-Based Access ({teamMembers.length})
            </h2>
            <p className="text-xs text-slate-400">Invite dispatchers, drivers, and accounting staff to your carrier workspace.</p>
          </div>
        </div>

        {(authUser?.role === 'OWNER' || authUser?.role === 'SUPER_ADMIN') && (
          <form onSubmit={handleInviteSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
            <input
              type="text"
              required
              placeholder="Full Name"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
            <input
              type="email"
              required
              placeholder="Staff Email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as any)}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
            >
              <option value="DISPATCHER">DISPATCHER</option>
              <option value="DRIVER">DRIVER</option>
              <option value="STAFF">STAFF (Accounting / Safety)</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-black flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Invite</span>
            </button>
          </form>
        )}

        {lastInviteToken && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 font-mono flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="break-all">
              Share invite link:{' '}
              <strong>{`${window.location.origin}/?invite=${lastInviteToken}`}</strong>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`${window.location.origin}/?invite=${lastInviteToken}`);
                showToast('SUCCESS', 'Invite Link Copied', 'Teammate can open this link to activate their account.');
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold flex items-center gap-1.5 shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Invite Link</span>
            </button>
          </div>
        )}

        <div className="space-y-2 text-xs">
          {teamMembers.map((m) => (
            <div
              key={m.id}
              className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-white">
                  {m.name} · <span className="font-mono text-[#FFAA4C]">{m.role}</span>
                </div>
                <div className="text-[11px] text-slate-400">{m.email}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`font-mono text-[11px] font-bold ${m.status === 'ACTIVE' ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {m.status}
                </span>
                {m.id !== authUser?.id && (authUser?.role === 'OWNER' || authUser?.role === 'SUPER_ADMIN') && (
                  <button
                    onClick={() => handleToggleMemberStatus(m.id, m.status === 'ACTIVE')}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                  >
                    {m.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                  </button>
                )}
              </div>
            </div>
          ))}
          {invitations.length > 0 && (
            <div className="pt-2 space-y-1.5">
              <div className="text-[11px] text-slate-400 font-mono">Pending Invitations ({invitations.length}):</div>
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-[11px] font-mono"
                >
                  <span className="text-slate-300">
                    {inv.email} ({inv.role})
                  </span>
                  {inv.token && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(`${window.location.origin}/?invite=${inv.token}`);
                        showToast('SUCCESS', 'Invite Link Copied', `Copied invite link for ${inv.email}.`);
                      }}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy Link</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Account Security & Password Update */}
      {authUser && (
        <div className="p-6 rounded-3xl bg-[#101C2C] border border-slate-800 space-y-4">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#F28C28]" />
              Account Security &amp; Password
            </h2>
            <p className="text-xs text-slate-400">
              Signed in as <strong className="text-white">{authUser.email}</strong> ({authUser.role}). Update your login password below.
            </p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (newPw.length < 8) {
                showToast('ERROR', 'Password Too Short', 'New password must be at least 8 characters.');
                return;
              }
              if (newPw !== confirmPw) {
                showToast('ERROR', 'Passwords Do Not Match', 'Confirm password must match the new password.');
                return;
              }
              setPwSaving(true);
              const ok = await changePassword(currentPw, newPw);
              setPwSaving(false);
              if (ok) {
                setCurrentPw('');
                setNewPw('');
                setConfirmPw('');
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
          >
            <div>
              <label className="block text-slate-400 mb-1">Current Password</label>
              <PasswordInput
                required
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Current password"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">New Password (min 8 chars)</label>
              <PasswordInput
                required
                minLength={8}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="New password"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Confirm New Password</label>
              <PasswordInput
                required
                minLength={8}
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Repeat new password"
              />
            </div>
            <button
              type="submit"
              disabled={pwSaving}
              className="px-4 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#FFAA4C] disabled:opacity-50 text-black font-black"
            >
              {pwSaving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      )}

      {/* Real Payment Transactions */}
      <div className="p-6 rounded-3xl bg-[#101C2C] border border-slate-800 space-y-4">
        <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <Receipt className="w-4 h-4 text-emerald-400" />
            Verified Payment History ({paymentTransactions.length})
          </h2>
        </div>

        {paymentTransactions.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No Stripe payments recorded yet for this workspace.
          </div>
        ) : (
          <div className="space-y-2 text-xs">
            {paymentTransactions.map((txn) => (
              <div
                key={txn.id}
                className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-mono font-bold text-white">
                    {txn.transactionId} · ${txn.amount.toFixed(2)} {txn.currency}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {txn.description} · {new Date(txn.createdAt).toLocaleString()}
                  </div>
                </div>
                <button
                  onClick={() => handleDownloadReceipt(txn)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Receipt</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmationModal
        isOpen={confirmCancelOpen}
        title="Schedule Subscription Cancellation"
        message="Your workspace will remain active until the end of your current billing period, then stop renewing."
        confirmLabel="Confirm Cancellation"
        onConfirm={async () => {
          await cancelSubscription();
          setConfirmCancelOpen(false);
        }}
        onCancel={() => setConfirmCancelOpen(false)}
      />
    </div>
  );
};
