import React from 'react';
import { ShieldAlert, X, Lock, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';

export const SubscriptionLockModal: React.FC = () => {
  const {
    subscriptionModalOpen,
    setSubscriptionModalOpen,
    lockedFeatureTitle,
    activeCarrier,
    subscriptionPlans,
    setRole,
  } = useTrucking();

  if (!subscriptionModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md" onClick={() => setSubscriptionModalOpen(false)} />

      <div className="relative w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden text-slate-100">
        <div className="p-5 bg-[#101C2C] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-white">Subscription Activation Required</h2>
              <p className="text-xs text-slate-400">
                Feature: <strong className="text-white">{lockedFeatureTitle}</strong> · Status:{' '}
                <strong className="text-amber-400">{activeCarrier.subscriptionStatus}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={() => setSubscriptionModalOpen(false)}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          <p className="text-slate-300">
            Your workspace (<strong className="text-white">{activeCarrier.name}</strong>) currently has status{' '}
            <span className="font-mono font-bold text-amber-400">{activeCarrier.subscriptionStatus}</span>. Activate an active plan or complete Stripe Checkout in the Billing Portal to unlock full operations.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {subscriptionPlans
              .filter((p) => p.monthlyPrice > 0)
              .slice(0, 4)
              .map((plan) => (
                <div key={plan.id} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-white">{plan.name}</span>
                    <span className="font-mono text-[#FFAA4C]">${plan.monthlyPrice}/mo</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {plan.maxTrucks >= 999 ? 'Unlimited Trucks' : `Up to ${plan.maxTrucks} Trucks`} ·{' '}
                    {plan.maxDrivers >= 999 ? 'Unlimited Drivers' : `${plan.maxDrivers} Drivers`}
                  </div>
                  <ul className="space-y-1 pt-1 text-[11px] text-slate-300">
                    {plan.includedFeatures.slice(0, 2).map((feat) => (
                      <li key={feat} className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span className="truncate">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              onClick={() => setSubscriptionModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold"
            >
              Close
            </button>
            <button
              onClick={() => {
                setSubscriptionModalOpen(false);
                setRole('BILLING');
              }}
              className="px-5 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black flex items-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>Open Billing & Stripe Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
