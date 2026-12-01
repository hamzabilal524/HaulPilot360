import React, { useState } from 'react';
import { useTrucking } from '../../context/TruckingContext';
import {
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';

export const SafetyInspectionPortal: React.FC = () => {
  const {
    inspections,
    resolveDefect,
    trucks,
    drivers,
  } = useTrucking();

  const [filterType, setFilterType] = useState<string>('ALL');
  const [resolveTarget, setResolveTarget] = useState<{ insId: string; defectId: string } | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const filteredInspections = inspections.filter((ins) => {
    if (filterType === 'DEFECTS') return !ins.conditionSatisfactory;
    if (filterType === 'SATISFACTORY') return ins.conditionSatisfactory;
    return true;
  });

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTarget || !resolutionNote.trim()) return;
    const ok = await resolveDefect(resolveTarget.insId, resolveTarget.defectId, resolutionNote.trim());
    if (!ok) return;
    setResolveTarget(null);
    setResolutionNote('');
  };

  // Drivers approaching medical card expiration (< 90 days)
  const expiringDrivers = drivers.filter((d) => {
    const expTime = new Date(d.medCardExpiry).getTime();
    if (!Number.isFinite(expTime)) return false;
    const diffDays = (expTime - Date.now()) / (1000 * 3600 * 24);
    return diffDays < 90;
  });

  const unresolvedDefectCount = inspections.reduce(
    (sum, ins) => sum + ins.defects.filter((d) => !d.resolved).length,
    0
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Safety Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] uppercase font-mono tracking-wider text-amber-400">DOT & FMCSA Compliance</span>
          <h2 className="text-xl font-extrabold text-white mt-0.5">Safety & Inspection Command (DVIR)</h2>
          <p className="text-xs text-slate-400 mt-1">
            49 CFR Part 396 pre-trip/post-trip verification, mechanic sign-offs, and driver medical qualification tracking.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {inspections.length === 0 ? (
            <span className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-mono text-xs font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-slate-400" />
              <span>NO DVIR INSPECTIONS FILED</span>
            </span>
          ) : unresolvedDefectCount > 0 ? (
            <span className="px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 font-mono text-xs font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>{unresolvedDefectCount} DEFECT(S) PENDING SIGN-OFF</span>
            </span>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono text-xs font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>ALL LOGGED DVIRS CLEAR</span>
            </span>
          )}
        </div>
      </div>

      {/* Safety Alert Banners if expiring credentials */}
      {expiringDrivers.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-800/40 flex items-start gap-3 text-xs">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-amber-300">Driver Qualification Alerts Pending Action</div>
            <div className="text-slate-300 mt-0.5">
              {expiringDrivers.map((d) => (
                <span key={d.id} className="mr-4">
                  {d.name}: DOT Medical Card expires <b className="text-white font-mono">{d.medCardExpiry}</b>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        <button
          onClick={() => setFilterType('ALL')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors ${
            filterType === 'ALL' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          All DVIR Reports ({inspections.length})
        </button>
        <button
          onClick={() => setFilterType('DEFECTS')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors ${
            filterType === 'DEFECTS' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Defects & Work Orders
        </button>
        <button
          onClick={() => setFilterType('SATISFACTORY')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors ${
            filterType === 'SATISFACTORY' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Clean Inspections
        </button>
      </div>

      {/* Inspections List */}
      {filteredInspections.length === 0 ? (
        <div className="p-12 rounded-2xl bg-slate-900 border border-dashed border-slate-800 text-center">
          <ShieldCheck className="w-8 h-8 text-slate-600 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-300">
            {inspections.length === 0 ? 'No DVIR inspections logged yet' : 'No DVIR reports match this filter'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {inspections.length === 0
              ? 'Drivers can submit Pre-Trip and Post-Trip DVIR reports from the Driver Portal or Mobile Driver App.'
              : 'Select "All DVIR Reports" to view all workspace inspections.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredInspections.map((ins) => {
            const truck = trucks.find((t) => t.id === ins.truckId);
            const driver = drivers.find((d) => d.id === ins.driverId);

            return (
              <div
                key={ins.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-white font-mono">{ins.type.replace(/_/g, ' ')}</span>
                    <span className="text-xs text-slate-400">
                      Unit: <b className="text-slate-200">{truck ? `${truck.unitNumber} (${truck.make})` : 'Unassigned'}</b> · Driver:{' '}
                      <b className="text-slate-200">{driver?.name || 'Driver'}</b>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded text-[10px] font-bold ${
                        ins.conditionSatisfactory
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      }`}
                    >
                      {ins.conditionSatisfactory ? 'NO DEFECTS NOTED' : 'DEFECTS FLAGGED'}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {new Date(ins.date).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <div>
                    Odometer: <span className="text-white font-bold">{ins.odometer.toLocaleString()} mi</span>
                  </div>
                  <div>
                    Location:{' '}
                    <span className="text-slate-300">
                      {[ins.locationCity, ins.locationState].filter(Boolean).join(', ') || 'Recorded on site'}
                    </span>
                  </div>
                  <div>
                    Checklist: <span className="text-emerald-400 font-bold">{ins.conditionSatisfactory ? 'SATISFACTORY' : 'REPAIR NEEDED'}</span>
                  </div>
                  <div>
                    Driver Signed: <span className="text-slate-300">{ins.driverSignature.split(',')[0]}</span>
                  </div>
                </div>

                {/* Defect Cards */}
                {ins.defects.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="text-[11px] font-mono uppercase text-slate-400">DEFECT LOG & MECHANIC RESOLUTION:</div>
                    {ins.defects.map((def) => (
                      <div
                        key={def.id}
                        className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className={`font-bold ${def.severity === 'SAFETY_HAZARD' ? 'text-rose-400' : 'text-amber-400'}`}>
                              [{def.category}] {def.component}
                            </span>
                            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                              {def.severity.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="text-slate-300">{def.description}</div>
                          {def.resolved && (
                            <div className="text-emerald-400 text-[11px] font-mono mt-1">
                              Resolved by: {def.resolvedBy} on{' '}
                              {def.resolvedDate ? new Date(def.resolvedDate).toLocaleDateString() : 'N/A'}
                            </div>
                          )}
                        </div>

                        {!def.resolved && (
                          <button
                            onClick={() => {
                              setResolveTarget({ insId: ins.id, defectId: def.id });
                              setResolutionNote('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors whitespace-nowrap"
                          >
                            Sign-Off Defect Resolution
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Defect Resolution Modal */}
      {resolveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setResolveTarget(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">Sign Off Mechanical Repair</h3>
            <form onSubmit={handleResolveSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Mechanic / Safety Manager Resolution Notes *</label>
                <textarea
                  rows={3}
                  required
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="Enter certified technician name, repair performed, and inspection verification..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResolveTarget(null)}
                  className="px-4 py-2 rounded bg-slate-800 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  Confirm Legal Sign-Off
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
