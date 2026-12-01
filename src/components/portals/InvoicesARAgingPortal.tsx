import React, { useState } from 'react';
import {
  FileText,
  PlusCircle,
  Download,
  Search,
  X,
  DollarSign,
  History,
} from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';
import { Invoice } from '../../types/trucking';

export const InvoicesARAgingPortal: React.FC = () => {
  const {
    invoices,
    invoicePayments,
    addInvoice,
    updateInvoiceStatus,
    recordInvoicePayment,
    loads,
    brokers,
    activeCarrier,
    showToast,
    triggerFeatureGate,
  } = useTrucking();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Record Payment Modal State
  const [payTargetInvoice, setPayTargetInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<string>('ACH');
  const [payRefNumber, setPayRefNumber] = useState<string>('');
  const [payDate, setPayDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [payNotes, setPayNotes] = useState<string>('');
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // New Invoice form state
  const [selectedLoadId, setSelectedLoadId] = useState('');
  const [invoiceBrokerName, setInvoiceBrokerName] = useState('');
  const [linehaul, setLinehaul] = useState<number>(3000);
  const [fuelSurcharge, setFuelSurcharge] = useState<number>(350);
  const [detention, setDetention] = useState<number>(0);
  const [lumper, setLumper] = useState<number>(0);
  const [invoiceNotes, setInvoiceNotes] = useState('');

  // Remaining Balance helper
  const remainingBalance = (inv: Invoice) => Math.max(0, inv.amount - (inv.paidAmount || 0));

  // Aging Calculations using remaining A/R balance
  const currentBucket = invoices
    .filter((i) => i.status !== 'PAID' && i.agingDays <= 30)
    .reduce((sum, i) => sum + remainingBalance(i), 0);

  const bucket31to60 = invoices
    .filter((i) => i.status !== 'PAID' && i.agingDays > 30 && i.agingDays <= 60)
    .reduce((sum, i) => sum + remainingBalance(i), 0);

  const bucket61to90 = invoices
    .filter((i) => i.status !== 'PAID' && i.agingDays > 60 && i.agingDays <= 90)
    .reduce((sum, i) => sum + remainingBalance(i), 0);

  const bucket90plus = invoices
    .filter((i) => i.status !== 'PAID' && i.agingDays > 90)
    .reduce((sum, i) => sum + remainingBalance(i), 0);

  const openRecordPaymentModal = (inv: Invoice) => {
    setPayTargetInvoice(inv);
    setPayAmount(Number(remainingBalance(inv).toFixed(2)));
    setPayMethod('ACH');
    setPayRefNumber(`ACH-${Math.floor(100000 + Math.random() * 900000)}`);
    setPayDate(new Date().toISOString().split('T')[0]);
    setPayNotes('');
  };

  const handleRecordPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTargetInvoice) return;
    setSubmittingPayment(true);
    const ok = await recordInvoicePayment(payTargetInvoice.id, {
      amount: Number(payAmount),
      paymentMethod: payMethod,
      referenceNumber: payRefNumber.trim(),
      paymentDate: payDate,
      notes: payNotes.trim() || undefined,
    });
    setSubmittingPayment(false);
    if (ok) {
      setPayTargetInvoice(null);
    }
  };

  // Filtered invoices
  const filteredInvoices = invoices.filter((inv) => {
    const matchesStatus = filterStatus === 'ALL' || inv.status === filterStatus;
    const matchesSearch =
      inv.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inv.brokerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inv.loadNumber.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const handleSelectLoad = (loadId: string) => {
    setSelectedLoadId(loadId);
    const ld = loads.find((l) => l.id === loadId);
    if (ld) {
      setInvoiceBrokerName(ld.brokerOrShipper);
      setLinehaul(ld.rate);
      setFuelSurcharge(Math.round(ld.miles * 0.28));
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!triggerFeatureGate('Invoice Creation')) return;

    const totalAmount = Number(linehaul) + Number(fuelSurcharge) + Number(detention) + Number(lumper);
    const ld = loads.find((l) => l.id === selectedLoadId);
    const matchedBroker = brokers.find(
      (b) => b.companyName.toLowerCase() === invoiceBrokerName.trim().toLowerCase()
    );

    const issueDate = new Date().toISOString().split('T')[0];
    const dueDateObj = new Date();
    dueDateObj.setDate(dueDateObj.getDate() + (matchedBroker?.daysToPay || 30));
    const dueDate = dueDateObj.toISOString().split('T')[0];

    const ok = await addInvoice({
      carrierId: activeCarrier?.id || '',
      loadId: selectedLoadId || '',
      loadNumber: ld ? ld.loadNumber : 'CUSTOM',
      brokerId: matchedBroker?.id || '',
      brokerName: invoiceBrokerName || 'Direct Shipper',
      issueDate,
      dueDate,
      amount: totalAmount,
      linehaulAmount: Number(linehaul),
      fuelSurcharge: Number(fuelSurcharge),
      detentionAmount: Number(detention),
      lumperAmount: Number(lumper),
      status: 'SUBMITTED',
      agingDays: 0,
      notes: invoiceNotes || 'Invoiced with signed delivery bill of lading.',
    });
    if (!ok) return;

    setShowCreateModal(false);
    setSelectedLoadId('');
    setInvoiceBrokerName('');
    setInvoiceNotes('');
  };

  const handleExportInvoicesCSV = () => {
    const header = 'Invoice Number,Load Number,Broker,Issue Date,Due Date,Amount,Linehaul,FSC,Detention,Status,Aging Days\n';
    const rows = filteredInvoices
      .map(
        (i) =>
          `"${i.invoiceNumber}","${i.loadNumber}","${i.brokerName}","${i.issueDate}","${i.dueDate}",${i.amount.toFixed(2)},${i.linehaulAmount.toFixed(2)},${i.fuelSurcharge.toFixed(2)},${i.detentionAmount.toFixed(2)},"${i.status}",${i.agingDays}`
      )
      .join('\n');

    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `HaulPilot_Invoices_AR_Aging_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('SUCCESS', 'Invoices Exported', 'CSV report saved to downloads folder.');
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F28C28]/20 text-[#FFAA4C] border border-[#F28C28]/30 uppercase tracking-widest">
              Accounts Receivable & Freight Billing
            </span>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            Invoicing & A/R Aging Ledger
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Load-linked commercial invoicing, 30-60-90+ day aging buckets, detention/lumper itemization, and collections.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleExportInvoicesCSV}
            disabled={filteredInvoices.length === 0}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-2 transition-colors shadow-sm disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#F28C28]" />
            Export CSV
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-orange-500/20 transition-all shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            Create Freight Invoice
          </button>
        </div>
      </div>

      {/* A/R Aging Summary Buckets */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block font-bold">
            Current (0 - 30 Days)
          </span>
          <span className="text-2xl font-black font-mono text-emerald-400 mt-1 block">
            ${currentBucket.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">
            {invoices.filter((i) => i.status !== 'PAID' && i.agingDays <= 30).length} Invoices within terms
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block font-bold">
            31 - 60 Days Aging
          </span>
          <span className="text-2xl font-black font-mono text-amber-400 mt-1 block">
            ${bucket31to60.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">
            {invoices.filter((i) => i.status !== 'PAID' && i.agingDays > 30 && i.agingDays <= 60).length} Follow-up required
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block font-bold">
            61 - 90 Days Aging
          </span>
          <span className="text-2xl font-black font-mono text-orange-400 mt-1 block">
            ${bucket61to90.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">
            {invoices.filter((i) => i.status !== 'PAID' && i.agingDays > 60 && i.agingDays <= 90).length} Credit review alert
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-[#101C2C] border border-slate-800">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block font-bold">
            90+ Days (Severe Overdue)
          </span>
          <span className="text-2xl font-black font-mono text-rose-400 mt-1 block">
            ${bucket90plus.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">
            {invoices.filter((i) => i.status !== 'PAID' && i.agingDays > 90).length} Escalated to collections
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-xl bg-[#101C2C] border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {['ALL', 'SUBMITTED', 'PARTIAL', 'FACTORING_PENDING', 'PAID', 'OVERDUE'].map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                filterStatus === status
                  ? 'bg-[#F28C28] text-black font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white bg-slate-900 border border-slate-800'
              }`}
            >
              {status.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search invoice #, broker, load..."
            className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#F28C28]"
          />
        </div>
      </div>

      {/* Invoices Master Table */}
      <div className="rounded-2xl bg-[#101C2C] border border-slate-800 overflow-hidden shadow-xl">
        {filteredInvoices.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-300">
              {invoices.length === 0 ? 'No freight invoices issued yet' : 'No invoices match your filter'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {invoices.length === 0
                ? 'Click "Create Freight Invoice" above to bill a delivered load with linehaul, FSC, detention, and lumper charges.'
                : 'Adjust your status filter or search query.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/80 text-slate-400 font-semibold border-b border-slate-800 uppercase tracking-wider font-mono">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Load Ref</th>
                  <th className="py-3 px-4">Broker / Customer</th>
                  <th className="py-3 px-4">Issue / Due Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Paid / Balance</th>
                  <th className="py-3 px-4">Aging</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {filteredInvoices.map((inv) => {
                  const paid = inv.paidAmount || 0;
                  const bal = remainingBalance(inv);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-white">{inv.invoiceNumber}</td>
                      <td className="py-3.5 px-4 text-slate-300">{inv.loadNumber}</td>
                      <td className="py-3.5 px-4 font-sans text-white font-medium">{inv.brokerName}</td>
                      <td className="py-3.5 px-4 text-slate-400">
                        <div>{inv.issueDate}</div>
                        <div className="text-[10px] text-slate-500">Due: {inv.dueDate}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-white text-sm">
                        ${inv.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        <div className="text-[10px] text-slate-500 font-normal">
                          ${inv.linehaulAmount} LH + ${inv.fuelSurcharge} FSC
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="text-emerald-400 font-bold">
                          Paid ${paid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <div className={`text-[10px] ${bal > 0 ? 'text-amber-400' : 'text-slate-500'}`}>
                          Bal: ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`font-bold ${
                            inv.status === 'PAID'
                              ? 'text-slate-500'
                              : inv.agingDays > 30
                              ? 'text-rose-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {inv.status === 'PAID' ? 'Settled' : `${inv.agingDays} Days`}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold font-sans uppercase tracking-wider inline-block ${
                            inv.status === 'PAID'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : inv.status === 'PARTIAL'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                              : inv.status === 'OVERDUE'
                              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              : inv.status === 'FACTORING_PENDING'
                              ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                              : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {inv.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {inv.status !== 'PAID' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => openRecordPaymentModal(inv)}
                              className="px-2.5 py-1 rounded bg-[#F28C28]/20 hover:bg-[#F28C28] text-[#FFAA4C] hover:text-black border border-[#F28C28]/40 font-sans font-semibold text-xs inline-flex items-center gap-1 transition-colors"
                            >
                              <DollarSign className="w-3 h-3" />
                              Record Payment
                            </button>
                            <button
                              onClick={() => updateInvoiceStatus(inv.id, 'PAID')}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-emerald-600 hover:text-white text-slate-300 font-sans font-semibold text-xs transition-colors"
                            >
                              Mark Paid
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-500 font-sans">Paid {inv.paymentDate || ''}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment Ledger History */}
      <div className="rounded-2xl bg-[#101C2C] border border-slate-800 p-5 shadow-xl space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-[#F28C28]" />
            Invoice Payment Collections Ledger ({invoicePayments.length})
          </h3>
          <span className="text-[11px] font-mono text-slate-400">Transactional ACH / Check / Factoring Receipts</span>
        </div>

        {invoicePayments.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No individual invoice payment transactions logged yet. Use &quot;Record Payment&quot; on any open invoice to log partial or full settlements.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-900/70 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Invoice</th>
                  <th className="py-2 px-3">Method</th>
                  <th className="py-2 px-3">Reference #</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                  <th className="py-2 px-3">Recorded By</th>
                  <th className="py-2 px-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {invoicePayments.map((pmt) => {
                  const inv = invoices.find((i) => i.id === pmt.invoiceId);
                  return (
                    <tr key={pmt.id} className="hover:bg-slate-900/40">
                      <td className="py-2.5 px-3 text-slate-300">{pmt.paymentDate}</td>
                      <td className="py-2.5 px-3 font-bold text-white">{inv?.invoiceNumber || pmt.invoiceId}</td>
                      <td className="py-2.5 px-3 text-cyan-400">{pmt.paymentMethod}</td>
                      <td className="py-2.5 px-3 text-amber-400">{pmt.referenceNumber}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-400">${pmt.amount.toFixed(2)}</td>
                      <td className="py-2.5 px-3 font-sans text-slate-300">{pmt.recordedBy || 'Accounting'}</td>
                      <td className="py-2.5 px-3 font-sans text-slate-400">{pmt.notes || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Create Freight Invoice */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#101C2C] border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-700">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#F28C28]" />
                Generate Freight Billing Invoice
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Tie to Load (Optional)
                </label>
                <select
                  value={selectedLoadId}
                  onChange={(e) => handleSelectLoad(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                >
                  <option value="">-- Custom / Manual Invoice --</option>
                  {loads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.loadNumber} - {l.brokerOrShipper} (${l.rate.toLocaleString()} / {l.miles} mi)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Broker / Bill-To Party *
                </label>
                <input
                  type="text"
                  value={invoiceBrokerName}
                  onChange={(e) => setInvoiceBrokerName(e.target.value)}
                  placeholder="e.g. C.H. Robinson Worldwide"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Linehaul Rate ($) *
                  </label>
                  <input
                    type="number"
                    value={linehaul}
                    onChange={(e) => setLinehaul(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Fuel Surcharge (FSC $)
                  </label>
                  <input
                    type="number"
                    value={fuelSurcharge}
                    onChange={(e) => setFuelSurcharge(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Detention Accessorial ($)
                  </label>
                  <input
                    type="number"
                    value={detention}
                    onChange={(e) => setDetention(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Lumper Reimbursable ($)
                  </label>
                  <input
                    type="number"
                    value={lumper}
                    onChange={(e) => setLumper(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex justify-between items-center font-mono">
                <span className="text-slate-400">Total Invoice Amount:</span>
                <span className="text-emerald-400 font-black text-base">
                  ${(Number(linehaul) + Number(fuelSurcharge) + Number(detention) + Number(lumper)).toFixed(2)}
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Invoice Notes / Payment Instructions
                </label>
                <textarea
                  value={invoiceNotes}
                  onChange={(e) => setInvoiceNotes(e.target.value)}
                  placeholder="Remit ACH to Operating Account #..."
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28] h-16 resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold rounded-lg shadow-md"
                >
                  Issue Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Invoice Payment (Partial or Full) */}
      {payTargetInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#101C2C] border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-700">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-emerald-400" />
                Record Payment: {payTargetInvoice.invoiceNumber}
              </h3>
              <button
                onClick={() => setPayTargetInvoice(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPaymentSubmit} className="mt-4 space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex justify-between font-mono">
                <div>
                  <span className="text-slate-400 block text-[10px]">Total Billed</span>
                  <span className="text-white font-bold">${payTargetInvoice.amount.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Already Paid</span>
                  <span className="text-emerald-400 font-bold">${(payTargetInvoice.paidAmount || 0).toFixed(2)}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block text-[10px]">Remaining Due</span>
                  <span className="text-amber-400 font-bold">${remainingBalance(payTargetInvoice).toFixed(2)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Payment Amount ($) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={remainingBalance(payTargetInvoice)}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Payment Method *</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                  >
                    <option value="ACH">ACH Transfer</option>
                    <option value="CHECK">Commercial Check</option>
                    <option value="WIRE">Bank Wire</option>
                    <option value="QUICKPAY">Broker QuickPay</option>
                    <option value="FACTORING">Factoring Advance</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Reference / Check # *</label>
                  <input
                    type="text"
                    required
                    value={payRefNumber}
                    onChange={(e) => setPayRefNumber(e.target.value)}
                    placeholder="ACH-123456 or CHK-4012"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Remittance Notes</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional remittance note or deduction memo..."
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setPayTargetInvoice(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg shadow-md disabled:opacity-50"
                >
                  {submittingPayment ? 'Posting...' : 'Post Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
