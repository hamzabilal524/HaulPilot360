import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  CheckCircle2,
  ShieldCheck,
  Truck,
  ArrowRight,
  Lock,
  Mail,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';
import { CarrierAccount } from '../../types/trucking';
import { PasswordInput } from '../common/PasswordInput';

const EQUIPMENT_OPTIONS = [
  { id: 'BOX_TRUCK', label: 'Box Truck (Straight Truck)' },
  { id: 'HOTSHOT', label: 'Hotshot / Pickup + Gooseneck' },
  { id: '53_DRY_VAN', label: "53' Dry Van" },
  { id: '53_REEFER', label: "53' Refrigerated (Reefer)" },
  { id: 'FLATBED', label: "48'/53' Flatbed" },
  { id: 'STEP_DECK', label: 'Step Deck / Drop Deck' },
  { id: 'POWER_ONLY', label: 'Power Only' },
  { id: 'TANKER', label: 'Tanker' },
];

const BOX_LENGTH_PRESETS = [12, 16, 20, 24, 26];

export const CustomerRegistrationModal: React.FC = () => {
  const {
    registrationModalOpen,
    setRegistrationModalOpen,
    preselectedPlanId,
    preselectedBillingCycle,
    subscriptionPlans,
    registerAccount,
    verifyEmail,
    resendVerification,
    startStripeCheckout,
    billingStatus,
    setRole,
    showToast,
  } = useTrucking();

  const [step, setStep] = useState<'ACCOUNT' | 'WORKSPACE' | 'PLAN' | 'VERIFY_AND_BILL'>('ACCOUNT');
  const [accountType, setAccountType] = useState<'CARRIER_COMPANY' | 'INDIVIDUAL_DRIVER'>('CARRIER_COMPANY');

  // Step 1: Account
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phone, setPhone] = useState('');

  // Step 2: Workspace & Equipment
  const [companyName, setCompanyName] = useState('');
  const [dotNumber, setDotNumber] = useState('');
  const [mcNumber, setMcNumber] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [fleetSize, setFleetSize] = useState('1 Power Unit');
  const [truckingOperationType, setTruckingOperationType] = useState('Interstate For-Hire Carrier');
  const [selectedEquipment, setSelectedEquipment] = useState<string[]>(['BOX_TRUCK']);
  const [selectedBoxLengths, setSelectedBoxLengths] = useState<number[]>([26]);
  const [customBoxLength, setCustomBoxLength] = useState('');

  // Step 3: Plan & Discount
  const [selectedPlanId, setSelectedPlanId] = useState<CarrierAccount['planId']>('FREE_TRIAL');
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  const [discountCode, setDiscountCode] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState<{ code: string; percentOff: number } | null>(null);

  // Step 4: Verification & Checkout
  const [verifyCode, setVerifyCode] = useState('');
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [emailDeliveryMsg, setEmailDeliveryMsg] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [registrationError, setRegistrationError] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (registrationModalOpen) {
      setStep('ACCOUNT');
      setPassword('');
      setConfirmPassword('');
      setVerifyCode('');
      setDevCodeHint(null);
      setEmailDeliveryMsg(null);
      setEmailVerified(false);
      setRegistrationError(null);
      setCheckoutError(null);
      setDiscountCode('');
      setAppliedDiscount(null);
      if (preselectedPlanId) setSelectedPlanId(preselectedPlanId);
      if (preselectedBillingCycle) setBillingCycle(preselectedBillingCycle);
    }
  }, [registrationModalOpen, preselectedPlanId, preselectedBillingCycle]);

  if (!registrationModalOpen) return null;

  const toggleEquipment = (id: string) => {
    setSelectedEquipment((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleBoxLength = (len: number) => {
    setSelectedBoxLengths((prev) => (prev.includes(len) ? prev.filter((l) => l !== len) : [...prev, len]));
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
      if (!res.ok) throw new Error(data.error || 'Invalid coupon');
      setAppliedDiscount(data.discount);
      showToast('SUCCESS', 'Promo Applied', `${data.discount.percentOff}% discount applied.`);
    } catch (err) {
      setAppliedDiscount(null);
      showToast('ERROR', 'Coupon Rejected', err instanceof Error ? err.message : 'Invalid code.');
    }
  };

  const selectedPlan = subscriptionPlans.find((p) => p.id === selectedPlanId) || subscriptionPlans[0];
  const rawPrice = selectedPlan
    ? billingCycle === 'ANNUAL'
      ? selectedPlan.annualPrice
      : selectedPlan.monthlyPrice
    : 0;
  const finalPrice = appliedDiscount ? Number((rawPrice * (1 - appliedDiscount.percentOff / 100)).toFixed(2)) : rawPrice;

  const handleCompleteRegistration = async () => {
    if (selectedEquipment.length === 0) {
      const msg = 'Select at least one equipment type.';
      setRegistrationError(msg);
      showToast('ERROR', 'Equipment Required', msg);
      return;
    }

    const boxLengths = [...selectedBoxLengths];
    if (customBoxLength && Number(customBoxLength) > 0) {
      boxLengths.push(Number(customBoxLength));
    }

    setSubmitting(true);
    setRegistrationError(null);
    setCheckoutError(null);
    try {
      const res = await registerAccount({
        accountType,
        ownerName,
        email,
        password,
        phone,
        companyName: accountType === 'INDIVIDUAL_DRIVER' ? companyName || `${ownerName} Trucking` : companyName,
        dotNumber,
        mcNumber,
        city,
        state,
        fleetSize,
        businessType: accountType === 'INDIVIDUAL_DRIVER' ? 'OWNER_OPERATOR_FLEET' : 'FOR_HIRE_CARRIER',
        truckingOperationType,
        equipmentTypes: selectedEquipment,
        boxLengthsFeet: selectedEquipment.includes('BOX_TRUCK') ? boxLengths : [],
        planId: selectedPlanId,
        billingCycle,
      });

      if (res.emailDelivery?.devVerificationCode) {
        setDevCodeHint(res.emailDelivery.devVerificationCode);
      }
      if (res.emailDelivery?.message) {
        setEmailDeliveryMsg(res.emailDelivery.message);
      }
      setStep('VERIFY_AND_BILL');
      showToast('SUCCESS', 'Workspace Created', 'Your account session is active. Verify your email or enter your workspace.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not register.';
      setRegistrationError(msg);
      showToast('ERROR', 'Registration Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnterWorkspace = () => {
    setRegistrationModalOpen(false);
    setRole(accountType === 'INDIVIDUAL_DRIVER' ? 'OWNER_OPERATOR' : 'OWNER_DASHBOARD');
  };

  const handleResendCode = async () => {
    setRegistrationError(null);
    const res = await resendVerification();
    if (res?.devVerificationCode) setDevCodeHint(res.devVerificationCode);
    if (res?.message) setEmailDeliveryMsg(res.message);
  };

  const handleVerifyStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegistrationError(null);
    setSubmitting(true);
    const ok = await verifyEmail(verifyCode);
    setSubmitting(false);
    if (ok) {
      setEmailVerified(true);
      if (finalPrice === 0 || selectedPlanId === 'FREE_TRIAL') {
        handleEnterWorkspace();
      }
    }
  };

  const handleLaunchStripeCheckout = async () => {
    setSubmitting(true);
    setCheckoutError(null);
    const res = await startStripeCheckout(selectedPlanId, billingCycle, appliedDiscount?.code);
    setSubmitting(false);
    if (!res.ok) {
      setCheckoutError(res.error || 'Stripe checkout unavailable.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md" onClick={() => setRegistrationModalOpen(false)} />

      <div className="relative w-full max-w-3xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[92vh]">
        <div className="p-5 bg-[#101C2C] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F28C28] text-black flex items-center justify-center font-black">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">Create Your HaulPilot 360 Workspace</h2>
              <p className="text-xs text-slate-400">
                Real multi-tenant carrier workspace · Starts cleanly at sequence 0001
              </p>
            </div>
          </div>

          <button
            onClick={() => setRegistrationModalOpen(false)}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
          {/* Step Progress Bar */}
          <div className="grid grid-cols-4 gap-2 text-[11px] font-mono">
            {[
              { id: 'ACCOUNT', label: '1. Account' },
              { id: 'WORKSPACE', label: '2. Equipment' },
              { id: 'PLAN', label: '3. Plan' },
              { id: 'VERIFY_AND_BILL', label: '4. Verify & Pay' },
            ].map((item) => (
              <div
                key={item.id}
                className={`py-2 px-3 rounded-lg border text-center font-bold ${
                  step === item.id
                    ? 'bg-[#F28C28]/15 border-[#F28C28] text-[#FFAA4C]'
                    : 'bg-slate-950 border-slate-800 text-slate-500'
                }`}
              >
                {item.label}
              </div>
            ))}
          </div>

          {registrationError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-200 text-[11px] font-medium">
              {registrationError}
            </div>
          )}

          {step === 'ACCOUNT' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAccountType('CARRIER_COMPANY')}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    accountType === 'CARRIER_COMPANY'
                      ? 'bg-[#F28C28]/10 border-[#F28C28] text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="font-bold text-sm">Trucking Company / Fleet</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Multi-driver dispatch, fleet ERP, RBAC team</div>
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType('INDIVIDUAL_DRIVER')}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    accountType === 'INDIVIDUAL_DRIVER'
                      ? 'bg-[#F28C28]/10 border-[#F28C28] text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="font-bold text-sm">Independent Owner-Operator</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Solo box truck, hotshot, or Class 8 authority</div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(312) 555-0190"
                    className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Work Email Address *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operations@yourcarrier.com"
                    className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Password (Min 8 chars, upper/lower/number or symbol) *</label>
                  <PasswordInput
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create strong password"
                    inputClassName="px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-400 mb-1">Confirm Password *</label>
                  <PasswordInput
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    inputClassName="px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!ownerName.trim() || !email.includes('@') || password.length < 8) {
                      showToast('ERROR', 'Missing Fields', 'Enter name, valid email, and password (8+ chars).');
                      return;
                    }
                    if (password !== confirmPassword) {
                      showToast('ERROR', 'Password Mismatch', 'Password and Confirm Password must match.');
                      return;
                    }
                    setStep('WORKSPACE');
                  }}
                  className="px-6 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black flex items-center gap-2"
                >
                  <span>Continue to Carrier & Equipment</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 'WORKSPACE' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">
                    {accountType === 'INDIVIDUAL_DRIVER' ? 'Business / DBA Name *' : 'Carrier Legal Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Midwest Expedited Freight LLC"
                    className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-400 mb-1">USDOT #</label>
                    <input
                      type="text"
                      value={dotNumber}
                      onChange={(e) => setDotNumber(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">MC / MX #</label>
                    <input
                      type="text"
                      value={mcNumber}
                      onChange={(e) => setMcNumber(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Home City & State</label>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City"
                      className="col-span-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    />
                    <input
                      type="text"
                      maxLength={2}
                      value={state}
                      onChange={(e) => setState(e.target.value.toUpperCase())}
                      placeholder="TX"
                      className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono uppercase"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Primary Operation</label>
                  <select
                    value={truckingOperationType}
                    onChange={(e) => setTruckingOperationType(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="Box Truck / Final Mile & Expedited">Box Truck / Final Mile & Expedited</option>
                    <option value="Hotshot Carrier">Hotshot Carrier</option>
                    <option value="Dry Van Interstate Carrier">Dry Van Interstate Carrier</option>
                    <option value="Reefer Cold Chain Carrier">Reefer Cold Chain Carrier</option>
                    <option value="Flatbed & Step Deck">Flatbed & Step Deck</option>
                    <option value="Mixed-Equipment Fleet">Mixed-Equipment Fleet</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-400 mb-1">Fleet Size (Power Units)</label>
                  <select
                    value={fleetSize}
                    onChange={(e) => setFleetSize(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="1 Power Unit">1 Power Unit (Owner-Operator)</option>
                    <option value="2-5 Power Units">2–5 Power Units (Small Fleet)</option>
                    <option value="6-15 Power Units">6–15 Power Units (Growing Carrier)</option>
                    <option value="16-50 Power Units">16–50 Power Units (Mid-Size Fleet)</option>
                    <option value="50+ Power Units">50+ Power Units (Enterprise Fleet)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <label className="block text-slate-300 font-bold">Select Equipment Types Operated *</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {EQUIPMENT_OPTIONS.map((eq) => {
                    const active = selectedEquipment.includes(eq.id);
                    return (
                      <button
                        key={eq.id}
                        type="button"
                        onClick={() => toggleEquipment(eq.id)}
                        className={`p-2.5 rounded-xl border text-left text-[11px] font-semibold transition-all ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        <Truck className="w-3.5 h-3.5 mb-1" />
                        {eq.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedEquipment.includes('BOX_TRUCK') && (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/30 space-y-2">
                  <div className="font-bold text-amber-300">Box Truck Body Length Configuration (ft)</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {BOX_LENGTH_PRESETS.map((len) => {
                      const active = selectedBoxLengths.includes(len);
                      return (
                        <button
                          key={len}
                          type="button"
                          onClick={() => toggleBoxLength(len)}
                          className={`px-3 py-1.5 rounded-lg border font-mono font-bold ${
                            active
                              ? 'bg-[#F28C28] text-black border-[#F28C28]'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          {len} ft
                        </button>
                      );
                    })}
                    <input
                      type="number"
                      min={8}
                      max={40}
                      placeholder="Custom ft"
                      value={customBoxLength}
                      onChange={(e) => setCustomBoxLength(e.target.value)}
                      className="w-24 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep('ACCOUNT')}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!companyName.trim() && accountType === 'CARRIER_COMPANY') {
                      showToast('ERROR', 'Company Name Required', 'Enter your carrier business name.');
                      return;
                    }
                    setStep('PLAN');
                  }}
                  className="px-6 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black flex items-center gap-2"
                >
                  <span>Select Subscription Plan</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 'PLAN' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Choose Billing Cycle & Plan</span>
                <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('MONTHLY')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold ${
                      billingCycle === 'MONTHLY' ? 'bg-[#F28C28] text-black' : 'text-slate-400'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('ANNUAL')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold ${
                      billingCycle === 'ANNUAL' ? 'bg-emerald-500 text-black' : 'text-slate-400'
                    }`}
                  >
                    Annual (2 Months Free)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {subscriptionPlans.map((plan) => {
                  const active = selectedPlanId === plan.id;
                  const price = billingCycle === 'ANNUAL' ? plan.annualPrice : plan.monthlyPrice;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`p-3.5 rounded-xl border text-left flex flex-col justify-between transition-all ${
                        active
                          ? 'bg-[#F28C28]/10 border-[#F28C28] text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-black text-sm">{plan.name}</span>
                          {plan.isPopular && (
                            <span className="text-[10px] font-bold text-[#FFAA4C] uppercase">Popular</span>
                          )}
                        </div>
                        <div className="mt-1 font-mono text-xl font-black text-white">
                          ${price}
                          <span className="text-[11px] font-normal text-slate-400">
                            {price === 0 ? ' · 14d trial' : billingCycle === 'ANNUAL' ? '/yr' : '/mo'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">
                          {plan.maxTrucks >= 999 ? 'Unlimited Trucks' : `Up to ${plan.maxTrucks} Trucks`} ·{' '}
                          {plan.maxDrivers >= 999 ? 'Unlimited Drivers' : `${plan.maxDrivers} Drivers`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedPlanId !== 'FREE_TRIAL' && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <input
                    type="text"
                    placeholder="Promo / Discount Code"
                    value={discountCode}
                    onChange={(e) => setDiscountCode(e.target.value.toUpperCase())}
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono uppercase"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold"
                  >
                    Apply Code
                  </button>
                </div>
              )}

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep('WORKSPACE')}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCompleteRegistration}
                  className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black flex items-center gap-2 disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{submitting ? 'Creating Workspace...' : 'Create Account & Workspace'}</span>
                </button>
              </div>
            </div>
          )}

          {step === 'VERIFY_AND_BILL' && (
            <div className="space-y-4">
              {!emailVerified ? (
                <form onSubmit={handleVerifyStep} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center gap-2 text-white font-bold text-sm">
                    <Mail className="w-4 h-4 text-[#F28C28]" />
                    <span>Step 4A: Verify Your Email ({email})</span>
                  </div>
                  {emailDeliveryMsg && (
                    <p className="text-[11px] text-slate-300">{emailDeliveryMsg}</p>
                  )}
                  {devCodeHint && (
                    <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono">
                      Server Verification Code (SMTP not configured): <strong>{devCodeHint}</strong>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      placeholder="6-digit code"
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      className="flex-1 min-w-[140px] px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-center tracking-widest"
                    />
                    <button
                      type="button"
                      onClick={handleResendCode}
                      className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                    >
                      Resend Code
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-black"
                    >
                      Verify Email
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2 font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  Email verified! Your workspace is provisioned cleanly.
                </div>
              )}

              {selectedPlanId !== 'FREE_TRIAL' && finalPrice > 0 ? (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-white text-sm">
                        Stripe Hosted Checkout — {selectedPlan?.name} ({billingCycle})
                      </div>
                      <div className="text-slate-400">
                        Total due today: <strong className="text-white font-mono">${finalPrice.toFixed(2)}</strong>
                      </div>
                    </div>
                    <Lock className="w-5 h-5 text-emerald-400" />
                  </div>

                  {!billingStatus.stripeConfigured && (
                    <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-400" />
                        Stripe Server Keys Not Configured
                      </div>
                      <p className="text-[11px]">
                        Real Stripe Checkout requires server environment variables ({billingStatus.missingKeys.join(', ')}).
                        Payment activation only occurs via verified Stripe webhooks—never simulated.
                      </p>
                    </div>
                  )}

                  {checkoutError && (
                    <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300">
                      {checkoutError}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleLaunchStripeCheckout}
                      className="px-5 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black flex items-center gap-2"
                    >
                      <span>Proceed to Stripe Checkout</span>
                      <ExternalLink className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleEnterWorkspace}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                    >
                      Enter Workspace Now
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleEnterWorkspace}
                    className="px-5 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black flex items-center gap-2"
                  >
                    <span>Enter Workspace Now</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
