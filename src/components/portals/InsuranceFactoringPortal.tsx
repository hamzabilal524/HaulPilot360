import React, { useState } from 'react';
import {
  Shield,
  FileSpreadsheet,
  PlusCircle,
  Phone,
  Download,
  X,
  CreditCard,
} from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';
import { InsurancePolicy } from '../../types/trucking';

export const InsuranceFactoringPortal: React.FC = () => {
  const {
    insurancePolicies,
    addInsurancePolicy,
    factoringSchedules,
    addFactoringSchedule,
    updateFactoringStatus,
    invoices,
    activeCarrier,
    showToast,
    triggerFeatureGate,
  } = useTrucking();

  const [activeTab, setActiveTab] = useState<'INSURANCE' | 'FACTORING'>('INSURANCE');

  // Insurance Modal State
  const [showAddInsurance, setShowAddInsurance] = useState(false);
  const [policyType, setPolicyType] = useState<InsurancePolicy['policyType']>('AUTO_LIABILITY');
  const [insTitle, setInsTitle] = useState('');
  const [insProvider, setInsProvider] = useState('');
  const [insPolicyNum, setInsPolicyNum] = useState('');
  const [insCoverage, setInsCoverage] = useState(1000000);
  const [insAnnual, setInsAnnual] = useState(12000);
  const [insExpDate, setInsExpDate] = useState('');
  const [insPhone, setInsPhone] = useState('(800) 555-0199');

  // Factoring Modal State
  const [showAddSchedule, setShowAddSchedule] = useState(false);
  const [factorCompany, setFactorCompany] = useState('Triumph Business Capital');
  const [advanceRate, setAdvanceRate] = useState(95);
  const [feeRate, setFeeRate] = useState(2.25);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);

  // Eligible un-factored invoices
  const availableInvoices = invoices.filter(
    (inv) => inv.status === 'SUBMITTED' || inv.status === 'DRAFT'
  );

  const selectedInvoicesSum = availableInvoices
    .filter((inv) => selectedInvoiceIds.includes(inv.id))
    .reduce((sum, inv) => sum + inv.amount, 0);

  const calculatedAdvance = (selectedInvoicesSum * advanceRate) / 100;
  const calculatedReserve = selectedInvoicesSum * ((100 - advanceRate) / 100);
  const calculatedFee = (selectedInvoicesSum * feeRate) / 100;
  const calculatedNetWire = calculatedAdvance - calculatedFee;

  const handleFactorCompanyChange = (company: string) => {
    setFactorCompany(company);
    if (company === 'Triumph Business Capital') setFeeRate(2.25);
    else if (company === 'Apex Capital Factoring') setFeeRate(2.0);
    else if (company === 'RTS Financial') setFeeRate(2.5);
    else if (company === 'OTR Capital') setFeeRate(2.1);
  };

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!insTitle || !insProvider || !insPolicyNum || !insExpDate) {
      showToast('WARNING', 'Incomplete Form', 'Please complete all required policy fields.');
      return;
    }

    const exp = new Date(insExpDate);
    const now = new Date();
    const daysRemaining = Math.max(0, Math.ceil((exp.getTime() - now.getTime()) / (1000 * 3600 * 24)));

    const ok = await addInsurancePolicy({
      carrierId: activeCarrier?.id || '',
      policyType,
      title: insTitle,
      providerName: insProvider,
      policyNumber: insPolicyNum,
      coverageLimit: Number(insCoverage),
      annualPremium: Number(insAnnual),
      monthlyPayment: Number(insAnnual) / 12,
      effectiveDate: new Date().toISOString().split('T')[0],
      expirationDate: insExpDate,
      daysRemaining,
      status: daysRemaining <= 30 ? 'RENEWAL_DUE' : 'ACTIVE',
      contactPhone: insPhone,
    });
    if (!ok) return;

    setShowAddInsurance(false);
    setInsTitle('');
    setInsProvider('');
    setInsPolicyNum('');
    setInsExpDate('');
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedInvoiceIds.length === 0) {
      showToast('WARNING', 'No Invoices Selected', 'Please select at least one freight invoice to factor.');
      return;
    }

    if (!triggerFeatureGate('Factoring Schedule Generation')) return;

    const seq = String(factoringSchedules.length + 1).padStart(4, '0');
    const scheduleNumber = `HP-FCT-${seq}`;

    const ok = await addFactoringSchedule({
      carrierId: activeCarrier?.id || '',
      scheduleNumber,
      factoringCompany: factorCompany,
      submissionDate: new Date().toISOString().split('T')[0],
      invoiceCount: selectedInvoiceIds.length,
      totalInvoiced: selectedInvoicesSum,
      advanceRatePercent: advanceRate,
      advanceAmount: calculatedAdvance,
      reserveEscrow: calculatedReserve,
      factoringFeePercent: feeRate,
      factoringFeeAmount: calculatedFee,
      netFundedAmount: calculatedNetWire,
      status: 'SUBMITTED',
      invoiceIds: selectedInvoiceIds,
    });
    if (!ok) return;

    setShowAddSchedule(false);
    setSelectedInvoiceIds([]);
  };

  const handleDownloadCOI = (policy: InsurancePolicy) => {
    const carrierName = activeCarrier?.name || 'Registered Motor Carrier';
    const dot = activeCarrier?.dotNumber || 'N/A';
    const mc = activeCarrier?.mcNumber || 'N/A';
    const addressLine = [activeCarrier?.address, activeCarrier?.city, activeCarrier?.state, activeCarrier?.zip]
      .filter(Boolean)
      .join(', ');

    const coiText = [
      'CERTIFICATE OF LIABILITY INSURANCE (SUMMARY)',
      '============================================',
      `Issued By Platform: HaulPilot 360 Compliance Vault`,
      `Generated Timestamp: ${new Date().toISOString()}`,
      '',
      'INSURED MOTOR CARRIER',
      `  Carrier Name: ${carrierName}`,
      `  USDOT #: ${dot}   |   MC #: ${mc}`,
      `  Address: ${addressLine || 'On File'}`,
      `  Contact Phone: ${activeCarrier?.phone || 'On File'}`,
      '',
      'COVERAGE & POLICY DETAILS',
      `  Policy Type: ${policy.policyType.replace(/_/g, ' ')}`,
      `  Policy Title: ${policy.title}`,
      `  Insurer / Underwriter: ${policy.providerName}`,
      `  Policy Number: ${policy.policyNumber}`,
      `  Coverage Limit: $${policy.coverageLimit.toLocaleString()}`,
      `  Effective Date: ${policy.effectiveDate}`,
      `  Expiration Date: ${policy.expirationDate}`,
      `  Agent Phone: ${policy.contactPhone}`,
      `  Status: ${policy.status}`,
      '',
      'NOTE: This operational summary reflects policy metadata stored by the carrier workspace.',
    ].join('\n');

    const blob = new Blob([coiText], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `COI_${policy.policyNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('SUCCESS', 'COI Summary Downloaded', `Certificate for ${policy.title} (${carrierName}) downloaded.`);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F28C28]/20 text-[#FFAA4C] border border-[#F28C28]/30 uppercase tracking-widest">
              Financial Liquidity & Risk Management
            </span>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            Insurance Policies & Factoring Schedules
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage primary auto liability, motor truck cargo, physical damage, and freight factoring funding schedules.
          </p>
        </div>

        {/* Tab Toggle */}
        <div className="flex items-center p-1 rounded-xl bg-slate-900 border border-slate-800 shrink-0">
          <button
            onClick={() => setActiveTab('INSURANCE')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-all ${
              activeTab === 'INSURANCE'
                ? 'bg-[#F28C28] text-black shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Shield className="w-4 h-4" />
            Insurance Policies ({insurancePolicies.length})
          </button>

          <button
            onClick={() => setActiveTab('FACTORING')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-all ${
              activeTab === 'FACTORING'
                ? 'bg-[#F28C28] text-black shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Factoring Schedules ({factoringSchedules.length})
          </button>
        </div>
      </div>

      {/* TAB 1: INSURANCE POLICIES */}
      {activeTab === 'INSURANCE' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#F28C28]" />
              Commercial Fleet Coverage Limits & Schedule
            </h2>

            <button
              onClick={() => setShowAddInsurance(true)}
              className="px-4 py-2 bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold text-xs uppercase tracking-wider rounded-xl flex items-center gap-2 shadow-lg shadow-orange-500/20 transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              Add Insurance Policy
            </button>
          </div>

          {insurancePolicies.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[#101C2C] border border-dashed border-slate-800 text-center">
              <Shield className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-300">No insurance policies recorded</p>
              <p className="text-xs text-slate-500 mt-1">
                Add your Primary Auto Liability ($1M), Motor Truck Cargo, and Physical Damage policies to track expirations and generate COI summaries.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {insurancePolicies.map((pol) => {
                const isDue = pol.daysRemaining <= 60;
                return (
                  <div
                    key={pol.id}
                    className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 transition-all shadow-md flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-slate-300 uppercase">
                            {pol.policyType.replace(/_/g, ' ')}
                          </span>
                          <h3 className="font-bold text-white text-base mt-1.5">{pol.title}</h3>
                          <p className="text-xs text-slate-400 font-medium">{pol.providerName}</p>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold font-mono uppercase tracking-wider ${
                            isDue
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          }`}
                        >
                          {pol.daysRemaining} Days Left
                        </span>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-800/80 grid grid-cols-2 gap-3 text-xs font-mono">
                        <div>
                          <span className="text-slate-500 text-[10px] uppercase block">Policy #</span>
                          <span className="text-white font-semibold">{pol.policyNumber}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 text-[10px] uppercase block">Coverage Limit</span>
                          <span className="text-emerald-400 font-bold">${pol.coverageLimit.toLocaleString()}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 text-[10px] uppercase block">Annual Premium</span>
                          <span className="text-white">${pol.annualPremium.toLocaleString()}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 text-[10px] uppercase block">Monthly Payment</span>
                          <span className="text-white">${pol.monthlyPayment.toFixed(2)}/mo</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-400 flex items-center gap-1 font-mono">
                        <Phone className="w-3.5 h-3.5 text-[#F28C28]" />
                        {pol.contactPhone}
                      </span>

                      <button
                        onClick={() => handleDownloadCOI(pol)}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5 text-cyan-400" />
                        Download COI Summary
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FACTORING SCHEDULES */}
      {activeTab === 'FACTORING' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                Freight Factoring Submissions & Cashflow Advance
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Bundle open freight invoices into factoring schedules and calculate advances, reserves, and net wires.
              </p>
            </div>

            <button
              onClick={() => setShowAddSchedule(true)}
              className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs uppercase tracking-wider rounded-xl flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition-all shrink-0"
            >
              <PlusCircle className="w-4 h-4" />
              Create Factoring Schedule
            </button>
          </div>

          {factoringSchedules.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[#101C2C] border border-dashed border-slate-800 text-center">
              <FileSpreadsheet className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-300">No factoring schedules submitted yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Create freight invoices first, then bundle open invoices into a factoring schedule to track advances and fees.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {factoringSchedules.map((sch) => (
                <div
                  key={sch.id}
                  className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 transition-all shadow-md"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-white text-base">{sch.scheduleNumber}</h3>
                        <p className="text-xs text-slate-400">
                          {sch.factoringCompany} • Submitted {sch.submissionDate}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-center">
                      {sch.status === 'SUBMITTED' && (
                        <button
                          type="button"
                          onClick={() => updateFactoringStatus(sch.id, 'FUNDED')}
                          className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold transition-colors"
                        >
                          Mark Funded
                        </button>
                      )}
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-mono font-bold uppercase tracking-wider ${
                          sch.status === 'FUNDED' || sch.status === 'RECONCILED'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                        }`}
                      >
                        {sch.status}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs font-mono">
                    <div>
                      <span className="text-slate-500 text-[10px] uppercase block">Total Invoiced</span>
                      <span className="text-white font-bold text-sm">${sch.totalInvoiced.toLocaleString()}</span>
                      <span className="text-[10px] text-slate-500 block">({sch.invoiceCount} Invoices)</span>
                    </div>

                    <div>
                      <span className="text-slate-500 text-[10px] uppercase block">Advance Rate</span>
                      <span className="text-cyan-400 font-bold text-sm">{sch.advanceRatePercent}%</span>
                      <span className="text-[10px] text-slate-500 block">${sch.advanceAmount.toFixed(2)}</span>
                    </div>

                    <div>
                      <span className="text-slate-500 text-[10px] uppercase block">Escrow Reserve</span>
                      <span className="text-slate-300 font-bold text-sm">${sch.reserveEscrow.toFixed(2)}</span>
                      <span className="text-[10px] text-slate-500 block">{100 - sch.advanceRatePercent}% holdback</span>
                    </div>

                    <div>
                      <span className="text-slate-500 text-[10px] uppercase block">Factoring Fee</span>
                      <span className="text-rose-400 font-bold text-sm">${sch.factoringFeeAmount.toFixed(2)}</span>
                      <span className="text-[10px] text-slate-500 block">({sch.factoringFeePercent}%)</span>
                    </div>

                    <div className="col-span-2 sm:col-span-1 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                      <span className="text-emerald-400 text-[10px] uppercase font-bold block">Net Funded Wire</span>
                      <span className="text-emerald-400 font-black text-base">${sch.netFundedAmount.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal: Add Insurance Policy */}
      {showAddInsurance && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#101C2C] border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-700">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#F28C28]" />
                Enroll Commercial Insurance Policy
              </h3>
              <button
                onClick={() => setShowAddInsurance(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePolicy} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Coverage Type
                  </label>
                  <select
                    value={policyType}
                    onChange={(e) => setPolicyType(e.target.value as InsurancePolicy['policyType'])}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                  >
                    <option value="AUTO_LIABILITY">Primary Auto Liability ($1M)</option>
                    <option value="MOTOR_CARGO">Motor Truck Cargo ($250k)</option>
                    <option value="PHYSICAL_DAMAGE">Physical Damage (Comprehensive/Collision)</option>
                    <option value="GENERAL_LIABILITY">Commercial General Liability</option>
                    <option value="OCC_ACC">Occupational Accident (Occ-Acc)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Policy Title *
                  </label>
                  <input
                    type="text"
                    value={insTitle}
                    onChange={(e) => setInsTitle(e.target.value)}
                    placeholder="e.g. Primary Commercial Auto Liability"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Insurance Underwriter / Provider *
                  </label>
                  <input
                    type="text"
                    value={insProvider}
                    onChange={(e) => setInsProvider(e.target.value)}
                    placeholder="e.g. Progressive Commercial"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Policy Number *
                  </label>
                  <input
                    type="text"
                    value={insPolicyNum}
                    onChange={(e) => setInsPolicyNum(e.target.value)}
                    placeholder="CA-9841029-01"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Coverage Limit ($)
                  </label>
                  <input
                    type="number"
                    value={insCoverage}
                    onChange={(e) => setInsCoverage(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Annual Premium ($)
                  </label>
                  <input
                    type="number"
                    value={insAnnual}
                    onChange={(e) => setInsAnnual(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Expiration Date *
                  </label>
                  <input
                    type="date"
                    value={insExpDate}
                    onChange={(e) => setInsExpDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Agent Phone
                  </label>
                  <input
                    type="text"
                    value={insPhone}
                    onChange={(e) => setInsPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowAddInsurance(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold rounded-lg shadow-md"
                >
                  Save Policy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Factoring Schedule */}
      {showAddSchedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#101C2C] border border-slate-700 rounded-2xl max-w-xl w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-700">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                Generate Factoring Submission Schedule
              </h3>
              <button
                onClick={() => setShowAddSchedule(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSchedule} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Factoring Partner
                  </label>
                  <select
                    value={factorCompany}
                    onChange={(e) => handleFactorCompanyChange(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Triumph Business Capital">Triumph Business Capital</option>
                    <option value="Apex Capital Factoring">Apex Capital Factoring</option>
                    <option value="RTS Financial">RTS Financial</option>
                    <option value="OTR Capital">OTR Solutions</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Advance Rate (%)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={advanceRate}
                    onChange={(e) => setAdvanceRate(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Fee Rate (%)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min={0}
                    max={15}
                    value={feeRate}
                    onChange={(e) => setFeeRate(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Invoices Selection List */}
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Select Unfunded Invoices to Bundle:
                </label>
                <div className="max-h-40 overflow-y-auto space-y-2 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  {availableInvoices.length === 0 ? (
                    <p className="text-slate-500 py-3 text-center">No open invoices available for factoring.</p>
                  ) : (
                    availableInvoices.map((inv) => {
                      const isChecked = selectedInvoiceIds.includes(inv.id);
                      return (
                        <label
                          key={inv.id}
                          className={`flex items-center justify-between p-2 rounded cursor-pointer transition-colors ${
                            isChecked ? 'bg-emerald-500/10 border border-emerald-500/30' : 'hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedInvoiceIds([...selectedInvoiceIds, inv.id]);
                                } else {
                                  setSelectedInvoiceIds(selectedInvoiceIds.filter((id) => id !== inv.id));
                                }
                              }}
                              className="accent-emerald-500 rounded"
                            />
                            <div>
                              <span className="font-bold text-white block">{inv.invoiceNumber}</span>
                              <span className="text-[11px] text-slate-400">
                                {inv.brokerName} ({inv.loadNumber})
                              </span>
                            </div>
                          </div>
                          <span className="font-mono font-bold text-emerald-400">
                            ${inv.amount.toLocaleString()}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Instant Calculations Preview */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5 font-mono">
                <div className="flex justify-between text-slate-400">
                  <span>Selected Total Invoiced:</span>
                  <span className="text-white font-bold">${selectedInvoicesSum.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Advance ({advanceRate}%):</span>
                  <span className="text-cyan-400 font-bold">${calculatedAdvance.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Escrow Reserve ({100 - advanceRate}%):</span>
                  <span className="text-slate-300 font-bold">${calculatedReserve.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Factoring Fee ({feeRate}%):</span>
                  <span className="text-rose-400 font-bold">-${calculatedFee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-800 text-sm font-bold">
                  <span className="text-white">Immediate Net Wire:</span>
                  <span className="text-emerald-400">${calculatedNetWire.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowAddSchedule(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={selectedInvoiceIds.length === 0}
                  className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-black font-bold rounded-lg shadow-md disabled:opacity-50"
                >
                  Submit Schedule to Factor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
