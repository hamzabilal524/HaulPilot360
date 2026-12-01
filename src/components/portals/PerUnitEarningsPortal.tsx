import React, { useState, useMemo } from 'react';
import { Truck, DollarSign, TrendingUp, Percent, Download, ArrowUpDown } from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';
import { PerUnitProfitability } from '../../types/trucking';

export const PerUnitEarningsPortal: React.FC = () => {
  const { perUnitProfitability, setRole, showToast } = useTrucking();
  const [selectedUnit, setSelectedUnit] = useState<string>('ALL');
  const [sortField, setSortField] = useState<'netProfit' | 'grossRevenue' | 'rpm' | 'profitMarginPercent'>('netProfit');
  const [sortAsc, setSortAsc] = useState(false);
  const [detailModalUnit, setDetailModalUnit] = useState<PerUnitProfitability | null>(null);

  const filteredUnits = perUnitProfitability
    .filter((u) => selectedUnit === 'ALL' || u.unitNumber === selectedUnit)
    .sort((a, b) => {
      const diff = a[sortField] - b[sortField];
      return sortAsc ? diff : -diff;
    });

  const totalFleetRevenue = perUnitProfitability.reduce((sum, u) => sum + u.grossRevenue, 0);
  const totalFleetProfit = perUnitProfitability.reduce((sum, u) => sum + u.netProfit, 0);
  const totalFleetMiles = perUnitProfitability.reduce((sum, u) => sum + u.totalMiles, 0);
  const avgFleetRPM = totalFleetMiles > 0 ? (totalFleetRevenue / totalFleetMiles).toFixed(2) : '0.00';
  const overallMargin = totalFleetRevenue > 0 ? ((totalFleetProfit / totalFleetRevenue) * 100).toFixed(1) : '0.0';

  const topUnit = useMemo(() => {
    if (perUnitProfitability.length === 0) return null;
    return [...perUnitProfitability].sort((a, b) => b.netProfit - a.netProfit)[0];
  }, [perUnitProfitability]);

  const handleExportCSV = () => {
    let csv =
      'Unit,Model,Driver,Gross Revenue,Total Miles,Loaded Miles,Empty Miles,RPM,Fuel,Maintenance,Driver Pay,Insurance,Factoring,Net Profit,Margin %\n';
    filteredUnits.forEach((u) => {
      csv += `${u.unitNumber},"${u.makeModel}","${u.assignedDriver}",${u.grossRevenue},${u.totalMiles},${u.loadedMiles},${u.emptyMiles},${u.rpm},${u.fuelCost},${u.maintenanceCost},${u.driverPay},${u.insuranceAllocation},${u.factoringFee},${u.netProfit},${u.profitMarginPercent}%\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'HaulPilot_Per_Unit_Profitability.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('SUCCESS', 'Unit P&L Exported', 'CSV spreadsheet generated from live unit records.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-xl">
        <div>
          <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F28C28]/20 text-[#FFAA4C] border border-[#F28C28]/30 uppercase tracking-widest">
            Fleet Cost Accounting &amp; Unit Economics
          </span>
          <h1 className="text-2xl font-black text-white tracking-tight mt-1">
            Per-Unit Earnings &amp; Profitability (P&amp;L)
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Truck-by-truck operating ledger calculated from dispatched loads, diesel fuel, maintenance, and driver settlements.
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-2 transition-colors shrink-0 shadow-sm"
        >
          <Download className="w-4 h-4 text-[#F28C28]" />
          Export P&amp;L Matrix CSV
        </button>
      </div>

      {/* Aggregate KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-400 uppercase tracking-wider font-semibold">
            <span>Fleet Gross Revenue</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-black font-mono text-white mt-2">
            ${totalFleetRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-slate-500 font-mono mt-1">
            {perUnitProfitability.length} commercial power units
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-400 uppercase tracking-wider font-semibold">
            <span>Combined Net Profit</span>
            <TrendingUp className="w-4 h-4 text-[#F28C28]" />
          </div>
          <p className={`text-3xl font-black font-mono mt-2 ${totalFleetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            ${totalFleetProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-slate-500 font-mono mt-1">{overallMargin}% overall fleet margin</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-400 uppercase tracking-wider font-semibold">
            <span>Fleet Average RPM</span>
            <Truck className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-3xl font-black font-mono text-cyan-400 mt-2">${avgFleetRPM}</p>
          <p className="text-[11px] text-slate-500 font-mono mt-1">Across {totalFleetMiles.toLocaleString()} total miles</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-400 uppercase tracking-wider font-semibold">
            <span>Top Performing Unit</span>
            <Percent className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-black font-mono text-white mt-2">
            {topUnit ? `${topUnit.unitNumber} (${topUnit.profitMarginPercent.toFixed(1)}%)` : '—'}
          </p>
          <p className="text-[11px] text-slate-500 font-mono mt-1">
            {topUnit ? `$${topUnit.netProfit.toFixed(2)} net (${topUnit.assignedDriver})` : 'No units tracked yet'}
          </p>
        </div>
      </div>

      {perUnitProfitability.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#101C2C] border border-dashed border-slate-800 text-center space-y-3">
          <p className="text-sm font-bold text-white">No Power Units Enrolled</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Enroll trucks in Fleet Management and assign loads to track unit-by-unit profitability and RPM.
          </p>
          <button
            onClick={() => setRole('COMPANY_FLEET')}
            className="px-4 py-2 rounded-xl bg-[#F28C28] text-black font-bold text-xs"
          >
            Enroll Power Unit &rarr;
          </button>
        </div>
      ) : (
        <>
          <div className="p-4 rounded-xl bg-[#101C2C] border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 w-full md:w-auto">
              <span className="text-xs text-slate-400 font-semibold whitespace-nowrap">Filter Unit:</span>
              <select
                value={selectedUnit}
                onChange={(e) => setSelectedUnit(e.target.value)}
                className="px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-[#F28C28]"
              >
                <option value="ALL">All Power Units ({perUnitProfitability.length})</option>
                {perUnitProfitability.map((u) => (
                  <option key={u.truckId} value={u.unitNumber}>
                    {u.unitNumber} - {u.makeModel}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto">
              <span className="text-xs text-slate-400 font-semibold whitespace-nowrap">Sort by:</span>
              <button
                onClick={() => {
                  if (sortField === 'netProfit') setSortAsc(!sortAsc);
                  else {
                    setSortField('netProfit');
                    setSortAsc(false);
                  }
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                  sortField === 'netProfit' ? 'bg-[#F28C28] text-black font-bold' : 'bg-slate-900 text-slate-400'
                }`}
              >
                Net Profit <ArrowUpDown className="w-3 h-3" />
              </button>

              <button
                onClick={() => {
                  if (sortField === 'rpm') setSortAsc(!sortAsc);
                  else {
                    setSortField('rpm');
                    setSortAsc(false);
                  }
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                  sortField === 'rpm' ? 'bg-[#F28C28] text-black font-bold' : 'bg-slate-900 text-slate-400'
                }`}
              >
                RPM <ArrowUpDown className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-[#101C2C] border border-slate-800 overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/80 text-slate-400 font-semibold border-b border-slate-800 uppercase tracking-wider font-mono">
                  <tr>
                    <th className="py-3 px-4">Power Unit</th>
                    <th className="py-3 px-4">Driver</th>
                    <th className="py-3 px-4 text-right">Gross Rev</th>
                    <th className="py-3 px-4 text-right">Miles</th>
                    <th className="py-3 px-4 text-right">RPM</th>
                    <th className="py-3 px-4 text-right">Fuel Cost</th>
                    <th className="py-3 px-4 text-right">Maint.</th>
                    <th className="py-3 px-4 text-right">Driver Pay</th>
                    <th className="py-3 px-4 text-right">Net Profit</th>
                    <th className="py-3 px-4 text-right">Margin %</th>
                    <th className="py-3 px-4 text-center">Ledger</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {filteredUnits.map((u) => (
                    <tr key={u.truckId} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4 font-sans">
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-[#F28C28]" />
                          {u.unitNumber}
                        </div>
                        <div className="text-[11px] text-slate-400">{u.makeModel}</div>
                      </td>
                      <td className="py-3.5 px-4 font-sans text-slate-300">{u.assignedDriver}</td>
                      <td className="py-3.5 px-4 text-right font-bold text-white">${u.grossRevenue.toLocaleString()}</td>
                      <td className="py-3.5 px-4 text-right text-slate-300">{u.totalMiles.toLocaleString()} mi</td>
                      <td className="py-3.5 px-4 text-right font-bold text-cyan-400">${u.rpm.toFixed(2)}</td>
                      <td className="py-3.5 px-4 text-right text-amber-400">${u.fuelCost.toLocaleString()}</td>
                      <td className="py-3.5 px-4 text-right text-rose-400">${u.maintenanceCost.toLocaleString()}</td>
                      <td className="py-3.5 px-4 text-right text-slate-300">${u.driverPay.toLocaleString()}</td>
                      <td className="py-3.5 px-4 text-right font-bold">
                        <span className={u.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          ${u.netProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold">
                        <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-200">
                          {u.profitMarginPercent.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => setDetailModalUnit(u)}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-sans font-semibold transition-colors"
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {detailModalUnit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#101C2C] border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-700">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Truck className="w-5 h-5 text-[#F28C28]" />
                {detailModalUnit.unitNumber} Comprehensive P&amp;L Statement
              </h3>
              <button onClick={() => setDetailModalUnit(null)} className="text-slate-400 hover:text-white">
                &times;
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs font-mono divide-y divide-slate-800">
              <div className="flex justify-between py-1.5 font-bold text-emerald-400">
                <span>Gross Freight Revenue</span>
                <span>+${detailModalUnit.grossRevenue.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-1.5 text-slate-300">
                <span>Diesel Fuel &amp; DEF</span>
                <span>-${detailModalUnit.fuelCost.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-1.5 text-slate-300">
                <span>Preventive Maintenance</span>
                <span>-${detailModalUnit.maintenanceCost.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-1.5 text-slate-300">
                <span>Driver Pay / Settlements</span>
                <span>-${detailModalUnit.driverPay.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-1.5 text-slate-300">
                <span>Insurance Allocation</span>
                <span>-${detailModalUnit.insuranceAllocation.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-1.5 text-slate-300">
                <span>Factoring Fee</span>
                <span>-${detailModalUnit.factoringFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-2 font-bold text-base border-t-2 border-slate-700">
                <span className="text-white">Net Unit Operating Profit</span>
                <span className="text-emerald-400">
                  ${detailModalUnit.netProfit.toFixed(2)} ({detailModalUnit.profitMarginPercent.toFixed(1)}%)
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
