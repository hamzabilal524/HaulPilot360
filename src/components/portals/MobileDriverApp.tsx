import React, { useState } from 'react';
import { useTrucking } from '../../context/TruckingContext';
import { DutyStatus } from '../../types/trucking';
import {
  Smartphone,
  Navigation,
  Clock,
  Fuel,
  FileCheck2,
  Phone,
  ShieldAlert,
  ArrowUp,
  Maximize2,
  Minimize2,
  CheckCircle2,
  MapPin,
  Wind,
  CloudLightning,
  AlertTriangle,
  X,
  Crosshair,
} from 'lucide-react';
import { PWAInstallButton } from '../common/PWAInstallButton';

function formatSecToHHMM(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export const MobileDriverApp: React.FC = () => {
  const {
    authUser,
    activeCarrier,
    currentDriver,
    setDutyStatus,
    driverClocks,
    loads,
    trucks,
    documents,
    isTrackingGPS,
    gpsStatus,
    gpsError,
    gpsLastUpdated,
    gpsAccuracyMeters,
    liveCoordinates,
    toggleGPSTracking,
    weatherAlerts,
    weatherStatusMessage,
    addInspection,
    addFuelRecord,
    sendMessage,
    showToast,
  } = useTrucking();

  const [isDrivingMode, setIsDrivingMode] = useState<boolean>(true);
  const [isDeviceFrame, setIsDeviceFrame] = useState<boolean>(true);
  const [weatherDetailOpen, setWeatherDetailOpen] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<'NONE' | 'DVIR' | 'FUEL' | 'CREDENTIALS' | 'MESSAGE'>('NONE');

  // In-cab forms
  const [fuelStation, setFuelStation] = useState('');
  const [fuelState, setFuelState] = useState('TX');
  const [fuelGallons, setFuelGallons] = useState(0);
  const [fuelPpg, setFuelPpg] = useState(3.75);
  const [msgText, setMsgText] = useState('');

  const assignedTruck =
    trucks.find((t) => t.id === currentDriver?.assignedTruckId || (currentDriver && t.assignedDriverId === currentDriver.id)) ||
    (authUser?.role === 'DRIVER' ? null : trucks[0] || null);
  const activeLoad = loads.find(
    (l) => l.status !== 'COMPLETED' && l.status !== 'CANCELLED' && (!currentDriver || l.assignedDriverId === currentDriver.id || !l.assignedDriverId)
  );

  const primaryAlert = weatherAlerts[0] || null;
  const isSevere = primaryAlert?.severity === 'CRITICAL' || primaryAlert?.severity === 'WARNING';

  const handleSOSBeacon = async () => {
    const loc = liveCoordinates
      ? `${liveCoordinates.lat.toFixed(4)}, ${liveCoordinates.lng.toFixed(4)}`
      : 'GPS Disconnected';
    const ok = await sendMessage(`EMERGENCY ROADSIDE SOS BEACON — Location: ${loc}`, 'DISPATCH', activeLoad?.id);
    if (ok) {
      showToast('WARNING', 'SOS Logged to Dispatch', `Roadside alert recorded (${loc}).`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col items-center">
      {/* Top Cab Controls Bar */}
      <div className="w-full max-w-md mb-4 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-amber-400" />
          <span className="font-bold text-white">Driver Mobile PWA</span>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton variant="driver-island" />

          <button
            onClick={() => setIsDrivingMode(!isDrivingMode)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
              isDrivingMode ? 'bg-[#F28C28] text-slate-950 border-orange-400 shadow-sm' : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            {isDrivingMode ? 'DRIVING HUD' : 'CAB TOOLS'}
          </button>

          <button
            onClick={() => setIsDeviceFrame(!isDeviceFrame)}
            className="p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
            title="Toggle Device Frame"
          >
            {isDeviceFrame ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Live GPS Controls Strip */}
      <div className="w-full max-w-md mb-3 p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-slate-300 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
            <span className="truncate font-mono text-[11px]">
              {liveCoordinates
                ? `${liveCoordinates.lat.toFixed(5)}, ${liveCoordinates.lng.toFixed(5)}${gpsAccuracyMeters !== null ? ` (±${gpsAccuracyMeters}m)` : ''}`
                : gpsStatus === 'REQUESTING'
                ? 'Acquiring real device GPS fix...'
                : gpsStatus === 'DENIED'
                ? 'Location permission denied'
                : gpsStatus === 'UNAVAILABLE'
                ? 'GPS signal unavailable'
                : gpsStatus === 'TIMEOUT'
                ? 'GPS timeout — retrying...'
                : gpsStatus === 'UNSUPPORTED'
                ? 'Geolocation unsupported'
                : 'GPS Disconnected'}
            </span>
          </div>
          <button
            onClick={toggleGPSTracking}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold shrink-0 flex items-center gap-1 ${
              isTrackingGPS ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-[#F28C28] text-slate-950'
            }`}
          >
            <Crosshair className="w-3 h-3" />
            {isTrackingGPS ? 'Disconnect GPS' : 'Enable GPS'}
          </button>
        </div>
        {(gpsLastUpdated || gpsError) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
            {gpsError ? (
              <span className="text-amber-300">{gpsError}</span>
            ) : (
              <span className="text-slate-400">
                Status: <strong className="text-emerald-400">{gpsStatus}</strong>
              </span>
            )}
            {gpsLastUpdated && (
              <span className="text-slate-400">
                Updated: {new Date(gpsLastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Mobile Device Frame */}
      <div
        className={`w-full max-w-sm rounded-[36px] overflow-hidden border-4 shadow-2xl transition-all ${
          isDeviceFrame ? 'border-slate-800 bg-slate-950 p-3' : 'border-slate-900 bg-slate-950'
        }`}
        style={{ minHeight: '720px' }}
      >
        <div className="relative w-full h-full min-h-[700px] rounded-[28px] overflow-hidden bg-slate-950 text-white flex flex-col justify-between border border-slate-800">
          {/* TOP STATUS ISLAND: LIVE GPS & REAL-TIME NOAA WEATHER ADVISORY INDICATOR */}
          <div className="relative z-20 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-3 py-2 flex flex-col gap-1.5 font-mono shadow-md">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    gpsStatus === 'ACTIVE'
                      ? 'bg-emerald-400 animate-pulse'
                      : gpsStatus === 'POOR_SIGNAL' || gpsStatus === 'STALE' || gpsStatus === 'REQUESTING'
                      ? 'bg-amber-400 animate-pulse'
                      : gpsStatus === 'DENIED' || gpsStatus === 'UNAVAILABLE' || gpsStatus === 'TIMEOUT'
                      ? 'bg-rose-500'
                      : 'bg-slate-500'
                  }`}
                />
                <span className="font-bold text-slate-200">
                  {gpsStatus === 'ACTIVE'
                    ? 'GPS ACTIVE'
                    : gpsStatus === 'POOR_SIGNAL'
                    ? 'WEAK SIGNAL'
                    : gpsStatus === 'STALE'
                    ? 'GPS STALE'
                    : gpsStatus === 'REQUESTING'
                    ? 'GPS LOCATING'
                    : gpsStatus === 'DENIED'
                    ? 'GPS DENIED'
                    : gpsStatus === 'UNAVAILABLE'
                    ? 'NO SIGNAL'
                    : gpsStatus === 'TIMEOUT'
                    ? 'GPS TIMEOUT'
                    : 'GPS OFFLINE'}
                </span>
              </div>
              <div className="text-amber-400 font-bold">
                HOS: {formatSecToHHMM(driverClocks.drivingTimeRemainingSec)}
              </div>
              <span className="text-[9px] text-slate-400">NOAA LIVE</span>
            </div>

            {/* Real-Time Weather Advisory Island Capsule */}
            <div
              onClick={() => setWeatherDetailOpen(true)}
              className={`w-full px-2.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center justify-between text-[10px] border shadow-sm ${
                primaryAlert?.severity === 'CRITICAL'
                  ? 'bg-rose-950/80 border-rose-500/80 text-rose-200'
                  : primaryAlert?.severity === 'WARNING'
                  ? 'bg-amber-950/70 border-amber-500/70 text-amber-200'
                  : primaryAlert
                  ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-200'
                  : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 truncate">
                <span className="shrink-0 text-amber-400">
                  {primaryAlert ? (
                    primaryAlert.type === 'HIGH_WIND' ? (
                      <Wind className="w-3.5 h-3.5" />
                    ) : (
                      <CloudLightning className="w-3.5 h-3.5" />
                    )
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                </span>
                <span className="font-extrabold uppercase tracking-wide truncate">
                  {primaryAlert
                    ? `${primaryAlert.severity}: ${primaryAlert.title}`
                    : gpsStatus === 'ACTIVE'
                    ? 'NOAA CLEAR AT CURRENT GPS'
                    : 'ENABLE GPS FOR NOAA ALERTS'}
                </span>
              </div>
              <span className="text-[8px] opacity-80 underline shrink-0 ml-1">DETAILS &rarr;</span>
            </div>
          </div>

          {/* Main Driving Mode vs Cab Tools */}
          {isDrivingMode ? (
            <div className="flex-1 p-3.5 flex flex-col justify-between bg-gradient-to-b from-slate-900 to-slate-950 overflow-y-auto space-y-3">
              {/* Active Load or Empty State */}
              <div className="bg-slate-900 border-2 border-amber-500 rounded-2xl p-3.5 shadow-xl">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold shrink-0">
                    <ArrowUp className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase text-amber-400 font-bold">
                      {activeLoad ? `${activeLoad.loadNumber} · ${activeLoad.status}` : 'STANDBY / NO DISPATCH'}
                    </div>
                    <div className="text-sm font-extrabold text-white truncate">
                      {activeLoad
                        ? `${activeLoad.stops[0]?.city || 'Origin'}, ${activeLoad.stops[0]?.state || ''} -> ${activeLoad.stops[1]?.city || 'Dest'}, ${activeLoad.stops[1]?.state || ''}`
                        : 'Awaiting Load Assignment'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {assignedTruck ? `Unit ${assignedTruck.unitNumber}` : 'No Truck Assigned'}
                    </div>
                  </div>
                </div>
              </div>

              {isSevere && primaryAlert && (
                <div
                  onClick={() => setWeatherDetailOpen(true)}
                  className="p-2.5 rounded-xl border bg-amber-950/60 border-amber-500/60 text-amber-200 flex items-center justify-between text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-extrabold text-[11px] truncate">{primaryAlert.title}</div>
                      <div className="text-[10px] opacity-80 truncate">{primaryAlert.recommendedAction}</div>
                    </div>
                  </div>
                  <span className="text-[10px] underline font-mono shrink-0">View</span>
                </div>
              )}

              {/* Real Telemetry Bar */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-2xl bg-slate-900 border border-slate-800 text-center">
                  <span className="text-[9px] uppercase font-mono text-slate-400 block">GPS Speed</span>
                  <span className="text-2xl font-black text-white font-mono block tabular-nums">
                    {gpsStatus === 'ACTIVE' && liveCoordinates ? liveCoordinates.speedMph : '—'}
                  </span>
                  <span className="text-[9px] text-slate-500">MPH</span>
                </div>
                <div className="p-2.5 rounded-2xl bg-slate-900 border border-slate-800 text-center">
                  <span className="text-[9px] uppercase font-mono text-slate-400 block">11h Drive</span>
                  <span className="text-xl font-black text-amber-400 font-mono block tabular-nums mt-0.5">
                    {formatSecToHHMM(driverClocks.drivingTimeRemainingSec)}
                  </span>
                  <span className="text-[9px] text-slate-500">REMAINING</span>
                </div>
                <div className="p-2.5 rounded-2xl bg-slate-900 border border-slate-800 text-center">
                  <span className="text-[9px] uppercase font-mono text-slate-400 block">Clearance</span>
                  <span className="text-lg font-bold text-emerald-400 font-mono mt-1 block">
                    {assignedTruck ? `${assignedTruck.specs.heightFeet}'${assignedTruck.specs.heightInches}"` : '—'}
                  </span>
                  <span className="text-[9px] text-slate-500">TRUCK HEIGHT</span>
                </div>
              </div>

              <button
                onClick={handleSOSBeacon}
                className="w-full py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/30"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Send Emergency Dispatch Alert</span>
              </button>
            </div>
          ) : (
            <div className="flex-1 p-3.5 space-y-3.5 overflow-y-auto bg-slate-950">
              {currentDriver ? (
                <div className="space-y-1.5">
                  <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400">
                    DUTY STATUS ({currentDriver.name}):
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['OFF_DUTY', 'OFF DUTY'],
                        ['SLEEPER_BERTH', 'SLEEPER'],
                        ['DRIVING', 'DRIVING'],
                        ['ON_DUTY_NOT_DRIVING', 'ON DUTY'],
                      ] as [DutyStatus, string][]
                    ).map(([st, lbl]) => (
                      <button
                        key={st}
                        onClick={() => setDutyStatus(currentDriver.id, st)}
                        className={`py-2.5 rounded-xl font-bold text-xs border ${
                          currentDriver.currentDutyStatus === st
                            ? 'bg-[#F28C28] text-slate-950 border-orange-400 font-black'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-400">
                  Enroll a driver profile in the Driver Portal to toggle FMCSA HOS duty statuses.
                </div>
              )}

              <div className="space-y-2 pt-1">
                <button
                  onClick={() => setActiveDrawer('DVIR')}
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs font-bold text-white hover:border-slate-700"
                >
                  <span className="flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-emerald-400" /> Quick Pre-Trip DVIR
                  </span>
                  <span className="text-slate-500">&rarr;</span>
                </button>

                <button
                  onClick={() => setActiveDrawer('FUEL')}
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs font-bold text-white hover:border-slate-700"
                >
                  <span className="flex items-center gap-2">
                    <Fuel className="w-4 h-4 text-amber-400" /> Log Diesel Fuel Receipt
                  </span>
                  <span className="text-slate-500">&rarr;</span>
                </button>

                <button
                  onClick={() => setActiveDrawer('CREDENTIALS')}
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs font-bold text-white hover:border-slate-700"
                >
                  <span className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-cyan-400" /> Roadside Credentials ({documents.length})
                  </span>
                  <span className="text-slate-500">&rarr;</span>
                </button>
              </div>
            </div>
          )}

          {/* Bottom Nav */}
          <div className="bg-slate-900 border-t border-slate-800 p-2.5 flex items-center justify-around text-[10px] text-slate-400 font-mono">
            <button onClick={() => setIsDrivingMode(true)} className={`flex flex-col items-center gap-1 ${isDrivingMode ? 'text-[#F28C28] font-bold' : ''}`}>
              <Navigation className="w-4 h-4" />
              <span>Drive HUD</span>
            </button>
            <button onClick={() => setIsDrivingMode(false)} className={`flex flex-col items-center gap-1 ${!isDrivingMode ? 'text-[#F28C28] font-bold' : ''}`}>
              <FileCheck2 className="w-4 h-4" />
              <span>Cab Tools</span>
            </button>
            <button onClick={() => setActiveDrawer('MESSAGE')} className="flex flex-col items-center gap-1 hover:text-white">
              <Phone className="w-4 h-4" />
              <span>Dispatch</span>
            </button>
          </div>

          {/* Live NOAA Weather Detail Modal */}
          {weatherDetailOpen && (
            <div className="absolute inset-0 z-30 bg-black/90 backdrop-blur-md p-4 flex flex-col justify-between text-white">
              <div className="space-y-3 overflow-y-auto">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block">
                      Live NOAA Weather Feed
                    </span>
                    <h3 className="font-extrabold text-sm text-white">
                      {primaryAlert ? primaryAlert.title : 'Current Weather Status'}
                    </h3>
                  </div>
                  <button onClick={() => setWeatherDetailOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 leading-relaxed">
                  {primaryAlert ? primaryAlert.description : weatherStatusMessage}
                </div>

                {weatherAlerts.length > 0 && (
                  <div className="space-y-2">
                    {weatherAlerts.map((w) => (
                      <div key={w.id} className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
                        <div className="font-bold text-amber-300">
                          {w.severity}: {w.title}
                        </div>
                        <div className="text-slate-300 mt-1">{w.recommendedAction}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={() => setWeatherDetailOpen(false)}
                className="w-full py-2.5 rounded-xl bg-[#F28C28] text-slate-950 font-black text-xs uppercase"
              >
                Close Weather Panel
              </button>
            </div>
          )}

          {/* Quick DVIR / Fuel / Credentials / Message Drawer */}
          {activeDrawer !== 'NONE' && (
            <div className="absolute inset-0 z-30 bg-slate-950/95 backdrop-blur-md p-4 flex flex-col justify-between text-white">
              <div className="space-y-3 overflow-y-auto">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <h4 className="font-bold text-sm">
                    {activeDrawer === 'DVIR' && 'Submit Satisfactory Pre-Trip DVIR'}
                    {activeDrawer === 'FUEL' && 'Log Diesel Fuel Receipt'}
                    {activeDrawer === 'CREDENTIALS' && 'Roadside Inspection Credentials'}
                    {activeDrawer === 'MESSAGE' && 'Message Central Dispatch'}
                  </h4>
                  <button onClick={() => setActiveDrawer('NONE')} className="text-slate-400 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {activeDrawer === 'DVIR' && (
                  <div className="space-y-3 text-xs">
                    <p className="text-slate-400">
                      Record a clean DOT 49 CFR 396.11 Pre-Trip Inspection for{' '}
                      <b className="text-white">{assignedTruck?.unitNumber || 'assigned unit'}</b>.
                    </p>
                    <button
                      onClick={async () => {
                        if (!currentDriver || !assignedTruck) {
                          showToast('ERROR', 'Setup Required', 'Enroll a driver and truck first.');
                          return;
                        }
                        const ok = await addInspection({
                          type: 'PRE_TRIP',
                          date: new Date().toISOString(),
                          driverId: currentDriver.id,
                          truckId: assignedTruck.id,
                          odometer: assignedTruck.odometer || 0,
                          locationCity: liveCoordinates ? 'GPS' : 'Terminal',
                          locationState: activeCarrier.state || 'US',
                          defects: [],
                          conditionSatisfactory: true,
                          driverSignature: currentDriver.name,
                        });
                        if (ok) setActiveDrawer('NONE');
                      }}
                      className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
                    >
                      Sign &amp; Submit Pre-Trip DVIR
                    </button>
                  </div>
                )}

                {activeDrawer === 'FUEL' && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!currentDriver || !assignedTruck) {
                        showToast('ERROR', 'Setup Required', 'Enroll a driver and truck first.');
                        return;
                      }
                      const ok = await addFuelRecord({
                        driverId: currentDriver.id,
                        truckId: assignedTruck.id,
                        date: new Date().toISOString(),
                        stationName: fuelStation,
                        city: '',
                        state: fuelState,
                        gallons: Number(fuelGallons),
                        pricePerGallon: Number(fuelPpg),
                        totalCost: Number(fuelGallons) * Number(fuelPpg),
                        odometer: assignedTruck.odometer || 0,
                        fuelType: 'DIESEL',
                        paymentMethod: 'Fleet Card',
                        receiptNumber: 'RC-' + Date.now().toString().slice(-6),
                      });
                      if (ok) setActiveDrawer('NONE');
                    }}
                    className="space-y-2.5 text-xs"
                  >
                    <input type="text" required placeholder="Station Name" value={fuelStation} onChange={(e) => setFuelStation(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white" />
                    <div className="grid grid-cols-3 gap-2">
                      <input type="text" required maxLength={2} placeholder="ST" value={fuelState} onChange={(e) => setFuelState(e.target.value.toUpperCase())} className="px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono uppercase" />
                      <input type="number" step="0.1" required placeholder="Gal" value={fuelGallons} onChange={(e) => setFuelGallons(Number(e.target.value))} className="px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono" />
                      <input type="number" step="0.01" required placeholder="$/Gal" value={fuelPpg} onChange={(e) => setFuelPpg(Number(e.target.value))} className="px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono" />
                    </div>
                    <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold">Save Fuel Receipt</button>
                  </form>
                )}

                {activeDrawer === 'CREDENTIALS' && (
                  <div className="space-y-2 text-xs font-mono">
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <div>Carrier: <b className="text-white">{activeCarrier.name}</b></div>
                      <div>DOT #{activeCarrier.dotNumber} · MC #{activeCarrier.mcNumber}</div>
                      {currentDriver && <div>CDL-{currentDriver.cdlState}: {currentDriver.cdlNumber}</div>}
                    </div>
                    {documents.map((d) => (
                      <div key={d.id} className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex justify-between">
                        <span className="truncate">{d.title}</span>
                        <span className="text-amber-400">{d.expirationDate}</span>
                      </div>
                    ))}
                  </div>
                )}

                {activeDrawer === 'MESSAGE' && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!msgText.trim()) return;
                      const ok = await sendMessage(msgText.trim(), 'DISPATCH', activeLoad?.id);
                      if (ok) {
                        setMsgText('');
                        setActiveDrawer('NONE');
                      }
                    }}
                    className="space-y-3 text-xs"
                  >
                    <textarea rows={3} required placeholder="Type message to dispatch..." value={msgText} onChange={(e) => setMsgText(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white" />
                    <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold">Send Message</button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
