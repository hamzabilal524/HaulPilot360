import React, { useState, useMemo } from 'react';
import { useTrucking } from '../../context/TruckingContext';
import { TruckMap } from '../map/TruckMap';
import { TruckDocument } from '../../types/trucking';
import { Fuel, Download, Upload, Trash2, FileText, UserPlus } from 'lucide-react';

export const OwnerOperatorPortal: React.FC = () => {
  const {
    activeCarrier,
    currentDriver,
    addDriver,
    loads,
    trucks,
    fuelRecords,
    documents,
    addFuelRecord,
    addDocument,
    deleteDocument,
    metrics,
    setRole,
    showToast,
  } = useTrucking();

  const [activeTab, setActiveTab] = useState<'overview' | 'ifta' | 'documents'>('overview');

  const myTruck = trucks[0] || null;
  const activeLoad = loads.find((l) => l.status !== 'COMPLETED' && l.status !== 'CANCELLED');

  // Quick fuel modal
  const [showFuelModal, setShowFuelModal] = useState(false);
  const [fuelGallons, setFuelGallons] = useState(0);
  const [fuelPPG, setFuelPPG] = useState(3.75);
  const [fuelStation, setFuelStation] = useState('');
  const [fuelState, setFuelState] = useState('TX');

  // Document upload modal fields
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<TruckDocument['category']>('CAB_CARD');
  const [docExpiry, setDocExpiry] = useState(new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0]);

  // Real IFTA Summary derived from actual fuelRecords
  const iftaByState = useMemo(() => {
    const map: Record<string, { gallons: number; totalCost: number; receipts: number }> = {};
    for (const f of fuelRecords) {
      const st = (f.state || 'US').toUpperCase();
      if (!map[st]) map[st] = { gallons: 0, totalCost: 0, receipts: 0 };
      map[st].gallons += Number(f.gallons || 0);
      map[st].totalCost += Number(f.totalCost || 0);
      map[st].receipts += 1;
    }
    return Object.entries(map);
  }, [fuelRecords]);

  const totalGallons = metrics.totalFuelGallons || 0;
  const totalMiles = metrics.totalMiles || 0;
  const avgMpg = totalGallons > 0 && totalMiles > 0 ? (totalMiles / totalGallons).toFixed(2) : '0.00';

  const handleFuelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentDriver || !myTruck) {
      showToast('ERROR', 'Setup Required', 'Enroll a driver and power unit first.');
      return;
    }
    const ok = await addFuelRecord({
      driverId: currentDriver.id,
      truckId: myTruck.id,
      date: new Date().toISOString(),
      stationName: fuelStation.trim(),
      city: myTruck.currentLocation?.city || '',
      state: fuelState.trim().toUpperCase(),
      gallons: Number(fuelGallons),
      pricePerGallon: Number(fuelPPG),
      totalCost: Number(fuelGallons) * Number(fuelPPG),
      odometer: myTruck.odometer || 0,
      fuelType: 'DIESEL',
      paymentMethod: 'Fleet Card',
      receiptNumber: 'RC-' + Date.now().toString().slice(-6),
    });
    if (!ok) return;
    setShowFuelModal(false);
    setFuelStation('');
    setFuelGallons(0);
  };

  const handleExportIftaCsv = () => {
    const header = 'State,Fuel Receipts,Tax-Paid Gallons,Total Fuel Spend\n';
    const rows = iftaByState
      .map(([st, d]) => `${st},${d.receipts},${d.gallons.toFixed(2)},${d.totalCost.toFixed(2)}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `IFTA_Fuel_Ledger_${(activeCarrier.name || 'Carrier').replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('SUCCESS', 'IFTA CSV Exported', 'Quarterly state fuel purchase ledger downloaded.');
  };

  const handleFileUpload = (inputEl: HTMLInputElement) => {
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('ERROR', 'File Too Large', 'Maximum upload size is 10 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      const ok = await addDocument({
        title: docTitle.trim() || file.name,
        category: docCategory,
        issuedDate: new Date().toISOString().split('T')[0],
        expirationDate: docExpiry,
        entityId: myTruck?.id || currentDriver?.id || activeCarrier.id,
        entityType: myTruck ? 'TRUCK' : currentDriver ? 'DRIVER' : 'COMPANY',
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileBase64: base64,
      });
      if (ok) setDocTitle('');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase font-mono tracking-wider text-amber-400">
              Independent Authority &amp; Owner-Operator
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-white mt-1">
            {currentDriver?.name || activeCarrier.ownerName || 'Owner-Operator'} &middot; {activeCarrier.name}
          </h2>
          <div className="text-xs text-slate-400 mt-1 font-mono flex flex-wrap items-center gap-3">
            <span>
              DOT #: <b>{activeCarrier.dotNumber || '—'}</b>
            </span>
            <span>
              MC #: <b>{activeCarrier.mcNumber || '—'}</b>
            </span>
            <span>
              Power Unit:{' '}
              <b className="text-amber-400">
                {myTruck ? `${myTruck.unitNumber} (${myTruck.make} ${myTruck.model})` : 'No Power Unit Enrolled'}
              </b>
            </span>
            <span>
              Odometer: <b className="text-white">{myTruck ? `${myTruck.odometer.toLocaleString()} mi` : '0 mi'}</b>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!currentDriver && (
            <button
              onClick={() =>
                addDriver({
                  name: activeCarrier.ownerName || 'Owner Operator',
                  email: activeCarrier.email || '',
                  phone: activeCarrier.phone || '',
                  cdlNumber: 'PENDING',
                  cdlState: activeCarrier.state || 'TX',
                  cdlClass: 'A',
                  endorsements: [],
                  restrictions: [],
                  medCardExpiry: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
                  cdlExpiry: new Date(Date.now() + 730 * 86400000).toISOString().split('T')[0],
                  experienceYears: 1,
                  currentDutyStatus: 'OFF_DUTY',
                  statusSince: new Date().toISOString(),
                  homeTerminal: activeCarrier.city || 'Main',
                  preferredRegion: 'National',
                  role: 'OWNER_OPERATOR',
                  emergencyContact: { name: '', relationship: '', phone: '' },
                  payType: 'PERCENTAGE',
                  payRate: 85,
                })
              }
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold text-xs hover:bg-slate-700"
            >
              <UserPlus className="w-4 h-4 text-cyan-400" />
              <span>Create Owner-Op Profile</span>
            </button>
          )}
          <button
            onClick={() => setShowFuelModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors shadow-md shadow-amber-500/20"
          >
            <Fuel className="w-4 h-4" />
            <span>Log Diesel Fuel Receipt</span>
          </button>
        </div>
      </div>

      {/* Live Financials & Fuel Metrics HUD */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-xs text-slate-400 font-mono">GROSS FREIGHT REVENUE</div>
          <div className="text-2xl font-extrabold text-emerald-400 font-mono mt-1">
            ${metrics.grossRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Average: ${metrics.averageRpm.toFixed(2)} / mile</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-xs text-slate-400 font-mono">DIESEL FUEL EXPENSE</div>
          <div className="text-2xl font-extrabold text-amber-400 font-mono mt-1">
            ${metrics.fuelExpense.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{totalGallons.toFixed(1)} gallons logged</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-xs text-slate-400 font-mono">CALCULATED FUEL ECONOMY</div>
          <div className="text-2xl font-extrabold text-white font-mono mt-1">{avgMpg} MPG</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Based on {totalMiles.toLocaleString()} trip miles</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-xs text-slate-400 font-mono">NET OPERATING PROFIT</div>
          <div className="text-2xl font-extrabold text-cyan-400 font-mono mt-1">
            ${metrics.netProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{metrics.profitMarginPercent.toFixed(1)}% margin</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${
            activeTab === 'overview' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Active Freight &amp; Route
        </button>
        <button
          onClick={() => setActiveTab('ifta')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${
            activeTab === 'ifta' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          IFTA Quarterly Tax Center ({iftaByState.length})
        </button>
        <button
          onClick={() => setActiveTab('documents')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${
            activeTab === 'documents' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Document Vault ({documents.length})
        </button>
      </div>

      {/* Tab 1: Overview & Map */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            {activeLoad ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-amber-400">ACTIVE FREIGHT ORDER</span>
                    <h3 className="text-base font-bold text-white mt-0.5">
                      {activeLoad.loadNumber} &middot; {activeLoad.commodity}
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-blue-500/20 text-blue-300 text-xs font-bold font-mono">
                    {activeLoad.status}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <span className="text-[10px] text-emerald-400 block">ORIGIN</span>
                    <b className="text-white">
                      {activeLoad.stops[0]?.city}, {activeLoad.stops[0]?.state}
                    </b>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <span className="text-[10px] text-blue-400 block">DESTINATION</span>
                    <b className="text-white">
                      {activeLoad.stops[1]?.city}, {activeLoad.stops[1]?.state}
                    </b>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <span className="text-[10px] text-amber-400 block">RATE / MILES</span>
                    <b className="text-white">
                      ${activeLoad.rate.toLocaleString()} ({activeLoad.miles} mi)
                    </b>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-white">No Active Load Dispatched</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Create and dispatch a load in Central Dispatch to see route metrics here.</p>
                </div>
                <button
                  onClick={() => setRole('DISPATCHER')}
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
                >
                  Open Dispatch Board &rarr;
                </button>
              </div>
            )}
          </div>

          <TruckMap />
        </div>
      )}

      {/* Tab 2: IFTA Center */}
      {activeTab === 'ifta' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-white">IFTA Fuel Tax Purchase Ledger</h3>
              <p className="text-xs text-slate-400">Aggregated live from recorded state-tagged diesel fuel purchases.</p>
            </div>
            <button
              onClick={handleExportIftaCsv}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export IFTA Filing CSV</span>
            </button>
          </div>

          {iftaByState.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
              No state fuel purchases logged yet. Click &quot;Log Diesel Fuel Receipt&quot; to begin building your IFTA ledger.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase font-mono text-[10px] border-b border-slate-800">
                  <tr>
                    <th className="p-3">State / Jurisdiction</th>
                    <th className="p-3 text-right">Receipts Logged</th>
                    <th className="p-3 text-right">Tax-Paid Gallons</th>
                    <th className="p-3 text-right">Total Fuel Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono text-slate-200">
                  {iftaByState.map(([st, data]) => (
                    <tr key={st} className="hover:bg-slate-950/50">
                      <td className="p-3 font-bold text-white font-sans">{st}</td>
                      <td className="p-3 text-right tabular-nums">{data.receipts}</td>
                      <td className="p-3 text-right tabular-nums text-amber-400">{data.gallons.toFixed(2)} gal</td>
                      <td className="p-3 text-right tabular-nums text-emerald-400 font-bold">${data.totalCost.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Document Vault with Real Upload */}
      {activeTab === 'documents' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white">Authority &amp; Qualification Document Vault</h3>
            <p className="text-xs text-slate-400">Upload real PDF or image files persisted securely on the backend server.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs">
            <input
              type="text"
              placeholder="Document Title (e.g. Cab Card)"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
            />
            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value as TruckDocument['category'])}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
            >
              <option value="CAB_CARD">IRP Cab Card</option>
              <option value="IFTA_LICENSE">IFTA License</option>
              <option value="INSURANCE">Certificate of Insurance</option>
              <option value="CDL">CDL License</option>
              <option value="MEDICAL_CARD">DOT Medical Card</option>
              <option value="ANNUAL_INSPECTION">Annual DOT Inspection</option>
              <option value="BOL">Bill of Lading (BOL)</option>
              <option value="POD">Proof of Delivery (POD)</option>
              <option value="RATE_CONFIRMATION">Rate Confirmation</option>
            </select>
            <input
              type="date"
              value={docExpiry}
              onChange={(e) => setDocExpiry(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono"
            />
            <label className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 cursor-pointer flex items-center justify-center gap-2">
              <Upload className="w-4 h-4" />
              <span>Upload File</span>
              <input type="file" className="hidden" onChange={(e) => handleFileUpload(e.currentTarget)} />
            </label>
          </div>

          {documents.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
              No documents uploaded to this carrier workspace yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {documents.map((doc) => (
                <div key={doc.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-amber-400" />
                      <span>{doc.title}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      Category: {doc.category} &middot; Exp: <b className="text-amber-400">{doc.expirationDate}</b>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {doc.fileUrl && (
                      <a
                        href={doc.fileUrl}
                        download={doc.fileName || doc.title}
                        className="px-2.5 py-1 rounded bg-slate-800 text-slate-200 hover:text-white flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> File
                      </a>
                    )}
                    <button onClick={() => deleteDocument(doc.id)} className="p-1 text-slate-500 hover:text-rose-400">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Fuel Modal */}
      {showFuelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowFuelModal(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">Log Diesel Fuel Purchase</h3>
            <form onSubmit={handleFuelSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Fuel Stop Name *</label>
                <input type="text" required value={fuelStation} onChange={(e) => setFuelStation(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">State (IFTA)</label>
                  <input type="text" required maxLength={2} value={fuelState} onChange={(e) => setFuelState(e.target.value.toUpperCase())} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono uppercase" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Gallons</label>
                  <input type="number" step="0.1" required value={fuelGallons} onChange={(e) => setFuelGallons(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Price / Gal ($)</label>
                  <input type="number" step="0.001" required value={fuelPPG} onChange={(e) => setFuelPPG(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono" />
                </div>
              </div>
              <div className="pt-2 text-slate-300 font-mono text-right">
                Total Charge: <b className="text-amber-400">${(Number(fuelGallons) * Number(fuelPPG)).toFixed(2)}</b>
              </div>
              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setShowFuelModal(false)} className="px-4 py-2 rounded bg-slate-800 text-slate-300">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">Save Receipt</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
