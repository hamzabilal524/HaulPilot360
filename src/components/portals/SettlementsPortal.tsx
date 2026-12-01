import React, { useState, useEffect, useMemo } from 'react';
import { useTrucking } from '../../context/TruckingContext';
import {
  DollarSign,
  Plus,
  Download,
  User,
  FileText,
} from 'lucide-react';

export const SettlementsPortal: React.FC = () => {
  const {
    settlements,
    generateSettlement,
    updateSettlementStatus,
    drivers,
    loads,
    expenses,
    showToast,
  } = useTrucking();

  const [selectedDriverId, setSelectedDriverId] = useState<string>(drivers[0]?.id || '');
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!selectedDriverId && drivers.length > 0) {
      setSelectedDriverId(drivers[0].id);
    } else if (selectedDriverId && drivers.length > 0 && !drivers.some((d) => d.id === selectedDriverId)) {
      setSelectedDriverId(drivers[0].id);
    }
  }, [drivers, selectedDriverId]);

  const kpis = useMemo(() => {
    const totalDisbursed = settlements
      .filter((s) => s.status === 'PAID')
      .reduce((sum, s) => sum + s.netPay, 0);
    const pendingApproval = settlements
      .filter((s) => s.status === 'DRAFT' || s.status === 'APPROVED')
      .reduce((sum, s) => sum + s.netPay, 0);
    const totalReimbursements = settlements.reduce(
      (sum, s) => sum + s.reimbursements.reduce((rs, r) => rs + r.amount, 0),
      0
    );
    const totalDeductions = settlements.reduce(
      (sum, s) => sum + s.deductions.reduce((ds, d) => ds + d.amount, 0),
      0
    );
    return {
      totalDisbursed,
      pendingApproval,
      totalReimbursements,
      totalDeductions,
    };
  }, [settlements]);

  const selectedDriver = drivers.find((d) => d.id === selectedDriverId);
  const driverDeliveredLoads = useMemo(
    () =>
      loads.filter(
        (l) =>
          l.assignedDriverId === selectedDriverId &&
          !l.settlementId &&
          (l.status === 'DELIVERED' || l.status === 'COMPLETED')
      ),
    [loads, selectedDriverId]
  );
  const driverApprovedExpenses = useMemo(
    () => expenses.filter((ex) => ex.driverId === selectedDriverId && !ex.settlementId && ex.status === 'APPROVED'),
    [expenses, selectedDriverId]
  );

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDriverId) {
      showToast('WARNING', 'No Driver Selected', 'Enroll and select a driver before generating a settlement.');
      return;
    }
    setSubmitting(true);
    try {
      const ok = await generateSettlement(selectedDriverId);
      if (ok) setShowGenerateModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const exportSettlementsCSV = () => {
    const headers = 'Statement#,Driver,WeekEnding,Miles,GrossPay,Deductions,Reimbursements,NetPay,Status\n';
    const rows = settlements
      .map((s) => {
        const drv = drivers.find((d) => d.id === s.driverId)?.name || s.driverId;
        const totDed = s.deductions.reduce((sum, d) => sum + d.amount, 0);
        const totReimb = s.reimbursements.reduce((sum, r) => sum + r.amount, 0);
        return `"${s.statementNumber}","${drv}","${s.weekEndingDate}",${s.totalMiles},${s.grossPay.toFixed(2)},${totDed.toFixed(2)},${totReimb.toFixed(2)},${s.netPay.toFixed(2)},"${s.status}"`;
      })
      .join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `haulpilot-settlements-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('SUCCESS', 'CSV Exported', 'Payroll settlement ledger downloaded successfully.');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] uppercase font-mono tracking-wider text-amber-400">Carrier Financials & Payroll</span>
          <h2 className="text-xl font-extrabold text-white mt-0.5">Driver Settlements & Compensation</h2>
          <p className="text-xs text-slate-400 mt-1">
            Weekly settlement statements calculated from delivered loads, per-mile or percentage pay rules, approved expenses, and deductions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={exportSettlementsCSV}
            disabled={settlements.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Export Payroll CSV</span>
          </button>

          <button
            onClick={() => {
              if (drivers.length === 0) {
                showToast('WARNING', 'No Drivers Enrolled', 'Add at least one driver in Fleet Management before generating a settlement.');
                return;
              }
              setShowGenerateModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors shadow-md shadow-amber-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Generate Driver Settlement</span>
          </button>
        </div>
      </div>

      {/* Financials Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-xs text-slate-400 font-mono">TOTAL DISBURSED (PAID)</div>
          <div className="text-2xl font-extrabold text-emerald-400 font-mono mt-1">
            ${kpis.totalDisbursed.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Direct ACH & Fleet Pay</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-xs text-slate-400 font-mono">PENDING APPROVAL</div>
          <div className="text-2xl font-extrabold text-amber-400 font-mono mt-1">
            ${kpis.pendingApproval.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Draft & Approved Statements</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-xs text-slate-400 font-mono">TOTAL REIMBURSEMENTS</div>
          <div className="text-2xl font-extrabold text-white font-mono mt-1">
            ${kpis.totalReimbursements.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Approved Tolls & CAT Scales</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-xs text-slate-400 font-mono">DEDUCTIONS & ESCROW</div>
          <div className="text-2xl font-extrabold text-cyan-400 font-mono mt-1">
            ${kpis.totalDeductions.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Weekly Policy Deductions</div>
        </div>
      </div>

      {/* Settlements Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white">Settlement Statements Ledger</h3>
          <span className="text-xs text-slate-400 font-mono">{settlements.length} Statements on Record</span>
        </div>

        {settlements.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-800 rounded-xl bg-slate-950/60">
            <FileText className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-300">No settlement statements generated yet</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {drivers.length === 0
                ? 'Enroll your first driver in Fleet Management, assign and deliver loads, then generate weekly payroll statements.'
                : 'Click "Generate Driver Settlement" above to calculate driver pay from delivered loads and approved expense reimbursements.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {settlements.map((stmt) => {
              const driver = drivers.find((d) => d.id === stmt.driverId);
              const totalDeductions = stmt.deductions.reduce((sum, d) => sum + d.amount, 0);
              const totalReimbursements = stmt.reimbursements.reduce((sum, r) => sum + r.amount, 0);

              return (
                <div
                  key={stmt.id}
                  className="bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-md space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-sm font-extrabold text-amber-400 font-mono">{stmt.statementNumber}</span>
                      <span className="text-xs font-bold text-white">
                        {driver?.name || 'Driver'} ({(driver?.role || 'DRIVER').replace(/_/g, ' ')})
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">Week Ending: {stmt.weekEndingDate}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded text-[10px] font-bold ${
                          stmt.status === 'PAID'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : stmt.status === 'APPROVED'
                            ? 'bg-blue-500/20 text-blue-400'
                            : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {stmt.status}
                      </span>

                      {stmt.status === 'DRAFT' && (
                        <button
                          onClick={() => updateSettlementStatus(stmt.id, 'APPROVED')}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded bg-blue-600 text-white hover:bg-blue-500"
                        >
                          Approve
                        </button>
                      )}

                      {stmt.status === 'APPROVED' && (
                        <button
                          onClick={() => updateSettlementStatus(stmt.id, 'PAID')}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded bg-emerald-600 text-white hover:bg-emerald-500"
                        >
                          Mark as Paid (ACH)
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono bg-slate-900/60 p-3 rounded-lg">
                    <div>
                      Miles: <span className="text-white font-bold">{stmt.totalMiles.toLocaleString()} mi</span>
                    </div>
                    <div>
                      Gross Compensation: <span className="text-white font-bold">${stmt.grossPay.toFixed(2)}</span>
                    </div>
                    <div>
                      Deductions: <span className="text-rose-400 font-bold">-${totalDeductions.toFixed(2)}</span>
                    </div>
                    <div>
                      Reimbursements: <span className="text-emerald-400 font-bold">+${totalReimbursements.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Net Pay Bottom Highlight */}
                  <div className="flex items-center justify-between text-xs pt-1">
                    <div className="text-[11px] text-slate-400 font-mono">
                      Pay Method:{' '}
                      {driver
                        ? driver.payType === 'PER_MILE'
                          ? `$${driver.payRate}/mi`
                          : `${driver.payRate}% gross revenue`
                        : 'Carrier Policy'}
                    </div>

                    <div className="text-right">
                      <span className="text-slate-400 mr-2 text-[11px]">NET DRIVER DISBURSEMENT:</span>
                      <span className="text-lg font-bold text-amber-400 font-mono">${stmt.netPay.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Generate Settlement Modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowGenerateModal(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-amber-400" />
              Generate Driver Settlement
            </h3>
            <form onSubmit={handleGenerate} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Select Driver</label>
                <select
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  required
                >
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.payType === 'PER_MILE' ? `$${d.payRate}/mi` : `${d.payRate}% gross`})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-slate-300 font-semibold">
                  <User className="w-3.5 h-3.5 text-amber-400" />
                  <span>Server-Verified Payroll Calculation</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  The backend computes gross driver pay directly from completed/delivered loads and approved expense reimbursements for{' '}
                  <strong className="text-white">{selectedDriver?.name || 'the selected driver'}</strong>.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 font-mono text-[11px]">
                  <div className="p-2 rounded bg-slate-900">
                    <span className="text-slate-500 block">Delivered Loads</span>
                    <span className="text-white font-bold">{driverDeliveredLoads.length} loads</span>
                  </div>
                  <div className="p-2 rounded bg-slate-900">
                    <span className="text-slate-500 block">Approved Expenses</span>
                    <span className="text-emerald-400 font-bold">
                      ${driverApprovedExpenses.reduce((sum, e) => sum + e.amount, 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGenerateModal(false)}
                  className="px-4 py-2 rounded bg-slate-800 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedDriverId}
                  className="px-5 py-2 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 disabled:opacity-50"
                >
                  {submitting ? 'Calculating...' : 'Generate Statement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
