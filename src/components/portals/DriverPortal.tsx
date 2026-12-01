import React, { useState } from 'react';
import { useTrucking } from '../../context/TruckingContext';
import { DutyStatus, LoadStatus } from '../../types/trucking';
import { TruckMap } from '../map/TruckMap';
import {
  Clock,
  FileCheck2,
  Fuel,
  Receipt,
  AlertTriangle,
  Send,
  CheckCircle2,
  Phone,
  Lock,
  UserPlus,
  Download,
  MapPin,
  ExternalLink,
  Crosshair,
} from 'lucide-react';

function formatSecToHHMM(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export const DriverPortal: React.FC = () => {
  const {
    authUser,
    currentDriver,
    addDriver,
    setDutyStatus,
    driverClocks,
    loads,
    updateLoadStatus,
    trucks,
    trailers,
    hosLogs,
    certifyHOSLog,
    inspections,
    addInspection,
    fuelRecords,
    addFuelRecord,
    expenses,
    addExpense,
    messages,
    sendMessage,
    cmsConfig,
    isTrackingGPS,
    gpsStatus,
    gpsError,
    gpsLastUpdated,
    gpsAccuracyMeters,
    liveCoordinates,
    toggleGPSTracking,
    showToast,
  } = useTrucking();

  const [activeTab, setActiveTab] = useState<'cockpit' | 'map' | 'dvir' | 'fuel' | 'messages' | 'logs'>('cockpit');

  // Quick Enroll Driver State (when roster is empty)
  const [newDriverName, setNewDriverName] = useState('');
  const [newDriverCdl, setNewDriverCdl] = useState('');
  const [newDriverState, setNewDriverState] = useState('TX');

  // Quick DVIR Modal State
  const [showDVIRModal, setShowDVIRModal] = useState(false);
  const [dvirType, setDvirType] = useState<'PRE_TRIP' | 'POST_TRIP'>('PRE_TRIP');
  const [dvirOdo, setDvirOdo] = useState(0);
  const [dvirTiresOk, setDvirTiresOk] = useState(true);
  const [dvirBrakesOk, setDvirBrakesOk] = useState(true);
  const [dvirLightsOk, setDvirLightsOk] = useState(true);
  const [dvirDefectDesc, setDvirDefectDesc] = useState('');

  // Quick Fuel Modal State
  const [showFuelModal, setShowFuelModal] = useState(false);
  const [fuelStation, setFuelStation] = useState('');
  const [fuelState, setFuelState] = useState('TX');
  const [fuelGallons, setFuelGallons] = useState(0);
  const [fuelPPG, setFuelPPG] = useState(3.75);
  const [fuelOdo, setFuelOdo] = useState(0);

  // Quick Expense Modal State
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expCategory, setExpCategory] = useState<'SCALE_CAT' | 'TOLL' | 'PARKING' | 'DEF'>('SCALE_CAT');
  const [expAmount, setExpAmount] = useState(0);
  const [expDesc, setExpDesc] = useState('');

  // Quick Message state
  const [quickMessage, setQuickMessage] = useState('');

  if (!currentDriver) {
    if (authUser?.role === 'DRIVER') {
      return (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-white">Driver Profile Pending Assignment</h2>
                <p className="text-xs text-slate-400">
                  Signed in as <b className="text-slate-200">{authUser.email}</b>. Ask your carrier Owner or Dispatcher to add your CDL profile and assign a truck unit matching this email.
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">No Driver Profile Enrolled Yet</h2>
              <p className="text-xs text-slate-400">
                Enroll your first driver profile to unlock FMCSA HOS clocks, DVIR inspections, fuel receipts, and active trip dispatch.
              </p>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newDriverName.trim()) return;
              const ok = await addDriver({
                name: newDriverName.trim(),
                email: '',
                phone: '',
                cdlNumber: newDriverCdl.trim() || 'PENDING',
                cdlState: newDriverState.trim().toUpperCase() || 'TX',
                cdlClass: 'A',
                endorsements: [],
                restrictions: [],
                medCardExpiry: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
                cdlExpiry: new Date(Date.now() + 730 * 86400000).toISOString().split('T')[0],
                experienceYears: 1,
                currentDutyStatus: 'OFF_DUTY',
                statusSince: new Date().toISOString(),
                homeTerminal: 'Main Terminal',
                preferredRegion: 'National',
                role: 'COMPANY_DRIVER',
                emergencyContact: { name: '', relationship: '', phone: '' },
                payType: 'PER_MILE',
                payRate: 0.65,
              });
              if (ok) {
                setNewDriverName('');
                setNewDriverCdl('');
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
          >
            <input
              type="text"
              required
              placeholder="Driver Full Name *"
              value={newDriverName}
              onChange={(e) => setNewDriverName(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
            <input
              type="text"
              placeholder="CDL / License Number"
              value={newDriverCdl}
              onChange={(e) => setNewDriverCdl(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono"
            />
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={2}
                placeholder="State"
                value={newDriverState}
                onChange={(e) => setNewDriverState(e.target.value.toUpperCase())}
                className="w-20 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono uppercase"
              />
              <button
                type="submit"
                className="flex-1 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
              >
                Enroll Driver
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const activeLoad = loads.find(
    (l) => l.assignedDriverId === currentDriver.id && l.status !== 'COMPLETED' && l.status !== 'CANCELLED'
  );
  const assignedTruck =
    trucks.find((t) => t.id === currentDriver.assignedTruckId || t.assignedDriverId === currentDriver.id) ||
    (authUser?.role === 'DRIVER' ? undefined : trucks[0]);
  const assignedTrailer = trailers.find((tr) => tr.assignedTruckId === assignedTruck?.id);

  const handleDutyChange = async (status: DutyStatus) => {
    await setDutyStatus(currentDriver.id, status);
  };

  const advanceLoadMilestone = async () => {
    if (!activeLoad) return;
    const progression: Record<LoadStatus, LoadStatus> = {
      DRAFT: 'DISPATCHED',
      AVAILABLE: 'DISPATCHED',
      ASSIGNED: 'DISPATCHED',
      DISPATCHED: 'AT_PICKUP',
      AT_PICKUP: 'LOADED',
      LOADED: 'IN_TRANSIT',
      IN_TRANSIT: 'AT_DELIVERY',
      AT_DELIVERY: 'DELIVERED',
      DELIVERED: 'DOCS_PENDING',
      DOCS_PENDING: 'COMPLETED',
      COMPLETED: 'COMPLETED',
      CANCELLED: 'CANCELLED',
    };
    await updateLoadStatus(activeLoad.id, progression[activeLoad.status]);
  };

  const handleDVIRSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignedTruck) {
      showToast('ERROR', 'No Truck Assigned', 'Enroll a power unit in Fleet Inventory before filing a DVIR.');
      return;
    }
    const hasDefects = !dvirTiresOk || !dvirBrakesOk || !dvirLightsOk || Boolean(dvirDefectDesc.trim());
    const ok = await addInspection({
      type: dvirType,
      date: new Date().toISOString(),
      driverId: currentDriver.id,
      truckId: assignedTruck.id,
      trailerId: assignedTrailer?.id,
      odometer: Number(dvirOdo || assignedTruck.odometer || 0),
      locationCity: assignedTruck.currentLocation?.city || 'Terminal',
      locationState: assignedTruck.currentLocation?.state || 'US',
      conditionSatisfactory: !hasDefects,
      driverSignature: `${currentDriver.name}, CDL-${currentDriver.cdlNumber}`,
      defects: hasDefects
        ? [
            {
              id: 'df-' + Date.now(),
              category: !dvirBrakesOk ? 'BRAKES' : !dvirTiresOk ? 'TIRES' : 'LIGHTS',
              component: !dvirBrakesOk ? 'Service Brakes Air Stroke' : !dvirTiresOk ? 'Tire Tread/Pressure' : 'Clearance Markers',
              description: dvirDefectDesc || 'Defect flagged during commercial walkaround inspection.',
              severity: !dvirBrakesOk ? 'SAFETY_HAZARD' : 'ATTENTION_REQUIRED',
              resolved: false,
            },
          ]
        : [],
    });
    if (!ok) return;
    setShowDVIRModal(false);
    setDvirDefectDesc('');
  };

  const handleFuelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignedTruck) {
      showToast('ERROR', 'No Truck Assigned', 'Enroll a power unit before recording fuel receipts.');
      return;
    }
    const totalCost = Number(fuelGallons) * Number(fuelPPG);
    const ok = await addFuelRecord({
      driverId: currentDriver.id,
      truckId: assignedTruck.id,
      date: new Date().toISOString(),
      stationName: fuelStation.trim(),
      city: assignedTruck.currentLocation?.city || '',
      state: fuelState.trim().toUpperCase(),
      gallons: Number(fuelGallons),
      pricePerGallon: Number(fuelPPG),
      totalCost,
      odometer: Number(fuelOdo || assignedTruck.odometer || 0),
      fuelType: 'DIESEL',
      paymentMethod: 'Fleet Card',
      receiptNumber: 'RC-' + Date.now().toString().slice(-6),
    });
    if (!ok) return;
    setShowFuelModal(false);
    setFuelStation('');
    setFuelGallons(0);
  };

  const handleExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await addExpense({
      driverId: currentDriver.id,
      truckId: assignedTruck?.id,
      date: new Date().toISOString(),
      category: expCategory,
      description: expDesc.trim(),
      amount: Number(expAmount),
      state: assignedTruck?.currentLocation?.state || currentDriver.cdlState || 'US',
      status: 'PENDING_APPROVAL',
      receiptNote: 'Filed from driver portal.',
    });
    if (!ok) return;
    setShowExpenseModal(false);
    setExpDesc('');
    setExpAmount(0);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickMessage.trim()) return;
    const ok = await sendMessage(quickMessage.trim(), 'DISPATCH', activeLoad?.id);
    if (ok) setQuickMessage('');
  };

  const handleExportERODS = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      driver: {
        name: currentDriver.name,
        driverNumber: currentDriver.driverNumber,
        cdlNumber: currentDriver.cdlNumber,
        cdlState: currentDriver.cdlState,
      },
      clocks: driverClocks,
      logs: hosLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eRODS_${currentDriver.name.replace(/\s+/g, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('SUCCESS', 'eRODS File Exported', 'ELD inspection JSON downloaded.');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Driver Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-xl bg-amber-500/20 border-2 border-amber-500 flex items-center justify-center text-amber-400 text-2xl font-black">
            {currentDriver.name[0]}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-white">{currentDriver.name}</h2>
              {currentDriver.driverNumber && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  {currentDriver.driverNumber}
                </span>
              )}
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/30">
                {currentDriver.role.replace(/_/g, ' ')}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-3 font-mono">
              <span>
                CDL: <b className="text-slate-200">{currentDriver.cdlNumber}</b>
              </span>
              <span>
                Med Card Exp: <b className="text-emerald-400">{currentDriver.medCardExpiry}</b>
              </span>
              <span>
                Truck:{' '}
                <b className="text-amber-400">
                  {assignedTruck ? `${assignedTruck.unitNumber} (${assignedTruck.make})` : 'Unassigned'}
                </b>
              </span>
              <span>
                Trailer: <b className="text-slate-200">{assignedTrailer?.unitNumber || 'Uncoupled'}</b>
              </span>
            </div>
          </div>
        </div>

        {/* 1-Tap Duty Status Bar */}
        <div className="w-full lg:w-auto flex flex-col items-start lg:items-end gap-2">
          <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400">Current Duty Status:</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full lg:w-auto">
            {(
              [
                ['OFF_DUTY', 'OFF DUTY', 'bg-slate-700 text-white border-slate-500'],
                ['SLEEPER_BERTH', 'SLEEPER', 'bg-blue-600 text-white border-blue-400'],
                ['DRIVING', 'DRIVING', 'bg-amber-500 text-slate-950 border-amber-300 font-extrabold'],
                ['ON_DUTY_NOT_DRIVING', 'ON DUTY', 'bg-emerald-600 text-white border-emerald-400'],
              ] as const
            ).map(([statusKey, label, activeClass]) => (
              <button
                key={statusKey}
                onClick={() => handleDutyChange(statusKey)}
                className={`px-3 py-2 text-xs font-bold rounded-xl border transition-all ${
                  currentDriver.currentDutyStatus === statusKey
                    ? activeClass
                    : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Driver GPS Tracking Telemetry Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl px-5 py-3.5 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              gpsStatus === 'ACTIVE'
                ? 'bg-emerald-500/20 text-emerald-400'
                : gpsStatus === 'POOR_SIGNAL' || gpsStatus === 'STALE' || gpsStatus === 'REQUESTING'
                ? 'bg-amber-500/20 text-amber-400'
                : gpsStatus === 'DENIED' || gpsStatus === 'UNAVAILABLE' || gpsStatus === 'TIMEOUT' || gpsStatus === 'UNSUPPORTED'
                ? 'bg-rose-500/20 text-rose-400'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            <MapPin className="w-4 h-4" />
          </div>
          <div className="min-w-0 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono">
              <span className="font-bold text-white uppercase">
                {gpsStatus === 'ACTIVE'
                  ? 'Live GPS Active'
                  : gpsStatus === 'POOR_SIGNAL'
                  ? 'Weak GPS Signal'
                  : gpsStatus === 'STALE'
                  ? 'GPS Signal Stale'
                  : gpsStatus === 'REQUESTING'
                  ? 'Acquiring GPS Signal...'
                  : gpsStatus === 'DENIED'
                  ? 'GPS Permission Denied'
                  : gpsStatus === 'UNAVAILABLE'
                  ? 'GPS Unavailable'
                  : gpsStatus === 'TIMEOUT'
                  ? 'GPS Timeout'
                  : gpsStatus === 'UNSUPPORTED'
                  ? 'GPS Unsupported'
                  : 'GPS Offline'}
              </span>
              {liveCoordinates && (
                <span className="text-emerald-400">
                  {liveCoordinates.lat.toFixed(5)}, {liveCoordinates.lng.toFixed(5)} · {liveCoordinates.speedMph} mph
                  {gpsAccuracyMeters !== null ? ` (±${gpsAccuracyMeters}m)` : ''}
                </span>
              )}
              {gpsLastUpdated && (
                <span className="text-slate-400 text-[11px]">
                  Updated {new Date(gpsLastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
            </div>
            {gpsError && <div className="text-[11px] text-amber-300 mt-0.5">{gpsError}</div>}
            {!gpsError && !liveCoordinates && (
              <div className="text-[11px] text-slate-400 mt-0.5">
                {assignedTruck
                  ? `Ready to broadcast live coordinates for Unit ${assignedTruck.unitNumber}.`
                  : 'No power unit assigned to your driver profile yet; local device GPS can still be read.'}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={toggleGPSTracking}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors ${
            isTrackingGPS
              ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/40'
              : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>{isTrackingGPS ? 'Stop Live GPS' : 'Start Live GPS'}</span>
        </button>
      </div>

      {/* Synchronized HOS Clocks HUD */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg text-center">
          <div className="flex items-center justify-center gap-1.5 text-slate-400 text-xs font-mono">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>DRIVE REMAINING</span>
          </div>
          <div className="text-3xl font-extrabold text-amber-400 font-mono mt-1 tabular-nums">
            {formatSecToHHMM(driverClocks.drivingTimeRemainingSec)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">11-Hour Federal Rule</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg text-center">
          <div className="flex items-center justify-center gap-1.5 text-slate-400 text-xs font-mono">
            <Clock className="w-3.5 h-3.5 text-white" />
            <span>SHIFT REMAINING</span>
          </div>
          <div className="text-3xl font-extrabold text-white font-mono mt-1 tabular-nums">
            {formatSecToHHMM(driverClocks.shiftTimeRemainingSec)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">14-Hour Duty Window</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg text-center">
          <div className="flex items-center justify-center gap-1.5 text-slate-400 text-xs font-mono">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span>CYCLE AVAILABLE</span>
          </div>
          <div className="text-3xl font-extrabold text-emerald-400 font-mono mt-1 tabular-nums">
            {formatSecToHHMM(driverClocks.cycleTimeRemainingSec)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">70-Hour / 8-Day Cycle</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg text-center">
          <div className="flex items-center justify-center gap-1.5 text-slate-400 text-xs font-mono">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span>BREAK REQUIRED IN</span>
          </div>
          <div className="text-3xl font-extrabold text-cyan-400 font-mono mt-1 tabular-nums">
            {formatSecToHHMM(driverClocks.breakDueInSec)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">30-Min Rest Mandate</div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-800">
        {(
          [
            ['cockpit', 'Active Trip & Dispatch'],
            ['map', 'Truck Map & POIs'],
            ['dvir', `DVIR Inspections (${inspections.length})`],
            ['fuel', 'Fuel & Expenses'],
            ['messages', `Dispatch Messages (${messages.length})`],
            ['logs', 'Daily HOS Logbook'],
          ] as const
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            onClick={() => setActiveTab(tabKey)}
            className={`px-4 py-2 text-xs font-bold rounded-lg whitespace-nowrap transition-colors ${
              activeTab === tabKey ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Cockpit */}
      {activeTab === 'cockpit' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="text-[10px] uppercase font-mono tracking-wider text-amber-400">CURRENT ASSIGNED FREIGHT</span>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  {activeLoad ? `${activeLoad.loadNumber} · ${activeLoad.commodity}` : 'No Active Dispatched Load'}
                </h3>
              </div>
              {activeLoad && (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {activeLoad.status.replace(/_/g, ' ')}
                </span>
              )}
            </div>

            {activeLoad ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <span className="text-[10px] uppercase font-mono text-emerald-400 block font-bold">1. PICKUP (SHIPPER)</span>
                    <div className="font-bold text-white text-sm">{activeLoad.stops[0]?.facilityName || 'Pickup Stop'}</div>
                    {activeLoad.stops[0]?.address && (
                      <div className="text-slate-300 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{activeLoad.stops[0].address}</span>
                      </div>
                    )}
                    <div className="text-slate-400">
                      {activeLoad.stops[0]?.city}, {activeLoad.stops[0]?.state} {activeLoad.stops[0]?.zip}
                    </div>
                    <div className="pt-1 flex items-center justify-between gap-2">
                      {activeLoad.stops[0]?.lat && activeLoad.stops[0]?.lng ? (
                        <span className="font-mono text-[10px] text-slate-400">
                          {activeLoad.stops[0].lat.toFixed(4)}, {activeLoad.stops[0].lng.toFixed(4)}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500 font-mono">City/State Dispatch</span>
                      )}
                      {activeLoad.stops[0]?.city && (
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                            activeLoad.stops[0].lat && activeLoad.stops[0].lng
                              ? `${activeLoad.stops[0].lat},${activeLoad.stops[0].lng}`
                              : `${activeLoad.stops[0].address ? `${activeLoad.stops[0].address}, ` : ''}${activeLoad.stops[0].city}, ${activeLoad.stops[0].state} ${activeLoad.stops[0].zip || ''}`
                          )}&travelmode=driving`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-bold text-[11px] hover:bg-emerald-500/30"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Navigate Pickup</span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <span className="text-[10px] uppercase font-mono text-blue-400 block font-bold">2. DELIVERY (RECEIVER)</span>
                    <div className="font-bold text-white text-sm">{activeLoad.stops[1]?.facilityName || 'Delivery Stop'}</div>
                    {activeLoad.stops[1]?.address && (
                      <div className="text-slate-300 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        <span>{activeLoad.stops[1].address}</span>
                      </div>
                    )}
                    <div className="text-slate-400">
                      {activeLoad.stops[1]?.city}, {activeLoad.stops[1]?.state} {activeLoad.stops[1]?.zip}
                    </div>
                    <div className="pt-1 flex items-center justify-between gap-2">
                      {activeLoad.stops[1]?.lat && activeLoad.stops[1]?.lng ? (
                        <span className="font-mono text-[10px] text-slate-400">
                          {activeLoad.stops[1].lat.toFixed(4)}, {activeLoad.stops[1].lng.toFixed(4)}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500 font-mono">City/State Dispatch</span>
                      )}
                      {activeLoad.stops[1]?.city && (
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                            activeLoad.stops[1].lat && activeLoad.stops[1].lng
                              ? `${activeLoad.stops[1].lat},${activeLoad.stops[1].lng}`
                              : `${activeLoad.stops[1].address ? `${activeLoad.stops[1].address}, ` : ''}${activeLoad.stops[1].city}, ${activeLoad.stops[1].state} ${activeLoad.stops[1].zip || ''}`
                          )}&travelmode=driving`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-500/20 border border-blue-500/30 text-blue-300 font-bold text-[11px] hover:bg-blue-500/30"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Navigate Delivery</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-950 p-3 rounded-xl border border-slate-800 text-xs font-mono">
                  <div>
                    Weight: <span className="text-white font-bold">{activeLoad.weightLbs.toLocaleString()} lbs</span>
                  </div>
                  <div>
                    Miles: <span className="text-amber-400 font-bold">{activeLoad.miles} mi</span>
                  </div>
                  <div>
                    Equipment: <span className="text-slate-300 font-bold">{activeLoad.equipmentType.replace(/_/g, ' ')}</span>
                  </div>
                  <div>
                    Rate: <span className="text-emerald-400 font-bold">${activeLoad.rate.toLocaleString()}</span>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-400 font-mono">
                    Dispatch: <span className="text-white">{activeLoad.dispatchNumber || '—'}</span>
                  </div>

                  <button
                    onClick={advanceLoadMilestone}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors shadow-md shadow-amber-500/20"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Advance Status: Next Milestone</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="py-8 text-center text-slate-400 text-xs">
                No load is currently assigned to {currentDriver.name}. Create and assign a load in Central Dispatch.
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">Driver Quick Tools</h4>

              <button
                onClick={() => setShowDVIRModal(true)}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-left transition-colors group"
              >
                <div className="flex items-center gap-2.5">
                  <FileCheck2 className="w-4 h-4 text-emerald-400" />
                  <div>
                    <div className="text-xs font-bold text-white group-hover:text-amber-400">Pre/Post Trip DVIR</div>
                    <div className="text-[10px] text-slate-400">File mechanical safety check</div>
                  </div>
                </div>
                <span className="text-xs text-slate-500">&rarr;</span>
              </button>

              <button
                onClick={() => setShowFuelModal(true)}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-left transition-colors group"
              >
                <div className="flex items-center gap-2.5">
                  <Fuel className="w-4 h-4 text-amber-400" />
                  <div>
                    <div className="text-xs font-bold text-white group-hover:text-amber-400">Log Diesel Fuel</div>
                    <div className="text-[10px] text-slate-400">State IFTA receipt entry</div>
                  </div>
                </div>
                <span className="text-xs text-slate-500">&rarr;</span>
              </button>

              <button
                onClick={() => setShowExpenseModal(true)}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-left transition-colors group"
              >
                <div className="flex items-center gap-2.5">
                  <Receipt className="w-4 h-4 text-blue-400" />
                  <div>
                    <div className="text-xs font-bold text-white group-hover:text-amber-400">File Toll / Scale Expense</div>
                    <div className="text-[10px] text-slate-400">Settlement reimbursement log</div>
                  </div>
                </div>
                <span className="text-xs text-slate-500">&rarr;</span>
              </button>

              <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-800/40 text-xs">
                <div className="flex items-center gap-2 text-rose-300 font-bold">
                  <Phone className="w-4 h-4 text-rose-400" />
                  <span>Emergency Roadside Contact</span>
                </div>
                <div className="text-slate-300 text-[11px] mt-1">{cmsConfig.emergencyHotline}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'map' && <TruckMap />}

      {/* Tab 3: DVIR */}
      {activeTab === 'dvir' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-white">Driver Vehicle Inspection Reports (DVIR)</h3>
              <p className="text-xs text-slate-400">DOT 49 CFR Part 396.11 pre-trip and post-trip vehicle safety logs.</p>
            </div>
            <button
              onClick={() => setShowDVIRModal(true)}
              className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors"
            >
              + Start New DVIR Inspection
            </button>
          </div>

          {inspections.length === 0 ? (
            <div className="p-8 rounded-xl bg-slate-950 border border-dashed border-slate-800 text-center text-xs text-slate-400">
              No DVIR inspections filed yet.
            </div>
          ) : (
            <div className="space-y-3">
              {inspections.map((ins) => (
                <div key={ins.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-xs">{ins.type.replace(/_/g, ' ')}</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        &middot; {new Date(ins.date).toLocaleDateString()}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ins.conditionSatisfactory ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                        }`}
                      >
                        {ins.conditionSatisfactory ? 'CONDITION SATISFACTORY' : 'DEFECTS NOTED'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1 font-mono">
                      Unit: <b className="text-slate-200">{trucks.find((t) => t.id === ins.truckId)?.unitNumber || ins.truckId}</b> &middot; Odometer:{' '}
                      <b className="text-slate-200">{ins.odometer.toLocaleString()} mi</b>
                    </div>
                    {ins.defects.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {ins.defects.map((d) => (
                          <div key={d.id} className="text-xs text-rose-300 flex items-center gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            <span>
                              {d.component}: {d.description} {d.resolved ? '(RESOLVED)' : '(PENDING SHOP)'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 font-mono text-right shrink-0">
                    Signed: <span className="text-white">{ins.driverSignature}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Fuel & Expenses */}
      {activeTab === 'fuel' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Diesel Fuel Purchases</h3>
                <p className="text-[11px] text-slate-400">State-tagged fuel receipts for IFTA calculation.</p>
              </div>
              <button onClick={() => setShowFuelModal(true)} className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400">
                + Log Fuel
              </button>
            </div>
            {fuelRecords.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No fuel purchases recorded yet.</div>
            ) : (
              <div className="space-y-2">
                {fuelRecords.map((f) => (
                  <div key={f.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                    <div className="flex items-center justify-between font-bold text-white">
                      <span>
                        {f.stationName} ({f.state})
                      </span>
                      <span className="text-amber-400 font-mono">${f.totalCost.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-400 font-mono text-[11px] mt-1">
                      <span>
                        {f.gallons} gal @ ${f.pricePerGallon.toFixed(3)}/gal
                      </span>
                      <span>Odo: {f.odometer.toLocaleString()} mi</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Driver Expenses &amp; Scales</h3>
                <p className="text-[11px] text-slate-400">Certified CAT scale tickets, tolls, and parking.</p>
              </div>
              <button onClick={() => setShowExpenseModal(true)} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 hover:text-white font-bold text-xs">
                + Add Expense
              </button>
            </div>
            {expenses.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No driver expenses recorded yet.</div>
            ) : (
              <div className="space-y-2">
                {expenses.map((e) => (
                  <div key={e.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center justify-between">
                    <div>
                      <div className="font-bold text-white">{e.description}</div>
                      <div className="text-[11px] text-slate-400">
                        {e.category} &middot; {e.state}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-emerald-400 font-mono font-bold">${e.amount.toFixed(2)}</div>
                      <span className="text-[10px] text-slate-500">{e.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 5: Dispatch Messages */}
      {activeTab === 'messages' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white">Dispatch Telematics Channel</h3>
            <p className="text-[11px] text-slate-400">Direct message feed between cab and dispatch.</p>
          </div>
          <div className="space-y-3 max-h-96 overflow-y-auto p-2">
            {messages.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No messages recorded yet.</div>
            ) : (
              messages.map((m) => {
                const isMe = m.senderId === currentDriver.id;
                return (
                  <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    <div className="text-[10px] text-slate-500 mb-1 font-mono">
                      {m.senderName} &middot; {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                    <div
                      className={`p-3 rounded-2xl max-w-md text-xs leading-relaxed ${
                        isMe ? 'bg-amber-500 text-slate-950 font-medium rounded-br-none' : 'bg-slate-800 text-slate-100 rounded-bl-none border border-slate-700'
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={handleSendMessage} className="pt-2 flex items-center gap-2">
            <input
              type="text"
              placeholder="Type message to Dispatch..."
              value={quickMessage}
              onChange={(e) => setQuickMessage(e.target.value)}
              className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            <button type="submit" className="p-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition-colors">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Tab 6: HOS Logbook */}
      {activeTab === 'logs' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white">Daily Certified HOS Log Entries</h3>
              <p className="text-[11px] text-slate-400">Electronic duty status sequence ready for FMCSA roadside inspection.</p>
            </div>
            <button
              onClick={handleExportERODS}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 hover:text-white font-mono text-xs border border-slate-700 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export eRODS JSON</span>
            </button>
          </div>

          {hosLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">Change duty status above to record your first HOS log entry.</div>
          ) : (
            <div className="space-y-2">
              {hosLogs.map((log) => (
                <div key={log.id} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{log.status.replace(/_/g, ' ')}</span>
                      <span className="text-[11px] font-mono text-amber-400">
                        {new Date(log.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {log.endTime ? ` - ${new Date(log.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ' (ACTIVE NOW)'}
                      </span>
                    </div>
                    <div className="text-slate-400 text-[11px] mt-0.5 font-mono">
                      Location: {log.locationCity}, {log.locationState} &middot; Odo: {log.odometer.toLocaleString()} mi
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {log.isCertified ? (
                      <span className="flex items-center gap-1 text-emerald-400 text-[11px] font-mono">
                        <Lock className="w-3.5 h-3.5" /> Certified
                      </span>
                    ) : (
                      <button
                        onClick={() => certifyHOSLog(log.id)}
                        className="px-3 py-1 rounded bg-amber-500 text-slate-950 font-bold text-[10px] hover:bg-amber-400"
                      >
                        Sign &amp; Certify
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* DVIR Modal */}
      {showDVIRModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowDVIRModal(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">Complete DVIR Inspection</h3>
            <form onSubmit={handleDVIRSubmit} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 font-medium mb-1">Inspection Type</label>
                  <select value={dvirType} onChange={(e) => setDvirType(e.target.value as any)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white">
                    <option value="PRE_TRIP">Pre-Trip Inspection</option>
                    <option value="POST_TRIP">Post-Trip Inspection</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 font-medium mb-1">Current Odometer</label>
                  <input type="number" value={dvirOdo} onChange={(e) => setDvirOdo(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono" />
                </div>
              </div>
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between p-2 rounded bg-slate-950">
                  <span>Tires &amp; Wheels</span>
                  <input type="checkbox" checked={dvirTiresOk} onChange={(e) => setDvirTiresOk(e.target.checked)} className="accent-amber-500 w-4 h-4" />
                </div>
                <div className="flex items-center justify-between p-2 rounded bg-slate-950">
                  <span>Service &amp; Emergency Brakes</span>
                  <input type="checkbox" checked={dvirBrakesOk} onChange={(e) => setDvirBrakesOk(e.target.checked)} className="accent-amber-500 w-4 h-4" />
                </div>
                <div className="flex items-center justify-between p-2 rounded bg-slate-950">
                  <span>Lights &amp; Reflectors</span>
                  <input type="checkbox" checked={dvirLightsOk} onChange={(e) => setDvirLightsOk(e.target.checked)} className="accent-amber-500 w-4 h-4" />
                </div>
              </div>
              <div>
                <label className="block text-slate-400 font-medium mb-1">Defect Notes (if any)</label>
                <textarea rows={2} value={dvirDefectDesc} onChange={(e) => setDvirDefectDesc(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
              </div>
              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setShowDVIRModal(false)} className="px-4 py-2 rounded bg-slate-800 text-slate-300">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">Sign &amp; Submit DVIR</button>
              </div>
            </form>
          </div>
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
                <label className="block text-slate-400 mb-1">Station Name *</label>
                <input type="text" required value={fuelStation} onChange={(e) => setFuelStation(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">State</label>
                  <input type="text" required maxLength={2} value={fuelState} onChange={(e) => setFuelState(e.target.value.toUpperCase())} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono uppercase" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Gallons</label>
                  <input type="number" step="0.1" required value={fuelGallons} onChange={(e) => setFuelGallons(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Price / Gal</label>
                  <input type="number" step="0.001" required value={fuelPPG} onChange={(e) => setFuelPPG(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Odometer</label>
                <input type="number" required value={fuelOdo} onChange={(e) => setFuelOdo(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono" />
              </div>
              <div className="pt-2 text-slate-300 font-mono text-right">
                Total Fuel Charge: <b className="text-amber-400">${(Number(fuelGallons) * Number(fuelPPG)).toFixed(2)}</b>
              </div>
              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setShowFuelModal(false)} className="px-4 py-2 rounded bg-slate-800 text-slate-300">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">Save Fuel Entry</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Expense Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowExpenseModal(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">File Out-Of-Pocket Expense</h3>
            <form onSubmit={handleExpenseSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Expense Category</label>
                <select value={expCategory} onChange={(e) => setExpCategory(e.target.value as any)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white">
                  <option value="SCALE_CAT">CAT Scale Ticket</option>
                  <option value="TOLL">Highway Toll Charge</option>
                  <option value="PARKING">Reserved Truck Parking</option>
                  <option value="DEF">Diesel Exhaust Fluid (DEF)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Amount ($)</label>
                <input type="number" step="0.01" required value={expAmount} onChange={(e) => setExpAmount(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono" />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Receipt / Item Description</label>
                <input type="text" required value={expDesc} onChange={(e) => setExpDesc(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
              </div>
              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setShowExpenseModal(false)} className="px-4 py-2 rounded bg-slate-800 text-slate-300">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">Save Expense</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
