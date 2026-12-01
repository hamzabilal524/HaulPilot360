import React, { useState } from 'react';
import {
  Building2,
  Phone,
  PlusCircle,
  Search,
  DollarSign,
  Clock,
  CheckCircle2,
  X,
  Pencil,
} from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';
import { BrokerCRMRecord } from '../../types/trucking';

export const BrokerCRMPortal: React.FC = () => {
  const { brokers, addBroker, updateBroker, activeCarrier, showToast } = useTrucking();
  const [searchTerm, setSearchTerm] = useState('');
  const [ratingFilter, setRatingFilter] = useState<string>('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBrokerId, setEditingBrokerId] = useState<string | null>(null);

  // Broker form state
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [mcNumber, setMcNumber] = useState('');
  const [creditRating, setCreditRating] = useState<BrokerCRMRecord['creditRating']>('A');
  const [daysToPay, setDaysToPay] = useState<number>(21);
  const [creditLimit, setCreditLimit] = useState<number>(50000);
  const [brokerStatus, setBrokerStatus] = useState<BrokerCRMRecord['status']>('APPROVED');
  const [isQuickPayAvailable, setIsQuickPayAvailable] = useState(true);
  const [notes, setNotes] = useState('');

  const resetForm = () => {
    setEditingBrokerId(null);
    setCompanyName('');
    setContactPerson('');
    setPhone('');
    setEmail('');
    setMcNumber('');
    setCreditRating('A');
    setDaysToPay(21);
    setCreditLimit(50000);
    setBrokerStatus('APPROVED');
    setIsQuickPayAvailable(true);
    setNotes('');
  };

  const openEditBroker = (broker: BrokerCRMRecord) => {
    setEditingBrokerId(broker.id);
    setCompanyName(broker.companyName);
    setContactPerson(broker.contactPerson);
    setPhone(broker.phone);
    setEmail(broker.email);
    setMcNumber(broker.mcNumber);
    setCreditRating(broker.creditRating);
    setDaysToPay(broker.daysToPay);
    setCreditLimit(broker.creditLimit);
    setBrokerStatus(broker.status);
    setIsQuickPayAvailable(broker.isQuickPayAvailable);
    setNotes(broker.internalNotes);
    setShowAddModal(true);
  };

  const filteredBrokers = brokers.filter((b) => {
    const matchesRating = ratingFilter === 'ALL' || b.creditRating === ratingFilter;
    const matchesSearch =
      b.companyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.mcNumber.includes(searchTerm) ||
      b.contactPerson.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesRating && matchesSearch;
  });

  const totalHauledRevenue = brokers.reduce((sum, b) => sum + b.totalRevenue, 0);
  const totalLoadsHauled = brokers.reduce((sum, b) => sum + b.totalLoadsHauled, 0);
  const averageDTP =
    brokers.length > 0
      ? (brokers.reduce((sum, b) => sum + b.daysToPay, 0) / brokers.length).toFixed(1)
      : '0.0';

  const handleCreateBroker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName || !mcNumber || !phone) {
      showToast('WARNING', 'Required Fields Missing', 'Please fill in Company Name, MC#, and Phone.');
      return;
    }

    let ok = false;
    if (editingBrokerId) {
      const existing = brokers.find((b) => b.id === editingBrokerId);
      if (existing) {
        ok = await updateBroker({
          ...existing,
          companyName,
          contactPerson: contactPerson || 'Dispatch Operations',
          phone,
          email: email || 'dispatch@broker.com',
          mcNumber,
          creditRating,
          daysToPay: Number(daysToPay),
          creditLimit: Number(creditLimit),
          internalNotes: notes || '',
          isQuickPayAvailable,
          status: brokerStatus,
        });
      }
    } else {
      ok = await addBroker({
        carrierId: activeCarrier?.id || '',
        companyName,
        contactPerson: contactPerson || 'Dispatch Operations',
        phone,
        email: email || 'dispatch@broker.com',
        mcNumber,
        creditRating,
        daysToPay: Number(daysToPay),
        creditLimit: Number(creditLimit),
        totalLoadsHauled: 0,
        totalRevenue: 0,
        internalNotes: notes || 'New broker onboarded with approved credit rating.',
        isQuickPayAvailable,
        status: brokerStatus,
      });
    }

    if (!ok) return;
    setShowAddModal(false);
    resetForm();
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F28C28]/20 text-[#FFAA4C] border border-[#F28C28]/30 uppercase tracking-widest">
              Broker Creditworthiness & Relationship Directory
            </span>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            Broker CRM & Credit Ratings
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Evaluate broker credit safety, average Days to Pay (DTP), verified MC numbers, and historical freight revenue.
          </p>
        </div>

        <button
          onClick={() => {
            resetForm();
            setShowAddModal(true);
          }}
          className="px-4 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-orange-500/20 transition-all shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          Add Broker to Directory
        </button>
      </div>

      {/* Aggregate KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-400 uppercase tracking-wider font-semibold">
            <span>Approved Freight Brokers</span>
            <Building2 className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-3xl font-black font-mono text-white mt-2">
            {brokers.length}
          </p>
          <p className="text-[11px] text-slate-500 font-mono mt-1">
            Verified MC authorities with credit limits
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-400 uppercase tracking-wider font-semibold">
            <span>Lifetime Hauled Revenue</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-black font-mono text-emerald-400 mt-2">
            ${totalHauledRevenue.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 font-mono mt-1">
            Across {totalLoadsHauled} completed carrier loads
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-400 uppercase tracking-wider font-semibold">
            <span>Average Days to Pay (DTP)</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-3xl font-black font-mono text-amber-400 mt-2">
            {averageDTP} Days
          </p>
          <p className="text-[11px] text-slate-500 font-mono mt-1">
            {brokers.length > 0 ? 'Computed from workspace broker terms' : 'No brokers enrolled yet'}
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-xl bg-[#101C2C] border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          <span className="text-xs text-slate-400 font-semibold whitespace-nowrap">Credit Rating:</span>
          {['ALL', 'A', 'B', 'C', 'D'].map((rating) => (
            <button
              key={rating}
              onClick={() => setRatingFilter(rating)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold font-mono transition-all ${
                ratingFilter === rating
                  ? 'bg-[#F28C28] text-black font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white bg-slate-900 border border-slate-800'
              }`}
            >
              {rating === 'ALL' ? 'All Ratings' : `Rating ${rating}`}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search broker name, MC#, contact..."
            className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#F28C28]"
          />
        </div>
      </div>

      {/* Broker Cards Grid or Empty State */}
      {filteredBrokers.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#101C2C] border border-dashed border-slate-800 text-center">
          <Building2 className="w-8 h-8 text-slate-600 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-300">
            {brokers.length === 0 ? 'No freight brokers in your CRM directory' : 'No brokers match your filter'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {brokers.length === 0
              ? 'Click "Add Broker to Directory" to onboard verified brokers with MC numbers, credit ratings, and payment terms.'
              : 'Clear your search or credit rating filter to view all enrolled brokers.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBrokers.map((broker) => (
            <div
              key={broker.id}
              className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800 hover:border-slate-700 transition-all shadow-md flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
                  <div>
                    <h3 className="font-bold text-white text-base leading-tight">
                      {broker.companyName}
                    </h3>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">
                      MC #{broker.mcNumber}
                    </p>
                  </div>

                  <div className="flex flex-col items-end">
                    <span
                      className={`px-2.5 py-0.5 rounded text-xs font-mono font-black ${
                        broker.creditRating === 'A'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : broker.creditRating === 'B'
                          ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                          : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      Rating {broker.creditRating}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono mt-1">
                      {broker.status}
                    </span>
                  </div>
                </div>

                {/* Financial Metrics */}
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs font-mono text-center">
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800/80">
                    <span className="text-slate-500 text-[10px] uppercase block">Days to Pay</span>
                    <span className="text-amber-400 font-bold">{broker.daysToPay} d</span>
                  </div>

                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800/80">
                    <span className="text-slate-500 text-[10px] uppercase block">Credit Limit</span>
                    <span className="text-white font-bold">${(broker.creditLimit / 1000).toFixed(0)}k</span>
                  </div>

                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800/80">
                    <span className="text-slate-500 text-[10px] uppercase block">Hauled Rev</span>
                    <span className="text-emerald-400 font-bold">${(broker.totalRevenue / 1000).toFixed(0)}k</span>
                  </div>
                </div>

                {/* Internal Notes */}
                <p className="text-xs text-slate-300 mt-3 italic line-clamp-2">
                  "{broker.internalNotes}"
                </p>
              </div>

              {/* Contact Footer */}
              <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="flex items-center gap-1.5 font-medium text-slate-300">
                  <Phone className="w-3.5 h-3.5 text-[#F28C28]" />
                  {broker.phone}
                </span>

                <div className="flex items-center gap-2">
                  {broker.isQuickPayAvailable && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> QuickPay
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditBroker(broker)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3 text-[#FFAA4C]" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Add / Edit Broker */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#101C2C] border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-700">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#F28C28]" />
                {editingBrokerId ? 'Edit Freight Broker Terms' : 'Enroll Freight Broker in CRM'}
              </h3>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  resetForm();
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBroker} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Broker / Logistics Company *
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. C.H. Robinson Worldwide"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Broker MC Number *
                  </label>
                  <input
                    type="text"
                    value={mcNumber}
                    onChange={(e) => setMcNumber(e.target.value)}
                    placeholder="e.g. 125907"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="e.g. Account Rep Name"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Direct Phone *
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(800) 555-0199"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Credit Rating
                  </label>
                  <select
                    value={creditRating}
                    onChange={(e) => setCreditRating(e.target.value as BrokerCRMRecord['creditRating'])}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                  >
                    <option value="A">A (Premium, High Safety)</option>
                    <option value="B">B (Standard)</option>
                    <option value="C">C (Caution / Factoring Only)</option>
                    <option value="D">D (Credit Hold)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Avg Days to Pay (DTP)
                  </label>
                  <input
                    type="number"
                    value={daysToPay}
                    onChange={(e) => setDaysToPay(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Credit Limit ($)
                  </label>
                  <input
                    type="number"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono focus:outline-none focus:border-[#F28C28]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Internal Payment Notes & Dispatch Experience
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Strict on tracking check calls. Detention requires 2-hour free time notice..."
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28] h-16 resize-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="qp"
                  checked={isQuickPayAvailable}
                  onChange={(e) => setIsQuickPayAvailable(e.target.checked)}
                  className="accent-[#F28C28]"
                />
                <label htmlFor="qp" className="text-slate-300 cursor-pointer">
                  QuickPay option verified with 1-2% fee
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    resetForm();
                  }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold rounded-lg shadow-md"
                >
                  {editingBrokerId ? 'Update Broker Record' : 'Save Broker Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
