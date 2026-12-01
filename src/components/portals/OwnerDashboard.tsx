import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  DollarSign,
  Fuel,
  Users,
  FileText,
  AlertTriangle,
  ShieldAlert,
  Truck,
  PlusCircle,
  Download,
  Radio,
  BarChart3,
  Percent,
  Activity,
  Navigation,
} from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';

export const OwnerDashboard: React.FC = () => {
  const {
    activeCarrier,
    loads,
    trucks,
    drivers,
    invoices,
    renewals,
    fuelRecords,
    maintenanceOrders,
    expenses,
    settlements,
    factoringSchedules,
    insurancePolicies,
    metrics,
    setRole,
    showToast,
  } = useTrucking();

  const [dateRange, setDateRange] = useState<'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YTD'>('MONTHLY');

  const periodStats = useMemo(() => {
    const now = new Date();
    let cutoff: Date;
    if (dateRange === 'WEEKLY') {
      cutoff = new Date(now.getTime() - 7 * 86400000);
    } else if (dateRange === 'MONTHLY') {
      cutoff = new Date(now.getTime() - 30 * 86400000);
    } else if (dateRange === 'QUARTERLY') {
      cutoff = new Date(now.getTime() - 90 * 86400000);
    } else {
      cutoff = new Date(now.getFullYear(), 0, 1);
    }

    const inWindow = (dateStr?: string) => {
      if (!dateStr) return true;
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) return true;
      return d >= cutoff;
    };

    const windowLoads = loads.filter((l) => inWindow(l.createdDate));
    const nonCancelledLoads = windowLoads.filter((l) => l.status !== 'CANCELLED');
    const windowFuel = fuelRecords.filter((f) => inWindow(f.date));
    const windowMaint = maintenanceOrders.filter((m) => inWindow(m.scheduledDate || m.createdDate));
    const windowExpenses = expenses.filter((e) => inWindow(e.date));
    const windowSettlements = settlements.filter((s) => inWindow(s.weekEndingDate));
    const windowFactoring = factoringSchedules.filter((f) => inWindow(f.submissionDate));

    const totalRevenue = nonCancelledLoads.reduce((s, l) => s + (l.rate || 0), 0);
    const totalMiles = nonCancelledLoads.reduce((s, l) => s + (l.miles || 0), 0);
    const fuelExpense = windowFuel.reduce((s, f) => s + (f.totalCost || 0), 0);
    const totalFuelGallons = windowFuel.reduce((s, f) => s + (f.gallons || 0), 0);
    const maintenanceExpense = windowMaint.reduce((s, m) => s + (m.cost || 0), 0);
    const driverPayroll = windowSettlements.reduce((s, p) => s + (p.netPay || 0), 0);
    const otherExpenses = windowExpenses.reduce((s, e) => s + (e.amount || 0), 0);
    const factoringFees = windowFactoring.reduce((s, f) => s + (f.factoringFeeAmount || 0), 0);

    const activeInsuranceMonthly = insurancePolicies
      .filter((p) => p.status !== 'EXPIRED')
      .reduce((s, p) => s + (p.monthlyPayment || 0), 0);
    const insuranceMultiplier =
      dateRange === 'WEEKLY' ? 0.25 : dateRange === 'MONTHLY' ? 1 : dateRange === 'QUARTERLY' ? 3 : Math.max(1, now.getMonth() + 1);
    const insuranceAlloc = Math.round(activeInsuranceMonthly * insuranceMultiplier * 100) / 100;

    const netProfit =
      totalRevenue - fuelExpense - maintenanceExpense - driverPayroll - otherExpenses - factoringFees - insuranceAlloc;
    const profitMarginPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
    const averageRpm = totalMiles > 0 ? totalRevenue / totalMiles : 0;

    const insurancePerTruck = trucks.length > 0 ? insuranceAlloc / trucks.length : 0;
    const perUnitProfitability = trucks.map((truck) => {
      const unitLoads = nonCancelledLoads.filter((l) => l.assignedTruckId === truck.id);
      const unitRev = unitLoads.reduce((s, l) => s + (l.rate || 0), 0);
      const unitMiles = unitLoads.reduce((s, l) => s + (l.miles || 0), 0);
      const unitFuel = windowFuel.filter((f) => f.truckId === truck.id).reduce((s, f) => s + (f.totalCost || 0), 0);
      const unitMaint = windowMaint.filter((m) => m.truckId === truck.id).reduce((s, m) => s + (m.cost || 0), 0);
      const unitDriver = drivers.find((d) => d.id === truck.assignedDriverId);
      const unitDriverPay = unitDriver
        ? windowSettlements.filter((st) => st.driverId === unitDriver.id).reduce((s, st) => s + (st.netPay || 0), 0)
        : 0;
      const unitFactorFee = totalRevenue > 0 ? (unitRev / totalRevenue) * factoringFees : 0;
      const unitNet = unitRev - unitFuel - unitMaint - unitDriverPay - insurancePerTruck - unitFactorFee;

      return {
        truckId: truck.id,
        unitNumber: truck.unitNumber,
        makeModel: `${truck.year} ${truck.make} ${truck.model}`,
        assignedDriver: unitDriver?.name || 'Unassigned',
        grossRevenue: unitRev,
        loadedMiles: unitMiles,
        emptyMiles: 0,
        totalMiles: unitMiles,
        rpm: unitMiles > 0 ? unitRev / unitMiles : 0,
        fuelCost: unitFuel,
        maintenanceCost: unitMaint,
        driverPay: unitDriverPay,
        insuranceAllocation: insurancePerTruck,
        factoringFee: unitFactorFee,
        netProfit: unitNet,
        profitMarginPercent: unitRev > 0 ? (unitNet / unitRev) * 100 : 0,
      };
    });

    return {
      windowLoads,
      totalRevenue,
      fuelExpense,
      totalFuelGallons,
      maintenanceExpense,
      driverPayroll,
      factoringFees,
      insuranceAlloc,
      netProfit,
      profitMarginPercent,
      totalMiles,
      averageRpm,
      perUnitProfitability,
    };
  }, [dateRange, loads, fuelRecords, maintenanceOrders, expenses, settlements, factoringSchedules, insurancePolicies, trucks, drivers]);

  const totalRevenue = periodStats.totalRevenue;
  const fuelExpense = periodStats.fuelExpense;
  const maintenanceExpense = periodStats.maintenanceExpense;
  const driverPayroll = periodStats.driverPayroll;
  const factoringFees = periodStats.factoringFees;
  const insuranceAlloc = periodStats.insuranceAlloc;
  const netProfit = periodStats.netProfit;
  const profitMargin = totalRevenue > 0 ? periodStats.profitMarginPercent.toFixed(1) : '0.0';
  const totalMiles = periodStats.totalMiles;
  const rpm = totalMiles > 0 ? periodStats.averageRpm.toFixed(2) : '0.00';
  const fleetUtilization = trucks.length > 0 ? metrics.fleetUtilizationPercent.toFixed(1) : '0.0';
  const perUnitProfitability = periodStats.perUnitProfitability;

  const activeTrucks = trucks.filter((t) => t.status === 'ACTIVE');
  const availablePowerUnits = activeTrucks.length;
  const activeDrivers = drivers.filter(
    (d) => d.currentDutyStatus === 'DRIVING' || d.currentDutyStatus === 'ON_DUTY_NOT_DRIVING'
  ).length;
  const totalLoadsCount = periodStats.windowLoads.length;

  const urgentRenewals = renewals.filter((r) => r.daysRemaining <= 30 && r.status !== 'CURRENT');
  const overdueInvoices = invoices.filter((i) => i.status === 'OVERDUE');
  const pendingInvoicesCount = invoices.filter((i) => i.status !== 'PAID').length;
  const outstandingInvoicesTotal = invoices
    .filter((i) => i.status !== 'PAID')
    .reduce((sum, i) => sum + Math.max(0, i.amount - (i.paidAmount || 0)), 0);

  // Dynamic unit revenue / margin comparison chart from real period perUnitProfitability
  const maxUnitRevenue = Math.max(
    1,
    ...perUnitProfitability.map((u) => Math.max(u.grossRevenue, u.fuelCost, Math.abs(u.netProfit)))
  );

  // Load Status Distribution for selected window
  const loadsInTransit = periodStats.windowLoads.filter((l) => l.status === 'IN_TRANSIT').length;
  const loadsLoaded = periodStats.windowLoads.filter((l) => l.status === 'LOADED').length;
  const loadsAtDelivery = periodStats.windowLoads.filter((l) => l.status === 'AT_DELIVERY').length;
  const loadsDispatched = periodStats.windowLoads.filter((l) => l.status === 'DISPATCHED' || l.status === 'ASSIGNED').length;

  const avgFuelCostPerGal =
    periodStats.totalFuelGallons > 0 ? (fuelExpense / periodStats.totalFuelGallons).toFixed(2) : '0.00';

  const handleExportFinancialReport = () => {
    const csvRows = [
      'Metric,Amount',
      `Carrier,"${activeCarrier.name} (DOT #${activeCarrier.dotNumber})"`,
      `Date Range,${dateRange}`,
      `Gross Revenue,$${totalRevenue.toFixed(2)}`,
      `Fuel Expense,$${fuelExpense.toFixed(2)}`,
      `Maintenance Expense,$${maintenanceExpense.toFixed(2)}`,
      `Driver Payroll,$${driverPayroll.toFixed(2)}`,
      `Factoring Fees,$${factoringFees.toFixed(2)}`,
      `Insurance Monthly,$${insuranceAlloc.toFixed(2)}`,
      `Net Profit,$${netProfit.toFixed(2)}`,
      `Profit Margin,${profitMargin}%`,
      `Total Miles,${totalMiles}`,
      `Revenue Per Mile,$${rpm}`,
      `Fleet Utilization,${fleetUtilization}%`,
      `Outstanding A/R,$${outstandingInvoicesTotal.toFixed(2)}`,
    ].join('\n');

    const blob = new Blob([csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `HaulPilot_Carrier_PL_${(activeCarrier.name || 'Workspace').replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('SUCCESS', 'P&L Statement Exported', 'Carrier financial CSV downloaded from live workspace totals.');
  };

  return (
    <div className="space-y-6">
      {/* EXECUTIVE OVERVIEW HEADER */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-6 rounded-3xl bg-[#101C2C] border border-slate-800 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#F28C28]/5 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F28C28]/20 text-[#FFAA4C] border border-[#F28C28]/30 uppercase tracking-widest">
              Executive Carrier Overview
            </span>
            <span className="text-xs text-slate-400">
              Company: <strong className="text-white">{activeCarrier.name}</strong> · USDOT #{activeCarrier.dotNumber || '—'} · MC #{activeCarrier.mcNumber || '—'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Carrier Owner Executive Dashboard
          </h1>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Live multi-tenant command center monitoring freight revenue, RPM, unit economics, A/R aging, and compliance renewals.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-3">
          <div className="flex items-center p-1 rounded-xl bg-slate-900 border border-slate-800 font-mono">
            {(['WEEKLY', 'MONTHLY', 'QUARTERLY', 'YTD'] as const).map((range) => (
              <button
                key={range}
                onClick={() => setDateRange(range)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  dateRange === range
                    ? 'bg-[#F28C28] text-black shadow-sm font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {range}
              </button>
            ))}
          </div>

          <button
            onClick={handleExportFinancialReport}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-2 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4 text-[#F28C28]" />
            Export P&amp;L CSV
          </button>
        </div>
      </div>

      {/* REAL-TIME ALERT BANNERS */}
      {(urgentRenewals.length > 0 || overdueInvoices.length > 0) && (
        <div className="space-y-2.5">
          {urgentRenewals.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-xs text-amber-300 gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  <strong>Compliance Renewal Alert:</strong> {urgentRenewals.length} credentials expire within 30 days ({urgentRenewals.map((r) => `${r.title} - ${r.daysRemaining}d`).join(', ')}).
                </span>
              </div>
              <button
                onClick={() => setRole('RENEWALS')}
                className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs rounded-lg shrink-0 transition-colors"
              >
                Open Renewal Dashboard &rarr;
              </button>
            </div>
          )}

          {overdueInvoices.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between text-xs text-rose-300 gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  <strong>Collections Notice:</strong> {overdueInvoices.length} invoices ({overdueInvoices.map((i) => `${i.invoiceNumber} $${i.amount.toFixed(2)}`).join(', ')}) exceeded agreed credit terms.
                </span>
              </div>
              <button
                onClick={() => setRole('INVOICES_AR')}
                className="px-3 py-1 bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs rounded-lg shrink-0 transition-colors"
              >
                Resolve Collections &rarr;
              </button>
            </div>
          )}
        </div>
      )}

      {/* 10 LIVE DASHBOARD KPI CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div
          onClick={() => setRole('INVOICES_AR')}
          className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 cursor-pointer transition-all shadow-md group"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Gross Revenue</span>
            <DollarSign className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono text-white">
            ${totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-slate-400 font-mono mt-1">
            {totalLoadsCount} total loads recorded
          </div>
        </div>

        <div
          onClick={() => setRole('PER_UNIT_PROFIT')}
          className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 cursor-pointer transition-all shadow-md group"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Average RPM</span>
            <Truck className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono text-cyan-400">${rpm}</div>
          <div className="text-[10px] text-slate-400 font-mono mt-1">Revenue per logged mile</div>
        </div>

        <div
          onClick={() => setRole('PER_UNIT_PROFIT')}
          className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 cursor-pointer transition-all shadow-md group"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Net Operating Profit</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#F28C28] group-hover:scale-110 transition-transform" />
          </div>
          <div className={`mt-2 text-2xl font-black font-mono ${netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            ${netProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-slate-400 font-mono mt-1">{profitMargin}% net operating margin</div>
        </div>

        <div
          onClick={() => setRole('INVOICES_AR')}
          className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 cursor-pointer transition-all shadow-md group"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Outstanding A/R</span>
            <FileText className="w-3.5 h-3.5 text-indigo-400 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono text-white">
            ${outstandingInvoicesTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-amber-400 font-mono mt-1">{pendingInvoicesCount} invoices unpaid</div>
        </div>

        <div
          onClick={() => setRole('COMPANY_FLEET')}
          className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 cursor-pointer transition-all shadow-md group"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Fleet Utilization</span>
            <Percent className="w-3.5 h-3.5 text-purple-400 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono text-purple-400">{fleetUtilization}%</div>
          <div className="text-[10px] text-slate-400 font-mono mt-1">Active rolling power units</div>
        </div>

        <div
          onClick={() => setRole('DISPATCHER')}
          className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 cursor-pointer transition-all shadow-md group"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Total Loads</span>
            <Navigation className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono text-white">{totalLoadsCount}</div>
          <div className="text-[10px] text-emerald-400 font-mono mt-1">{loadsInTransit} currently in-transit</div>
        </div>

        <div
          onClick={() => setRole('DRIVER')}
          className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 cursor-pointer transition-all shadow-md group"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Active Drivers</span>
            <Users className="w-3.5 h-3.5 text-blue-400 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono text-white">
            {activeDrivers} / {drivers.length}
          </div>
          <div className="text-[10px] text-slate-400 font-mono mt-1">{drivers.length} enrolled drivers</div>
        </div>

        <div
          onClick={() => setRole('COMPANY_FLEET')}
          className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 cursor-pointer transition-all shadow-md group"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Power Units</span>
            <Truck className="w-3.5 h-3.5 text-teal-400 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono text-white">{availablePowerUnits}</div>
          <div className="text-[10px] text-slate-400 font-mono mt-1">{trucks.length} total fleet units</div>
        </div>

        <div
          onClick={() => setRole('PER_UNIT_PROFIT')}
          className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 cursor-pointer transition-all shadow-md group"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Total Logged Miles</span>
            <Activity className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono text-white">{totalMiles.toLocaleString()}</div>
          <div className="text-[10px] text-slate-400 font-mono mt-1">Sum of dispatched trip miles</div>
        </div>

        <div
          onClick={() => setRole('OWNER_OPERATOR')}
          className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 cursor-pointer transition-all shadow-md group"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Diesel Fuel Cost</span>
            <Fuel className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2 text-2xl font-black font-mono text-amber-400">
            ${fuelExpense.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-slate-400 font-mono mt-1">
            Avg: ${avgFuelCostPerGal}/gal · {periodStats.totalFuelGallons.toFixed(1)} gal ({dateRange})
          </div>
        </div>
      </div>

      {/* ANALYTICAL CHARTS & PIPELINE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-3xl bg-[#101C2C] border border-slate-800 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
            <div>
              <h3 className="font-extrabold text-white text-base flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#F28C28]" />
                Revenue vs. Fuel vs. Net Margin by Power Unit
              </h3>
              <p className="text-xs text-slate-400">
                Real unit-by-unit breakdown computed from SQLite loads, fuel receipts, maintenance, and settlements.
              </p>
            </div>
            <span className="text-xs font-mono text-emerald-400 font-bold">Avg RPM: ${rpm} / mi</span>
          </div>

          {perUnitProfitability.length === 0 ? (
            <div className="py-10 px-4 rounded-2xl bg-slate-900/60 border border-dashed border-slate-800 text-center space-y-3">
              <p className="text-sm font-bold text-white">No Power Units or Financial Activity Yet</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Enroll your first truck or box truck and dispatch a load to populate real-time revenue, fuel burn, and operating margin analytics.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  onClick={() => setRole('COMPANY_FLEET')}
                  className="px-4 py-2 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold text-xs"
                >
                  Enroll Power Unit &rarr;
                </button>
                <button
                  onClick={() => setRole('DISPATCHER')}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700"
                >
                  Create First Load
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              {perUnitProfitability.map((unit) => {
                const revWidth = Math.min(100, (unit.grossRevenue / maxUnitRevenue) * 100);
                const fuelWidth = Math.min(100, (unit.fuelCost / maxUnitRevenue) * 100);
                const marginWidth = Math.min(100, (Math.max(0, unit.netProfit) / maxUnitRevenue) * 100);

                return (
                  <div key={unit.truckId} className="space-y-1.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800/80">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="font-bold text-white">
                        {unit.unitNumber} · {unit.makeModel}
                      </span>
                      <span className="text-slate-400 font-semibold">
                        RPM: <b className="text-cyan-400">${unit.rpm.toFixed(2)}</b> · Rev:{' '}
                        <b className="text-white">${unit.grossRevenue.toLocaleString()}</b>
                      </span>
                    </div>

                    <div className="space-y-1 text-[10px] font-mono">
                      <div className="flex items-center gap-2">
                        <span className="w-16 text-slate-500">Gross Rev</span>
                        <div className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full" style={{ width: `${revWidth}%` }} />
                        </div>
                        <span className="w-20 text-right text-emerald-400 font-bold">${unit.grossRevenue.toFixed(0)}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="w-16 text-slate-500">Fuel Cost</span>
                        <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div className="h-full bg-amber-400 rounded-full" style={{ width: `${fuelWidth}%` }} />
                        </div>
                        <span className="w-20 text-right text-amber-400">${unit.fuelCost.toFixed(0)}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="w-16 text-slate-500">Net Profit</span>
                        <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div className="h-full bg-[#F28C28] rounded-full" style={{ width: `${marginWidth}%` }} />
                        </div>
                        <span className="w-20 text-right text-[#FFAA4C] font-bold">${unit.netProfit.toFixed(0)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-2 flex items-center justify-between text-xs text-slate-400 font-mono">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Gross Freight
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Diesel Fuel
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F28C28]" /> Net Profit
              </span>
            </div>

            <button onClick={() => setRole('PER_UNIT_PROFIT')} className="text-[#FFAA4C] hover:underline font-bold">
              Drill into Truck P&amp;L &rarr;
            </button>
          </div>
        </div>

        {/* Right 1 Col: Load Status Distribution & Quick Dispatch */}
        <div className="p-6 rounded-3xl bg-[#101C2C] border border-slate-800 shadow-xl flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="font-extrabold text-white text-base flex items-center gap-2">
                <Navigation className="w-4 h-4 text-indigo-400" />
                Live Freight Pipeline
              </h3>
              <span className="text-xs font-mono text-slate-400">{totalLoadsCount} Loads Total</span>
            </div>

            <div className="space-y-3 mt-4 text-xs font-mono">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-cyan-400" />
                  Rolling In-Transit
                </span>
                <span className="text-cyan-400 font-black text-sm">{loadsInTransit}</span>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  Loaded at Shipper
                </span>
                <span className="text-amber-400 font-black text-sm">{loadsLoaded}</span>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  At Delivery Dock
                </span>
                <span className="text-emerald-400 font-black text-sm">{loadsAtDelivery}</span>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-indigo-400" />
                  Dispatched / Assigned
                </span>
                <span className="text-indigo-400 font-black text-sm">{loadsDispatched}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-800">
            <button
              onClick={() => setRole('DISPATCHER')}
              className="w-full py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-orange-500/10 transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              Open Dispatch Command
            </button>

            <button
              onClick={() => setRole('COMPANY_FLEET')}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <Radio className="w-4 h-4 text-cyan-400" />
              Manage Fleet Inventory
            </button>
          </div>
        </div>
      </div>

      {/* EARNINGS BY POWER UNIT SUMMARY CARDS */}
      <div className="p-6 rounded-3xl bg-[#101C2C] border border-slate-800 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div>
            <h3 className="font-extrabold text-white text-base flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#F28C28]" />
              Earnings by Power Unit (Live P&amp;L Performance)
            </h3>
            <p className="text-xs text-slate-400">
              Unit-level profit contribution, logged miles, and net operating margins.
            </p>
          </div>

          <button
            onClick={() => setRole('PER_UNIT_PROFIT')}
            className="text-xs text-[#FFAA4C] hover:text-white font-bold flex items-center gap-1 transition-colors"
          >
            Full Unit Matrix &rarr;
          </button>
        </div>

        {perUnitProfitability.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 text-center text-xs text-slate-400">
            $0.00 unit earnings recorded. Enroll power units in Fleet Management and assign loads to track live unit profitability.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {perUnitProfitability.slice(0, 8).map((truckUnit) => (
              <div
                key={truckUnit.truckId}
                onClick={() => setRole('PER_UNIT_PROFIT')}
                className="p-4 rounded-2xl bg-slate-900 border border-slate-800/90 hover:border-slate-700 cursor-pointer transition-all shadow-md flex flex-col justify-between space-y-2"
              >
                <div>
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-bold text-white text-sm flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-[#F28C28]" />
                      {truckUnit.unitNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400">
                      {truckUnit.profitMarginPercent.toFixed(1)}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">{truckUnit.makeModel}</div>
                  <div className="text-[10px] text-slate-500 font-mono">Driver: {truckUnit.assignedDriver}</div>
                </div>

                <div className="pt-2 border-t border-slate-800 grid grid-cols-2 gap-2 text-xs font-mono">
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase block">Gross Rev</span>
                    <span className="text-white font-bold">${truckUnit.grossRevenue.toLocaleString()}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] text-slate-500 uppercase block">Net Profit</span>
                    <span className={`font-bold ${truckUnit.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      ${truckUnit.netProfit.toFixed(0)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
