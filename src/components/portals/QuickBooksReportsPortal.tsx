import React, { useState } from 'react';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Layers,
  Database,
  CheckCircle2,
  RefreshCw,
  Link2,
} from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';

export const QuickBooksReportsPortal: React.FC = () => {
  const {
    activeCarrier,
    invoices,
    fuelRecords,
    expenses,
    settlements,
    factoringSchedules,
    trucks,
    trailers,
    metrics,
    integrationsStatus,
    quickbooksLogs,
    connectQuickBooks,
    syncQuickBooksInvoices,
    syncQuickBooksExpenses,
    showToast,
  } = useTrucking();

  const [syncingCategory, setSyncingCategory] = useState<'REVENUE' | 'EXPENSES' | null>(null);
  const qbConfigured = Boolean(integrationsStatus?.quickBooks);

  const chartOfAccounts = [
    { code: '4000', name: 'Freight Linehaul Revenue', type: 'INCOME', normalBalance: 'Credit', haulpilotMapping: 'Invoices > Linehaul', amount: `$${metrics.grossRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
    { code: '4010', name: 'Fuel Surcharge (FSC)', type: 'INCOME', normalBalance: 'Credit', haulpilotMapping: 'Invoices > FSC Surcharge', amount: `$${invoices.reduce((s, i) => s + i.fuelSurcharge, 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
    { code: '5010', name: 'Diesel Fuel & DEF Fluid', type: 'COGS / EXPENSE', normalBalance: 'Debit', haulpilotMapping: 'Fuel Log Receipts', amount: `$${metrics.fuelExpense.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
    { code: '5020', name: 'Highway Tolls & CAT Scales', type: 'COGS / EXPENSE', normalBalance: 'Debit', haulpilotMapping: 'Driver Expenses', amount: `$${metrics.otherExpenses.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
    { code: '5030', name: 'Fleet Maintenance & Tires', type: 'OPERATING_EXPENSE', normalBalance: 'Debit', haulpilotMapping: 'Maintenance Work Orders', amount: `$${metrics.maintenanceExpense.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
    { code: '5040', name: 'Driver Settlements & Payroll', type: 'PAYROLL_EXPENSE', normalBalance: 'Debit', haulpilotMapping: 'Settlement Statements', amount: `$${metrics.driverPayroll.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
    { code: '5050', name: 'Factoring Discount Fees', type: 'FINANCIAL_EXPENSE', normalBalance: 'Debit', haulpilotMapping: 'Factoring Schedules', amount: `$${metrics.factoringFees.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
    { code: '1200', name: 'Accounts Receivable (A/R)', type: 'CURRENT_ASSET', normalBalance: 'Debit', haulpilotMapping: 'Uncollected Invoices', amount: `$${metrics.outstandingAR.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
  ];

  const downloadCSV = (filename: string, csvContent: string, label: string) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('SUCCESS', 'CSV Exported', `${label} downloaded.`);
  };

  const handleExportCategoryCSV = (cat: 'REVENUE' | 'EXPENSES' | 'PAYROLL' | 'FACTORING') => {
    const dateTag = new Date().toISOString().split('T')[0];
    if (cat === 'REVENUE') {
      const header = 'InvoiceNumber,LoadNumber,Broker,IssueDate,DueDate,Linehaul,FSC,Detention,Lumper,TotalAmount,Status\n';
      const rows = invoices
        .map((i) => `"${i.invoiceNumber}","${i.loadNumber}","${i.brokerName}","${i.issueDate}","${i.dueDate}",${i.linehaulAmount},${i.fuelSurcharge},${i.detentionAmount},${i.lumperAmount},${i.amount},"${i.status}"`)
        .join('\n');
      downloadCSV(`HaulPilot_GL_Revenue_${dateTag}.csv`, header + rows, 'Freight Revenue CSV');
    } else if (cat === 'EXPENSES') {
      const header = 'RecordType,Date,State,Description,Gallons,Amount,Status\n';
      const fuelRows = fuelRecords.map((f) => `"FUEL","${f.date}","${f.state}","${f.stationName} (${f.city})",${f.gallons},${f.totalCost},"RECORDED"`);
      const expRows = expenses.map((e) => `"${e.category}","${e.date}","${e.state}","${e.description}",0,${e.amount},"${e.status}"`);
      downloadCSV(`HaulPilot_GL_Fuel_Expenses_${dateTag}.csv`, header + [...fuelRows, ...expRows].join('\n'), 'Fuel & Expenses CSV');
    } else if (cat === 'PAYROLL') {
      const header = 'StatementNumber,DriverId,WeekEnding,TotalMiles,GrossPay,NetPay,Status\n';
      const rows = settlements
        .map((s) => `"${s.statementNumber}","${s.driverId}","${s.weekEndingDate}",${s.totalMiles},${s.grossPay},${s.netPay},"${s.status}"`)
        .join('\n');
      downloadCSV(`HaulPilot_GL_Payroll_${dateTag}.csv`, header + rows, 'Driver Settlements CSV');
    } else {
      const header = 'ScheduleNumber,FactoringCompany,SubmissionDate,InvoiceCount,TotalInvoiced,AdvanceAmount,FeeAmount,NetFunded,Status\n';
      const rows = factoringSchedules
        .map((f) => `"${f.scheduleNumber}","${f.factoringCompany}","${f.submissionDate}",${f.invoiceCount},${f.totalInvoiced},${f.advanceAmount},${f.factoringFeeAmount},${f.netFundedAmount},"${f.status}"`)
        .join('\n');
      downloadCSV(`HaulPilot_GL_Factoring_${dateTag}.csv`, header + rows, 'Factoring Reconciliations CSV');
    }
  };

  const handleDownloadFinancialReport = (reportId: string) => {
    const dateTag = new Date().toISOString().split('T')[0];
    if (reportId === 'PL') {
      const header = 'AccountCode,AccountName,Type,SourceMapping,CalculatedBalance\n';
      const rows = chartOfAccounts
        .map((c) => `"${c.code}","${c.name}","${c.type}","${c.haulpilotMapping}","${c.amount}"`)
        .join('\n');
      downloadCSV(`HaulPilot_PnL_COA_${dateTag}.csv`, header + rows, 'Carrier P&L & Chart of Accounts CSV');
    } else if (reportId === 'IFTA') {
      const header = 'State,GallonsPurchased,TotalDieselCost,Transactions\n';
      const byState: Record<string, { gal: number; cost: number; count: number }> = {};
      fuelRecords.forEach((f) => {
        if (!byState[f.state]) byState[f.state] = { gal: 0, cost: 0, count: 0 };
        byState[f.state].gal += f.gallons;
        byState[f.state].cost += f.totalCost;
        byState[f.state].count += 1;
      });
      const rows = Object.entries(byState)
        .map(([st, v]) => `"${st}",${v.gal.toFixed(2)},${v.cost.toFixed(2)},${v.count}`)
        .join('\n');
      downloadCSV(`HaulPilot_IFTA_Summary_${dateTag}.csv`, header + rows, 'IFTA Jurisdiction CSV');
    } else if (reportId === 'PAYROLL_1099') {
      handleExportCategoryCSV('PAYROLL');
    } else {
      const header = 'AssetType,UnitNumber,Make,Year,VINorPlate,Status,EquipmentType\n';
      const truckRows = trucks.map((t) => `"POWER_UNIT","${t.unitNumber}","${t.make} ${t.model}",${t.year},"${t.vin}","${t.status}","${t.equipmentType || 'N/A'}"`);
      const trailerRows = trailers.map((tr) => `"TRAILER","${tr.unitNumber}","${tr.make}",${tr.year},"${tr.licensePlate}","${tr.status}","${tr.type}"`);
      downloadCSV(`HaulPilot_Equipment_Assets_${dateTag}.csv`, header + [...truckRows, ...trailerRows].join('\n'), 'Equipment Asset Schedule CSV');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F28C28]/20 text-[#FFAA4C] border border-[#F28C28]/30 uppercase tracking-widest">
              Accounting Ledger & QuickBooks CSV Export
            </span>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            General Ledger Export & Financial Reports
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Export double-entry accounting ledgers derived directly from live carrier invoices, fuel receipts, driver settlements, and factoring schedules.
          </p>
        </div>

        <button
          onClick={() => handleDownloadFinancialReport('PL')}
          className="px-4 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-orange-500/20 transition-all shrink-0"
        >
          <Download className="w-4 h-4" />
          Export COA & P&L CSV
        </button>
      </div>

      {/* Honest QuickBooks OAuth Configuration Banner */}
      <div
        className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
          qbConfigured
            ? 'bg-emerald-950/20 border-emerald-800/40 text-emerald-300'
            : 'bg-amber-950/20 border-amber-800/40 text-amber-200'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {qbConfigured ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-bold">
              {qbConfigured
                ? 'QuickBooks Online OAuth 2.0 Credentials Configured'
                : 'QuickBooks Online Cloud OAuth Not Configured'}
            </div>
            <p className="text-slate-300 mt-0.5">
              {qbConfigured
                ? 'Live QuickBooks cloud OAuth keys are present. Use the CSV exports below for immediate QuickBooks Online import.'
                : 'Live QuickBooks OAuth sync requires server environment variables QUICKBOOKS_CLIENT_ID and QUICKBOOKS_CLIENT_SECRET. All accounting ledgers below export directly as QuickBooks-compatible CSV files from your live SQLite records.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={connectQuickBooks}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-semibold flex items-center gap-1.5"
          >
            <Link2 className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>Connect QuickBooks</span>
          </button>
          <button
            type="button"
            disabled={syncingCategory !== null}
            onClick={async () => {
              setSyncingCategory('REVENUE');
              await syncQuickBooksInvoices();
              setSyncingCategory(null);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingCategory === 'REVENUE' ? 'animate-spin' : ''}`} />
            <span>Sync Invoices</span>
          </button>
          <button
            type="button"
            disabled={syncingCategory !== null}
            onClick={async () => {
              setSyncingCategory('EXPENSES');
              await syncQuickBooksExpenses();
              setSyncingCategory(null);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-emerald-300 font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingCategory === 'EXPENSES' ? 'animate-spin' : ''}`} />
            <span>Sync Expenses</span>
          </button>
          <span className="font-mono text-[11px] px-2.5 py-1 rounded bg-slate-900 border border-slate-700">
            {activeCarrier?.name || 'Carrier Workspace'}
          </span>
        </div>
      </div>

      {/* Real Database Record Export Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { cat: 'REVENUE' as const, label: 'Freight Revenue', sub: 'Invoices & Accessorials', count: `${invoices.length} Invoices` },
          { cat: 'EXPENSES' as const, label: 'Fuel & Road Expenses', sub: 'Diesel receipts & road tolls', count: `${fuelRecords.length + expenses.length} Records` },
          { cat: 'PAYROLL' as const, label: 'Driver Settlements', sub: 'Weekly net earnings & deductions', count: `${settlements.length} Statements` },
          { cat: 'FACTORING' as const, label: 'Factoring Reconciliations', sub: 'Advances & reserve holdbacks', count: `${factoringSchedules.length} Schedules` },
        ].map((item) => (
          <div
            key={item.cat}
            className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 flex flex-col justify-between space-y-3 shadow-md"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">{item.label}</span>
                <span className="text-[10px] font-mono text-slate-400">{item.count}</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">{item.sub}</p>
            </div>

            <button
              onClick={() => handleExportCategoryCSV(item.cat)}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold font-mono flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#F28C28]" />
              Export {item.cat} CSV
            </button>
          </div>
        ))}
      </div>

      {/* Chart of Accounts Mapping Table */}
      <div className="rounded-2xl bg-[#101C2C] border border-slate-800 overflow-hidden shadow-xl">
        <div className="p-4 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#F28C28]" />
            Chart of Accounts Live Ledger Mapping
          </h2>
          <span className="text-xs font-mono text-slate-400">
            Computed from SQLite Workspace Data
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Account Code</th>
                <th className="py-3 px-4">Account Name</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Balance Side</th>
                <th className="py-3 px-4">HaulPilot 360 Source</th>
                <th className="py-3 px-4 text-right">Current Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {chartOfAccounts.map((coa) => (
                <tr key={coa.code} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-bold text-[#FFAA4C]">#{coa.code}</td>
                  <td className="py-3 px-4 text-white font-sans font-medium">{coa.name}</td>
                  <td className="py-3 px-4 text-slate-400">{coa.type}</td>
                  <td className="py-3 px-4 text-slate-400">{coa.normalBalance}</td>
                  <td className="py-3 px-4 text-cyan-400 font-sans">{coa.haulpilotMapping}</td>
                  <td className="py-3 px-4 text-right font-bold text-white">{coa.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Custom Financial Statement Downloads */}
      <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <h3 className="font-bold text-white text-sm flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            Downloadable Trucking Financial Reports (CSV)
          </h3>
          <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1">
            <Database className="w-3.5 h-3.5 text-cyan-400" />
            Live Workspace Export
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { id: 'PL', title: 'Full Carrier P&L & Chart of Accounts', desc: 'Freight revenues, fuel COGS, maintenance, payroll & net margin' },
            { id: 'IFTA', title: 'IFTA Quarterly State Fuel Tax Schedule', desc: 'Jurisdiction-by-jurisdiction diesel gallons purchased and total cost' },
            { id: 'PAYROLL_1099', title: 'Driver Compensation & Settlement Ledger', desc: 'Year-to-date driver settlements, miles, and net pay' },
            { id: 'ASSETS', title: 'Equipment Asset Roster Schedule', desc: `${trucks.length} power units and ${trailers.length} trailers registered` },
          ].map((rpt) => (
            <div
              key={rpt.id}
              className="p-3.5 rounded-xl bg-slate-900 border border-slate-800/80 flex items-center justify-between gap-3 text-xs"
            >
              <div>
                <h4 className="font-bold text-white">{rpt.title}</h4>
                <p className="text-[11px] text-slate-400">{rpt.desc}</p>
              </div>

              <button
                onClick={() => handleDownloadFinancialReport(rpt.id)}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold transition-colors flex items-center gap-1.5 shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#F28C28]" />
                <span>CSV</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* QuickBooks Sync Audit Logs */}
      <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-xl space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="font-bold text-white text-sm">QuickBooks Cloud Sync Audit History</h3>
          <span className="text-[11px] font-mono text-slate-400">{quickbooksLogs.length} event(s)</span>
        </div>
        {quickbooksLogs.length === 0 ? (
          <div className="p-4 text-center rounded-xl bg-slate-950 border border-dashed border-slate-800 text-xs text-slate-400">
            No QuickBooks Online sync attempts recorded yet for this workspace.
          </div>
        ) : (
          <div className="space-y-2 text-xs font-mono">
            {quickbooksLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <span className="text-white font-bold">{log.category}</span>
                  <span className="text-slate-400 ml-2">({log.recordCount} records)</span>
                  <div className="text-slate-400 font-sans text-[11px] mt-0.5">{log.details}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      log.status === 'SUCCESS'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-rose-500/20 text-rose-400'
                    }`}
                  >
                    {log.status}
                  </span>
                  <span className="text-slate-500 text-[11px]">{new Date(log.syncDate).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
