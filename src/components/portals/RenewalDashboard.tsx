import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  Search,
  Shield,
  Truck,
  User,
  X,
} from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';
import { RenewalItem } from '../../types/trucking';

export const RenewalDashboard: React.FC = () => {
  const { renewals, addRenewal, updateRenewalStatus, showToast } = useTrucking();
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  // New renewal form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RenewalItem['category']>('DOT_INSPECTION');
  const [entityName, setEntityName] = useState('');
  const [entityType, setEntityType] = useState<RenewalItem['entityType']>('TRUCK');
  const [expirationDate, setExpirationDate] = useState('');
  const [responsiblePerson, setResponsiblePerson] = useState('');

  const filteredRenewals = renewals.filter((item) => {
    const matchesCat = filterCategory === 'ALL' || item.category === filterCategory;
    const matchesSearch =
      item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.entityName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.responsiblePerson.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const urgentCount = renewals.filter((r) => r.daysRemaining <= 30).length;

  const handleCreateRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !expirationDate || !entityName) {
      showToast('WARNING', 'Required Fields Missing', 'Please fill in all required renewal details.');
      return;
    }

    const exp = new Date(expirationDate);
    const now = new Date();
    const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 3600 * 24));
    const status: RenewalItem['status'] =
      diffDays < 0 ? 'OVERDUE' : diffDays <= 30 ? 'WARNING_30' : 'CURRENT';

    const ok = await addRenewal({
      title,
      category,
      entityName,
      entityType,
      expirationDate,
      daysRemaining: diffDays,
      status,
      responsiblePerson: responsiblePerson || 'Fleet Operations',
    });
    if (!ok) return;

    setTitle('');
    setEntityName('');
    setExpirationDate('');
    setResponsiblePerson('');
    setShowAddModal(false);
  };

  const handleMarkRenewed = async (id: string) => {
    await updateRenewalStatus(id, 'CURRENT');
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-2xl bg-[#101C2C] border border-slate-800 shadow-xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F28C28]/20 text-[#FFAA4C] border border-[#F28C28]/30 uppercase tracking-widest">
              DOT Compliance & Credentials
            </span>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            Expiration & Renewal Dashboard
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Proactive expiration tracking for insurance, CDLs, medical cards (MCSA-5876), annual DOT inspections, and IFTA decals.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-orange-500/20 transition-all shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          Track New Expiration
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Monitored Items
            </span>
            <Shield className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-3xl font-black font-mono text-white mt-2">{renewals.length}</p>
          <p className="text-[11px] text-slate-500 font-mono mt-1">Equipment, driver credentials & permits</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Expiring Within 30 Days
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-3xl font-black font-mono text-amber-400 mt-2">{urgentCount}</p>
          <p className="text-[11px] text-slate-500 font-mono mt-1">Action required before penalty or OOS</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#101C2C] border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Current & Compliant
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-black font-mono text-emerald-400 mt-2">
            {renewals.filter((r) => r.status === 'CURRENT').length}
          </p>
          <p className="text-[11px] text-slate-500 font-mono mt-1">Audit readiness tracking</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-xl bg-[#101C2C] border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          {[
            { id: 'ALL', label: 'All Items' },
            { id: 'DOT_INSPECTION', label: 'DOT Inspections' },
            { id: 'MEDICAL', label: 'Med Cards' },
            { id: 'CDL', label: 'CDLs' },
            { id: 'IFTA_DECAL', label: 'IFTA Decals' },
            { id: 'REGISTRATION', label: 'Cab Cards' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setFilterCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                filterCategory === cat.id
                  ? 'bg-[#F28C28] text-black font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white bg-slate-900 border border-slate-800'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search credential, unit, driver..."
            className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#F28C28]"
          />
        </div>
      </div>

      {/* Renewals Table */}
      <div className="rounded-2xl bg-[#101C2C] border border-slate-800 overflow-hidden shadow-xl">
        {filteredRenewals.length === 0 ? (
          <div className="p-12 text-center">
            <Shield className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-300">
              {renewals.length === 0 ? 'No expiration items tracked yet' : 'No renewal items match your filter'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {renewals.length === 0
                ? 'Click "Track New Expiration" to monitor Annual DOT inspections, CDLs, Medical Cards, IFTA decals, and cab cards.'
                : 'Clear your category or search filter to view all items.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/80 text-slate-400 font-semibold border-b border-slate-800 uppercase tracking-wider font-mono">
                <tr>
                  <th className="py-3 px-4">Credential / Requirement</th>
                  <th className="py-3 px-4">Entity</th>
                  <th className="py-3 px-4">Expiration Date</th>
                  <th className="py-3 px-4">Countdown</th>
                  <th className="py-3 px-4">Responsible</th>
                  <th className="py-3 px-4">Compliance Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {filteredRenewals.map((item) => {
                  const isUrgent = item.daysRemaining <= 30 && item.daysRemaining >= 0;
                  const isOverdue = item.daysRemaining < 0;

                  return (
                    <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4 font-sans font-semibold text-white">{item.title}</td>

                      <td className="py-3.5 px-4 text-slate-300">
                        <span className="flex items-center gap-1.5 font-sans">
                          {item.entityType === 'TRUCK' && <Truck className="w-3.5 h-3.5 text-cyan-400" />}
                          {item.entityType === 'DRIVER' && <User className="w-3.5 h-3.5 text-amber-400" />}
                          {item.entityType === 'COMPANY' && <Shield className="w-3.5 h-3.5 text-indigo-400" />}
                          {item.entityName}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-slate-300">{item.expirationDate}</td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`font-bold ${
                            isOverdue ? 'text-rose-400' : isUrgent ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        >
                          {isOverdue
                            ? `${Math.abs(item.daysRemaining)} Days Overdue`
                            : `${item.daysRemaining} Days Left`}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-slate-400 font-sans">{item.responsiblePerson}</td>

                      <td className="py-3.5 px-4 font-sans">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider inline-block ${
                            isOverdue
                              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              : isUrgent
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          }`}
                        >
                          {item.status.replace(/_/g, ' ')}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleMarkRenewed(item.id)}
                          className="px-3 py-1 bg-slate-800 hover:bg-[#F28C28] hover:text-black text-slate-300 font-sans font-semibold rounded-lg text-xs transition-colors"
                        >
                          Mark Renewed
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Track New Expiration */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#101C2C] border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-700">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-[#F28C28]" />
                Track New Credential or Renewal
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRenewal} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Credential / Inspection Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Annual DOT Periodic Inspection, CDL Renewal"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RenewalItem['category'])}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                  >
                    <option value="DOT_INSPECTION">Annual DOT Inspection</option>
                    <option value="MEDICAL">Medical Examiner Card</option>
                    <option value="CDL">Commercial Driver License</option>
                    <option value="INSURANCE">Insurance Policy</option>
                    <option value="IFTA_DECAL">IFTA Decal / License</option>
                    <option value="REGISTRATION">Cab Card / Registration</option>
                    <option value="PERMIT">State Heavy Haul Permit</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Entity Type</label>
                  <select
                    value={entityType}
                    onChange={(e) => setEntityType(e.target.value as RenewalItem['entityType'])}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                  >
                    <option value="TRUCK">Power Unit (Truck)</option>
                    <option value="TRAILER">Trailer</option>
                    <option value="DRIVER">Driver</option>
                    <option value="COMPANY">Company Carrier Fleet</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Entity Name / Number *
                  </label>
                  <input
                    type="text"
                    value={entityName}
                    onChange={(e) => setEntityName(e.target.value)}
                    placeholder="Unit HP-TRK-0001 or Driver Name"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Expiration Date *
                  </label>
                  <input
                    type="date"
                    value={expirationDate}
                    onChange={(e) => setExpirationDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Responsible Person / Inspector
                </label>
                <input
                  type="text"
                  value={responsiblePerson}
                  onChange={(e) => setResponsiblePerson(e.target.value)}
                  placeholder="e.g. Safety Manager / Driver Name"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-[#F28C28]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold rounded-lg shadow-md"
                >
                  Save Expiration Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
