import React, { useState } from 'react';
import { useTrucking } from '../../context/TruckingContext';
import { EquipmentType, TruckAsset, TrailerAsset, DriverProfile, MaintenanceWorkOrder } from '../../types/trucking';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { LocationSearchPicker, SelectedLocationValue } from '../map/LocationSearchPicker';
import { Plus, Trash2, Edit2, Truck, Users, Wrench, RefreshCw } from 'lucide-react';

const EMPTY_TERMINAL_LOC: SelectedLocationValue = {
  facilityName: '',
  address: '',
  city: '',
  state: '',
  zip: '',
  lat: 0,
  lng: 0,
};

const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  BOX_TRUCK: 'Box Truck (Straight Truck)',
  HOTSHOT: 'Hotshot / Dually Gooseneck',
  '53_DRY_VAN': "53' Dry Van",
  '53_REEFER': "53' Refrigerated (Reefer)",
  FLATBED: 'Flatbed',
  STEP_DECK: 'Step Deck',
  POWER_ONLY: 'Power Only Tractor',
  TANKER: 'Tanker',
};

export const CompanyFleetPortal: React.FC = () => {
  const {
    trucks,
    addTruck,
    updateTruck,
    deleteTruck,
    trailers,
    addTrailer,
    updateTrailer,
    deleteTrailer,
    drivers,
    addDriver,
    updateDriver,
    maintenanceOrders,
    addMaintenanceOrder,
    updateMaintenanceStatus,
    cmsConfig,
    showToast,
    refreshFleetLocations,
  } = useTrucking();

  const [activeTab, setActiveTab] = useState<'trucks' | 'trailers' | 'drivers' | 'maintenance'>('trucks');
  const [syncingGps, setSyncingGps] = useState(false);

  const handleSyncFleetGps = async () => {
    setSyncingGps(true);
    try {
      await refreshFleetLocations();
      showToast('INFO', 'GPS Synchronized', 'Latest fleet GPS telemetry refreshed.');
    } finally {
      setSyncingGps(false);
    }
  };

  // Add/Edit Truck Modal State
  const [showTruckModal, setShowTruckModal] = useState(false);
  const [editingTruck, setEditingTruck] = useState<TruckAsset | null>(null);
  const [unitNumber, setUnitNumber] = useState('');
  const [vin, setVin] = useState('');
  const [make, setMake] = useState('Freightliner');
  const [model, setModel] = useState('M2 106');
  const [year, setYear] = useState(2024);
  const [plate, setPlate] = useState('');
  const [state, setState] = useState('TX');
  const [odometer, setOdometer] = useState(0);
  const [equipmentType, setEquipmentType] = useState<EquipmentType>('53_DRY_VAN');
  const [boxLengthFeet, setBoxLengthFeet] = useState<number>(26);
  const [heightFeet, setHeightFeet] = useState(13);
  const [heightInches, setHeightInches] = useState(6);
  const [weightLbs, setWeightLbs] = useState(80000);
  const [axles, setAxles] = useState(5);
  const [assignedDriverId, setAssignedDriverId] = useState('');
  const [registrationExpiry, setRegistrationExpiry] = useState('');
  const [insurancePolicyRef, setInsurancePolicyRef] = useState('');

  // Delete Truck Target
  const [deleteTruckId, setDeleteTruckId] = useState<string | null>(null);

  // Add / Edit Trailer Modal
  const [showTrailerModal, setShowTrailerModal] = useState(false);
  const [editingTrailer, setEditingTrailer] = useState<TrailerAsset | null>(null);
  const [trailerUnit, setTrailerUnit] = useState('');
  const [trailerType, setTrailerType] = useState<EquipmentType>('53_DRY_VAN');
  const [trailerLength, setTrailerLength] = useState(53);
  const [trailerMake, setTrailerMake] = useState('Wabash');
  const [trailerYear, setTrailerYear] = useState(2024);
  const [trailerPlate, setTrailerPlate] = useState('');
  const [trailerState, setTrailerState] = useState('TX');
  const [trailerStatus, setTrailerStatus] = useState<TrailerAsset['status']>('EMPTY');
  const [trailerAssignedTruckId, setTrailerAssignedTruckId] = useState('');
  const [trailerLoc, setTrailerLoc] = useState<SelectedLocationValue>(EMPTY_TERMINAL_LOC);

  // Enroll / Edit Driver Modal
  const [showDriverModal, setShowDriverModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState<DriverProfile | null>(null);
  const [drvName, setDrvName] = useState('');
  const [drvEmail, setDrvEmail] = useState('');
  const [drvPhone, setDrvPhone] = useState('');
  const [drvCdl, setDrvCdl] = useState('');
  const [drvCdlState, setDrvCdlState] = useState('TX');
  const [drvCdlClass, setDrvCdlClass] = useState<'A' | 'B' | 'C' | 'NON_CDL'>('A');
  const [drvMedExpiry, setDrvMedExpiry] = useState(new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0]);
  const [drvCdlExpiry, setDrvCdlExpiry] = useState(new Date(Date.now() + 730 * 86400000).toISOString().split('T')[0]);
  const [drvAssignedTruckId, setDrvAssignedTruckId] = useState('');
  const [drvDutyStatus, setDrvDutyStatus] = useState<DriverProfile['currentDutyStatus']>('OFF_DUTY');
  const [drvPayType, setDrvPayType] = useState<'PER_MILE' | 'PERCENTAGE' | 'HOURLY'>('PER_MILE');
  const [drvPayRate, setDrvPayRate] = useState(0.65);
  const [drvTerminalLoc, setDrvTerminalLoc] = useState<SelectedLocationValue>(EMPTY_TERMINAL_LOC);

  // Create Maintenance Modal
  const [showMaintModal, setShowMaintModal] = useState(false);
  const [maintTruckId, setMaintTruckId] = useState('');
  const [maintType, setMaintType] = useState<MaintenanceWorkOrder['serviceType']>('PM_A');
  const [maintDesc, setMaintDesc] = useState('');
  const [maintVendor, setMaintVendor] = useState('');
  const [maintCost, setMaintCost] = useState(0);
  const [maintDate, setMaintDate] = useState(new Date().toISOString().split('T')[0]);

  const openAddTruckModal = () => {
    setEditingTruck(null);
    setUnitNumber(''); // Leave blank to auto-assign HP-TRK-0001 sequentially
    setVin('');
    setMake('Freightliner');
    setModel('Cascadia');
    setYear(2024);
    setPlate('');
    setState('TX');
    setOdometer(0);
    setEquipmentType('53_DRY_VAN');
    setBoxLengthFeet(26);
    setHeightFeet(13);
    setHeightInches(6);
    setWeightLbs(80000);
    setAxles(5);
    setAssignedDriverId('');
    setRegistrationExpiry('');
    setInsurancePolicyRef('');
    setShowTruckModal(true);
  };

  const openEditTruckModal = (truck: TruckAsset) => {
    setEditingTruck(truck);
    setUnitNumber(truck.unitNumber);
    setVin(truck.vin);
    setMake(truck.make);
    setModel(truck.model);
    setYear(truck.year);
    setPlate(truck.licensePlate);
    setState(truck.state);
    setOdometer(truck.odometer);
    setEquipmentType(truck.equipmentType || '53_DRY_VAN');
    setBoxLengthFeet(truck.boxLengthFeet || 26);
    setHeightFeet(truck.specs.heightFeet);
    setHeightInches(truck.specs.heightInches);
    setWeightLbs(truck.specs.grossWeightLbs);
    setAxles(truck.specs.axles);
    setAssignedDriverId(truck.assignedDriverId || '');
    setRegistrationExpiry(truck.registrationExpiry || '');
    setInsurancePolicyRef(truck.insurancePolicyRef || '');
    setShowTruckModal(true);
  };

  const handleTruckSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vin.trim()) {
      showToast('ERROR', 'VIN Required', 'Please enter a valid 17-character VIN.');
      return;
    }

    const ok = editingTruck
      ? await updateTruck({
          ...editingTruck,
          unitNumber: unitNumber.trim() || editingTruck.unitNumber,
          vin: vin.trim().toUpperCase(),
          make,
          model,
          year: Number(year),
          licensePlate: plate.trim(),
          state: state.trim().toUpperCase(),
          odometer: Number(odometer),
          equipmentType,
          boxLengthFeet: equipmentType === 'BOX_TRUCK' ? Number(boxLengthFeet) : undefined,
          assignedDriverId: assignedDriverId || undefined,
          registrationExpiry: registrationExpiry || undefined,
          insurancePolicyRef: insurancePolicyRef.trim() || undefined,
          specs: {
            ...editingTruck.specs,
            heightFeet: Number(heightFeet),
            heightInches: Number(heightInches),
            grossWeightLbs: Number(weightLbs),
            axles: Number(axles),
          },
        })
      : await addTruck({
          unitNumber: unitNumber.trim(), // Backend assigns HP-TRK-0001+ when empty
          vin: vin.trim().toUpperCase(),
          make,
          model,
          year: Number(year),
          licensePlate: plate.trim(),
          state: state.trim().toUpperCase(),
          odometer: Number(odometer),
          engineHours: 0,
          status: 'ACTIVE',
          equipmentType,
          boxLengthFeet: equipmentType === 'BOX_TRUCK' ? Number(boxLengthFeet) : undefined,
          assignedDriverId: assignedDriverId || undefined,
          registrationExpiry: registrationExpiry || undefined,
          insurancePolicyRef: insurancePolicyRef.trim() || undefined,
          lastInspectionDate: new Date().toISOString().split('T')[0],
          fuelType: 'DIESEL',
          gpsConnected: false,
          specs: {
            heightFeet: Number(heightFeet),
            heightInches: Number(heightInches),
            widthInches: 102,
            lengthFeet: equipmentType === 'BOX_TRUCK' ? Number(boxLengthFeet) : 72,
            grossWeightLbs: Number(weightLbs),
            axles: Number(axles),
            hazmatCertified: false,
          },
          currentLocation: null,
        });

    if (!ok) return;
    setShowTruckModal(false);
  };

  const openAddTrailerModal = () => {
    setEditingTrailer(null);
    setTrailerUnit('');
    setTrailerType('53_DRY_VAN');
    setTrailerLength(53);
    setTrailerMake('Wabash');
    setTrailerYear(2024);
    setTrailerPlate('');
    setTrailerState('TX');
    setTrailerStatus('EMPTY');
    setTrailerAssignedTruckId('');
    setTrailerLoc(EMPTY_TERMINAL_LOC);
    setShowTrailerModal(true);
  };

  const openEditTrailerModal = (tr: TrailerAsset) => {
    setEditingTrailer(tr);
    setTrailerUnit(tr.unitNumber);
    setTrailerType(tr.type);
    setTrailerLength(tr.lengthFeet);
    setTrailerMake(tr.make);
    setTrailerYear(tr.year);
    setTrailerPlate(tr.licensePlate || '');
    setTrailerState(tr.state || 'TX');
    setTrailerStatus(tr.status);
    setTrailerAssignedTruckId(tr.assignedTruckId || '');
    setTrailerLoc({
      ...EMPTY_TERMINAL_LOC,
      address: tr.currentLocation || '',
      state: tr.state || '',
    });
    setShowTrailerModal(true);
  };

  const handleTrailerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const formattedLoc =
      [trailerLoc.address, trailerLoc.city, trailerLoc.state, trailerLoc.zip].filter(Boolean).join(', ') ||
      editingTrailer?.currentLocation ||
      'Terminal Yard';

    const ok = editingTrailer
      ? await updateTrailer({
          ...editingTrailer,
          unitNumber: trailerUnit.trim() || editingTrailer.unitNumber,
          type: trailerType,
          lengthFeet: Number(trailerLength),
          boxLengthFeet: trailerType === 'BOX_TRUCK' ? Number(trailerLength) : undefined,
          make: trailerMake,
          year: Number(trailerYear),
          licensePlate: trailerPlate.trim(),
          state: trailerState.trim().toUpperCase() || 'TX',
          status: trailerStatus,
          assignedTruckId: trailerAssignedTruckId || undefined,
          currentLocation: formattedLoc,
        })
      : await addTrailer({
          unitNumber: trailerUnit.trim(), // Backend assigns HP-TRL-0001+ when empty
          type: trailerType,
          lengthFeet: Number(trailerLength),
          boxLengthFeet: trailerType === 'BOX_TRUCK' ? Number(trailerLength) : undefined,
          make: trailerMake,
          year: Number(trailerYear),
          licensePlate: trailerPlate.trim(),
          state: (trailerLoc.state || trailerState).trim().toUpperCase() || 'TX',
          status: trailerStatus,
          assignedTruckId: trailerAssignedTruckId || undefined,
          currentLocation: formattedLoc,
        });
    if (!ok) return;
    setShowTrailerModal(false);
    setEditingTrailer(null);
    setTrailerUnit('');
    setTrailerLoc(EMPTY_TERMINAL_LOC);
  };

  const openAddDriverModal = () => {
    setEditingDriver(null);
    setDrvName('');
    setDrvEmail('');
    setDrvPhone('');
    setDrvCdl('');
    setDrvCdlState('TX');
    setDrvCdlClass('A');
    setDrvMedExpiry(new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0]);
    setDrvCdlExpiry(new Date(Date.now() + 730 * 86400000).toISOString().split('T')[0]);
    setDrvAssignedTruckId('');
    setDrvDutyStatus('OFF_DUTY');
    setDrvPayType('PER_MILE');
    setDrvPayRate(0.65);
    setDrvTerminalLoc(EMPTY_TERMINAL_LOC);
    setShowDriverModal(true);
  };

  const openEditDriverModal = (drv: DriverProfile) => {
    setEditingDriver(drv);
    setDrvName(drv.name);
    setDrvEmail(drv.email || '');
    setDrvPhone(drv.phone || '');
    setDrvCdl(drv.cdlNumber || '');
    setDrvCdlState(drv.cdlState || 'TX');
    setDrvCdlClass(drv.cdlClass || 'A');
    setDrvMedExpiry(drv.medCardExpiry || new Date().toISOString().split('T')[0]);
    setDrvCdlExpiry(drv.cdlExpiry || new Date().toISOString().split('T')[0]);
    setDrvAssignedTruckId(drv.assignedTruckId || '');
    setDrvDutyStatus(drv.currentDutyStatus || 'OFF_DUTY');
    setDrvPayType(drv.payType || 'PER_MILE');
    setDrvPayRate(drv.payRate ?? 0.65);
    setDrvTerminalLoc({
      ...EMPTY_TERMINAL_LOC,
      address: drv.homeTerminal || '',
      state: drv.cdlState || '',
    });
    setShowDriverModal(true);
  };

  const handleDriverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drvName.trim()) return;
    const formattedTerminal =
      [drvTerminalLoc.address, drvTerminalLoc.city, drvTerminalLoc.state, drvTerminalLoc.zip]
        .filter(Boolean)
        .join(', ') ||
      editingDriver?.homeTerminal ||
      'Main Terminal';

    const ok = editingDriver
      ? await updateDriver({
          ...editingDriver,
          name: drvName.trim(),
          email: drvEmail.trim(),
          phone: drvPhone.trim(),
          cdlNumber: drvCdl.trim() || editingDriver.cdlNumber || 'PENDING',
          cdlState: drvCdlState.trim().toUpperCase() || 'TX',
          cdlClass: drvCdlClass,
          medCardExpiry: drvMedExpiry,
          cdlExpiry: drvCdlExpiry,
          assignedTruckId: drvAssignedTruckId || undefined,
          currentDutyStatus: drvDutyStatus,
          homeTerminal: formattedTerminal,
          payType: drvPayType,
          payRate: Number(drvPayRate),
        })
      : await addDriver({
          name: drvName.trim(),
          email: drvEmail.trim(),
          phone: drvPhone.trim(),
          cdlNumber: drvCdl.trim() || 'PENDING',
          cdlState: drvCdlState.trim().toUpperCase() || 'TX',
          cdlClass: drvCdlClass,
          endorsements: [],
          restrictions: [],
          medCardExpiry: drvMedExpiry,
          cdlExpiry: drvCdlExpiry,
          experienceYears: 1,
          assignedTruckId: drvAssignedTruckId || undefined,
          currentDutyStatus: drvDutyStatus,
          statusSince: new Date().toISOString(),
          homeTerminal: formattedTerminal,
          preferredRegion: drvTerminalLoc.state ? `${drvTerminalLoc.city}, ${drvTerminalLoc.state}` : 'National',
          role: 'COMPANY_DRIVER',
          emergencyContact: { name: '', relationship: '', phone: '' },
          payType: drvPayType,
          payRate: Number(drvPayRate),
        });
    if (!ok) return;
    setShowDriverModal(false);
    setEditingDriver(null);
    setDrvName('');
    setDrvEmail('');
    setDrvPhone('');
    setDrvCdl('');
    setDrvTerminalLoc(EMPTY_TERMINAL_LOC);
  };

  const handleMaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintTruckId || !maintDesc.trim()) {
      showToast('ERROR', 'Required Fields', 'Select a power unit and enter a service description.');
      return;
    }
    const targetTruck = trucks.find((t) => t.id === maintTruckId);
    const ok = await addMaintenanceOrder({
      truckId: maintTruckId,
      serviceType: maintType,
      description: maintDesc.trim(),
      scheduledDate: maintDate,
      odometerAtService: targetTruck?.odometer || 0,
      vendorName: maintVendor.trim() || 'In-House Shop',
      cost: Number(maintCost),
      status: 'SCHEDULED',
      notes: '',
    });
    if (!ok) return;
    setShowMaintModal(false);
    setMaintDesc('');
    setMaintVendor('');
    setMaintCost(0);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Fleet Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] uppercase font-mono tracking-wider text-amber-400">Carrier Operations</span>
          <h2 className="text-xl font-extrabold text-white mt-0.5">Fleet Asset &amp; Vehicle Inventory</h2>
          <p className="text-xs text-slate-400 mt-1">
            Commercial power units (Semi, Box Truck 12&apos;-26&apos;, Hotshot), trailer pool, driver roster, and PM work orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSyncFleetGps}
            disabled={syncingGps}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs hover:bg-slate-700 transition-colors disabled:opacity-60"
            title="Fetch latest live GPS coordinates for all power units"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${syncingGps ? 'animate-spin' : ''}`} />
            <span>{syncingGps ? 'Syncing GPS...' : 'Sync Live GPS'}</span>
          </button>
          <button
            onClick={openAddDriverModal}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold text-xs hover:bg-slate-700 transition-colors"
          >
            <Users className="w-4 h-4 text-cyan-400" />
            <span>Enroll Driver</span>
          </button>
          <button
            onClick={openAddTruckModal}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors shadow-md shadow-amber-500/20 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Enroll Power Unit</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('trucks')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'trucks' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Power Units ({trucks.length})
        </button>
        <button
          onClick={() => setActiveTab('trailers')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'trailers' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Trailer Pool ({trailers.length})
        </button>
        <button
          onClick={() => setActiveTab('drivers')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'drivers' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Driver Roster ({drivers.length})
        </button>
        <button
          onClick={() => setActiveTab('maintenance')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'maintenance' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Preventive Maintenance ({maintenanceOrders.length})
        </button>
      </div>

      {/* Tab 1: Trucks */}
      {activeTab === 'trucks' &&
        (trucks.length === 0 ? (
          <div className="p-10 rounded-2xl bg-slate-900 border border-dashed border-slate-800 text-center space-y-3">
            <Truck className="w-10 h-10 text-amber-400 mx-auto opacity-80" />
            <h3 className="text-base font-bold text-white">No Power Units Enrolled</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Add your first Semi Tractor, Box Truck (12ft–26ft), or Hotshot unit. Unit numbers auto-sequence cleanly from HP-TRK-0001.
            </p>
            <button
              onClick={openAddTruckModal}
              className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
            >
              + Enroll First Power Unit
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {trucks.map((truck) => {
              const assignedDriver = drivers.find((d) => d.id === truck.assignedDriverId);
              const eqLabel = truck.equipmentType ? EQUIPMENT_LABELS[truck.equipmentType] || truck.equipmentType : 'Tractor';
              const truckWOs = maintenanceOrders.filter((m) => m.truckId === truck.id);
              const openWOs = truckWOs.filter((m) => m.status !== 'COMPLETED');

              return (
                <div
                  key={truck.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4 hover:border-slate-700 transition-all"
                >
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="px-2.5 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-amber-400 font-bold font-mono text-xs">
                        {truck.unitNumber}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white">
                          {truck.year} {truck.make} {truck.model}
                        </h4>
                        <div className="text-[11px] font-mono text-slate-400">
                          VIN: {truck.vin} · {eqLabel}
                          {truck.equipmentType === 'BOX_TRUCK' && truck.boxLengthFeet ? ` (${truck.boxLengthFeet}ft)` : ''}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded text-[10px] font-bold ${
                        truck.status === 'ACTIVE'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : truck.status === 'MAINTENANCE_DUE'
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-rose-500/20 text-rose-400'
                      }`}
                    >
                      {truck.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs font-mono bg-slate-950 p-3 rounded-xl border border-slate-800">
                    <div>
                      Plate: <span className="text-white font-bold">{truck.licensePlate || '—'} ({truck.state || '—'})</span>
                    </div>
                    <div>
                      Odometer: <span className="text-amber-400 font-bold">{truck.odometer.toLocaleString()} mi</span>
                    </div>
                    <div>
                      Clearance: <span className="text-slate-200 font-bold">{truck.specs.heightFeet}&apos;{truck.specs.heightInches}&quot;</span>
                    </div>
                    <div>
                      Max Weight: <span className="text-slate-200 font-bold">{truck.specs.grossWeightLbs.toLocaleString()} lbs</span>
                    </div>
                    <div>
                      Reg Exp: <span className="text-slate-200 font-bold">{truck.registrationExpiry || 'Not set'}</span>
                    </div>
                    <div>
                      Insurance Ref: <span className="text-slate-200 font-bold">{truck.insurancePolicyRef || 'Not set'}</span>
                    </div>
                    <div>
                      PM Orders: <span className={openWOs.length > 0 ? 'text-amber-400 font-bold' : 'text-slate-200'}>{openWOs.length} open / {truckWOs.length} total</span>
                    </div>
                    <div>
                      Assigned Driver: <span className="text-emerald-400 font-bold">{assignedDriver?.name || 'Unassigned'}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs pt-2">
                    {(() => {
                      const loc = truck.currentLocation;
                      const isConnected = Boolean(truck.gpsConnected && loc);
                      const updatedMs = loc?.lastUpdated ? Date.parse(loc.lastUpdated) : NaN;
                      const isStale = isConnected && Number.isFinite(updatedMs) && Date.now() - updatedMs > 90_000;
                      const formattedTime = Number.isFinite(updatedMs)
                        ? new Date(updatedMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                        : null;
                      return (
                        <div className="text-[11px] text-slate-400 font-mono flex flex-wrap items-center gap-1.5 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                              !isConnected
                                ? 'bg-slate-800 text-slate-500'
                                : isStale
                                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            }`}
                          >
                            {!isConnected ? 'OFFLINE' : isStale ? 'STALE' : 'LIVE'}
                          </span>
                          <b className={!isConnected ? 'text-slate-500' : isStale ? 'text-amber-300' : 'text-emerald-400'}>
                            {isConnected && loc
                              ? `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`
                              : 'GPS Disconnected'}
                          </b>
                          {isConnected && loc && (
                            <span className="text-slate-400">
                              · {loc.speedMph ?? 0} mph
                              {typeof loc.accuracyMeters === 'number' ? ` · ±${Math.round(loc.accuracyMeters)}m` : ''}
                              {formattedTime ? ` · ${formattedTime}` : ''}
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => openEditTruckModal(truck)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                        title="Edit Truck Specs"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteTruckId(truck.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/50 text-slate-400 hover:text-rose-300 transition-colors"
                        title="Remove Unit from Fleet"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}

      {/* Tab 2: Trailers */}
      {activeTab === 'trailers' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={openAddTrailerModal}
              className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
            >
              + Register Trailer
            </button>
          </div>

          {trailers.length === 0 ? (
            <div className="p-10 rounded-2xl bg-slate-900 border border-dashed border-slate-800 text-center space-y-2 text-xs text-slate-400">
              No trailers registered yet. Click &quot;+ Register Trailer&quot; to auto-assign HP-TRL-0001.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {trailers.map((tr) => {
                const hookedTruck = trucks.find((t) => t.id === tr.assignedTruckId);
                return (
                  <div key={tr.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-white text-sm font-mono">{tr.unitNumber}</span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] ${
                            tr.status === 'LOADED'
                              ? 'bg-amber-500/20 text-amber-400'
                              : tr.status === 'MAINTENANCE'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {tr.status}
                        </span>
                        <button
                          onClick={() => openEditTrailerModal(tr)}
                          className="text-slate-400 hover:text-white"
                          title="Edit Trailer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteTrailer(tr.id)}
                          className="text-slate-500 hover:text-rose-400"
                          title="Remove Trailer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="text-xs text-slate-300 font-mono">
                      <div>
                        Type: {tr.type.replace(/_/g, ' ')} ({tr.lengthFeet} ft)
                      </div>
                      <div>
                        Make: {tr.make} ({tr.year})
                      </div>
                      <div>
                        Plate: {tr.licensePlate || '—'} ({tr.state})
                      </div>
                      <div>
                        Hooked Unit: <span className="text-amber-400">{hookedTruck?.unitNumber || 'Dropped / Unassigned'}</span>
                      </div>
                      <div className="mt-1 text-slate-400">Location: {tr.currentLocation || 'Terminal Yard'}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Driver Roster */}
      {activeTab === 'drivers' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={openAddDriverModal}
              className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
            >
              + Enroll Driver
            </button>
          </div>
          {drivers.length === 0 ? (
            <div className="p-10 rounded-2xl bg-slate-900 border border-dashed border-slate-800 text-center space-y-2 text-xs text-slate-400">
              No drivers enrolled yet. Enroll your first driver to auto-assign HP-DRV-0001 and unlock HOS &amp; Dispatch assignment.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {drivers.map((drv) => (
                <div key={drv.id} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 shadow-lg">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-amber-400">
                        {drv.name[0]}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white">
                          {drv.name}{' '}
                          {drv.driverNumber && (
                            <span className="text-[10px] font-mono text-amber-400 ml-1">{drv.driverNumber}</span>
                          )}
                        </h4>
                        <span className="text-[11px] font-mono text-slate-400">
                          CDL-{drv.cdlState}: {drv.cdlNumber} (Class {drv.cdlClass})
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/20 text-blue-400">
                        {drv.currentDutyStatus.replace(/_/g, ' ')}
                      </span>
                      <button
                        onClick={() => openEditDriverModal(drv)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                        title="Edit Driver Profile"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                    <div>
                      Endorsements: <span className="text-white">{drv.endorsements.length ? drv.endorsements.join(', ') : 'None'}</span>
                    </div>
                    <div>
                      Phone: <span className="text-white">{drv.phone || '—'}</span>
                    </div>
                    <div>
                      Med Card Exp: <span className="text-emerald-400 font-bold">{drv.medCardExpiry}</span>
                    </div>
                    <div>
                      CDL Exp: <span className="text-slate-200">{drv.cdlExpiry}</span>
                    </div>
                    <div>
                      Pay Model:{' '}
                      <span className="text-amber-400 font-bold">
                        {drv.payType === 'PER_MILE' ? `$${drv.payRate}/mi` : drv.payType === 'HOURLY' ? `$${drv.payRate}/hr` : `${drv.payRate}% gross`}
                      </span>
                    </div>
                    <div>
                      Assigned Unit: <span className="text-white">{trucks.find((t) => t.id === drv.assignedTruckId)?.unitNumber || 'Unassigned'}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Preventive Maintenance Schedule */}
      {activeTab === 'maintenance' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white">Commercial Fleet PM Maintenance Intervals</h3>
              <p className="text-xs text-slate-400">DOT-compliant service scheduling tracked by unit odometer and vendor invoice cost.</p>
            </div>
            <button
              onClick={() => {
                setMaintTruckId(trucks[0]?.id || '');
                setShowMaintModal(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 flex items-center gap-1.5"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Create Work Order</span>
            </button>
          </div>

          {maintenanceOrders.length === 0 ? (
            <div className="p-8 rounded-xl bg-slate-950 border border-dashed border-slate-800 text-center text-xs text-slate-400">
              No preventive maintenance work orders logged yet.
            </div>
          ) : (
            <div className="space-y-3">
              {maintenanceOrders.map((m) => (
                <div
                  key={m.id}
                  className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      {m.workOrderNumber && (
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">{m.workOrderNumber}</span>
                      )}
                      <span className="font-bold text-amber-400 font-mono text-sm">{m.serviceType}</span>
                      <span className="text-white font-semibold">&middot; {m.description}</span>
                    </div>
                    <div className="text-slate-400 font-mono text-[11px] mt-1">
                      Power Unit: <b className="text-white">{trucks.find((t) => t.id === m.truckId)?.unitNumber || m.truckId}</b> &middot; Scheduled:{' '}
                      <b className="text-slate-200">{new Date(m.scheduledDate).toLocaleDateString()}</b> &middot; Vendor:{' '}
                      <b className="text-slate-200">{m.vendorName}</b>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="font-mono font-bold text-emerald-400 text-sm">${m.cost.toFixed(2)}</div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          m.status === 'COMPLETED' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <select
                      value={m.status}
                      onChange={(e) => updateMaintenanceStatus(m.id, e.target.value as MaintenanceWorkOrder['status'])}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white text-[11px]"
                    >
                      <option value="SCHEDULED">SCHEDULED</option>
                      <option value="IN_PROGRESS">IN PROGRESS</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="OVERDUE">OVERDUE</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Truck Modal */}
      {showTruckModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowTruckModal(false)} />
          <div className="relative w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">
              {editingTruck ? `Edit Power Unit: ${editingTruck.unitNumber}` : 'Enroll Commercial Power Unit'}
            </h3>
            <form onSubmit={handleTruckSubmit} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Unit Number (Auto if blank)</label>
                  <input
                    type="text"
                    placeholder="Auto: HP-TRK-0001"
                    value={unitNumber}
                    onChange={(e) => setUnitNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">VIN (17 Digits) *</label>
                  <input
                    type="text"
                    required
                    maxLength={17}
                    placeholder="1XKYD49X..."
                    value={vin}
                    onChange={(e) => setVin(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Equipment Type</label>
                  <select
                    value={equipmentType}
                    onChange={(e) => setEquipmentType(e.target.value as EquipmentType)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((eq) => (
                      <option key={eq} value={eq}>
                        {EQUIPMENT_LABELS[eq]}
                      </option>
                    ))}
                  </select>
                </div>
                {equipmentType === 'BOX_TRUCK' && (
                  <div>
                    <label className="block text-slate-400 mb-1">Box Length (Feet)</label>
                    <select
                      value={boxLengthFeet}
                      onChange={(e) => setBoxLengthFeet(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                    >
                      <option value={12}>12 ft Box</option>
                      <option value={16}>16 ft Box</option>
                      <option value={20}>20 ft Box</option>
                      <option value={24}>24 ft Box</option>
                      <option value={26}>26 ft Box (Non-CDL Max)</option>
                      <option value={28}>28 ft Custom</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">Make</label>
                  <select
                    value={make}
                    onChange={(e) => setMake(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="Freightliner">Freightliner</option>
                    <option value="Peterbilt">Peterbilt</option>
                    <option value="Kenworth">Kenworth</option>
                    <option value="Volvo">Volvo</option>
                    <option value="International">International</option>
                    <option value="Hino">Hino</option>
                    <option value="Isuzu">Isuzu</option>
                    <option value="Ford">Ford</option>
                    <option value="RAM">RAM</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Model</label>
                  <input
                    type="text"
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Year</label>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-slate-400 mb-1">License Plate</label>
                  <input
                    type="text"
                    value={plate}
                    onChange={(e) => setPlate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">State</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={state}
                    onChange={(e) => setState(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Current Odometer (Miles)</label>
                <input
                  type="number"
                  value={odometer}
                  onChange={(e) => setOdometer(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                />
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-2">
                <div className="font-bold text-amber-400">Physical Dimensions for GPS Routing</div>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="block text-slate-400 mb-1">Height (Ft)</label>
                    <input
                      type="number"
                      value={heightFeet}
                      onChange={(e) => setHeightFeet(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Inches</label>
                    <input
                      type="number"
                      value={heightInches}
                      onChange={(e) => setHeightInches(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Max Weight</label>
                    <input
                      type="number"
                      value={weightLbs}
                      onChange={(e) => setWeightLbs(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Axles</label>
                    <input
                      type="number"
                      value={axles}
                      onChange={(e) => setAxles(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Registration Expiry</label>
                  <input
                    type="date"
                    value={registrationExpiry}
                    onChange={(e) => setRegistrationExpiry(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Insurance Policy Ref</label>
                  <input
                    type="text"
                    value={insurancePolicyRef}
                    onChange={(e) => setInsurancePolicyRef(e.target.value)}
                    placeholder="POL-AUTO-2025"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Assign Primary Driver</label>
                <select
                  value={assignedDriverId}
                  onChange={(e) => setAssignedDriverId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="">-- No Driver Assigned --</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setShowTruckModal(false)} className="px-4 py-2 rounded bg-slate-800 text-slate-300">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">
                  Save Power Unit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Trailer Modal */}
      {showTrailerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowTrailerModal(false)} />
          <div className="relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">
              {editingTrailer ? `Edit Trailer: ${editingTrailer.unitNumber}` : 'Register Trailer'}
            </h3>
            <form onSubmit={handleTrailerSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Trailer Unit Number (Auto if blank)</label>
                <input
                  type="text"
                  placeholder="Auto: HP-TRL-0001"
                  value={trailerUnit}
                  onChange={(e) => setTrailerUnit(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Equipment Type</label>
                  <select
                    value={trailerType}
                    onChange={(e) => setTrailerType(e.target.value as EquipmentType)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="53_DRY_VAN">53&apos; Dry Van</option>
                    <option value="53_REEFER">53&apos; Reefer</option>
                    <option value="FLATBED">Flatbed</option>
                    <option value="STEP_DECK">Step Deck</option>
                    <option value="HOTSHOT">Hotshot Gooseneck</option>
                    <option value="TANKER">Tanker</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Length (ft)</label>
                  <input
                    type="number"
                    value={trailerLength}
                    onChange={(e) => setTrailerLength(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Trailer Manufacturer</label>
                  <input
                    type="text"
                    value={trailerMake}
                    onChange={(e) => setTrailerMake(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Year</label>
                  <input
                    type="number"
                    value={trailerYear}
                    onChange={(e) => setTrailerYear(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-slate-400 mb-1">License Plate</label>
                  <input
                    type="text"
                    value={trailerPlate}
                    onChange={(e) => setTrailerPlate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">State</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={trailerState}
                    onChange={(e) => setTrailerState(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Trailer Status</label>
                  <select
                    value={trailerStatus}
                    onChange={(e) => setTrailerStatus(e.target.value as TrailerAsset['status'])}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="EMPTY">EMPTY</option>
                    <option value="LOADED">LOADED</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Hooked Power Unit</label>
                  <select
                    value={trailerAssignedTruckId}
                    onChange={(e) => setTrailerAssignedTruckId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="">-- Dropped / None --</option>
                    {trucks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.unitNumber}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <LocationSearchPicker
                label="Current Yard / City Location"
                compact
                showFacilityInput={false}
                apiKey={cmsConfig.googleMapsApiKey}
                value={trailerLoc}
                onChange={setTrailerLoc}
                placeholder="Search yard address, city, ZIP, or drop lot..."
              />

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setShowTrailerModal(false)} className="px-4 py-2 rounded bg-slate-800 text-slate-300">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">
                  {editingTrailer ? 'Save Trailer Changes' : 'Save Trailer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Enroll / Edit Driver Modal */}
      {showDriverModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowDriverModal(false)} />
          <div className="relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">
              {editingDriver ? `Edit Driver: ${editingDriver.name}` : 'Enroll Driver (Auto ID: HP-DRV-0001+)'}
            </h3>
            <form onSubmit={handleDriverSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Driver Full Name *</label>
                <input
                  type="text"
                  required
                  value={drvName}
                  onChange={(e) => setDrvName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Email</label>
                  <input
                    type="email"
                    value={drvEmail}
                    onChange={(e) => setDrvEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Phone</label>
                  <input
                    type="text"
                    value={drvPhone}
                    onChange={(e) => setDrvPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">CDL / License #</label>
                  <input
                    type="text"
                    value={drvCdl}
                    onChange={(e) => setDrvCdl(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">State</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={drvCdlState}
                    onChange={(e) => setDrvCdlState(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Class</label>
                  <select
                    value={drvCdlClass}
                    onChange={(e) => setDrvCdlClass(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="A">Class A</option>
                    <option value="B">Class B</option>
                    <option value="C">Class C</option>
                    <option value="NON_CDL">Non-CDL (Box &lt;26k)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Med Card Expiry</label>
                  <input
                    type="date"
                    value={drvMedExpiry}
                    onChange={(e) => setDrvMedExpiry(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">CDL Expiry</label>
                  <input
                    type="date"
                    value={drvCdlExpiry}
                    onChange={(e) => setDrvCdlExpiry(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Assigned Power Unit</label>
                  <select
                    value={drvAssignedTruckId}
                    onChange={(e) => setDrvAssignedTruckId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="">-- Unassigned --</option>
                    {trucks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.unitNumber}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Duty Status</label>
                  <select
                    value={drvDutyStatus}
                    onChange={(e) => setDrvDutyStatus(e.target.value as DriverProfile['currentDutyStatus'])}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="OFF_DUTY">OFF DUTY</option>
                    <option value="SLEEPER_BERTH">SLEEPER BERTH</option>
                    <option value="DRIVING">DRIVING</option>
                    <option value="ON_DUTY_NOT_DRIVING">ON DUTY</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Pay Type</label>
                  <select
                    value={drvPayType}
                    onChange={(e) => setDrvPayType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="PER_MILE">Per Mile ($/mi)</option>
                    <option value="PERCENTAGE">% of Load Gross</option>
                    <option value="HOURLY">Hourly ($/hr)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Pay Rate</label>
                  <input
                    type="number"
                    step="0.01"
                    value={drvPayRate}
                    onChange={(e) => setDrvPayRate(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>
              <LocationSearchPicker
                label="Driver Home Terminal / Domicile"
                compact
                showFacilityInput={false}
                apiKey={cmsConfig.googleMapsApiKey}
                value={drvTerminalLoc}
                onChange={setDrvTerminalLoc}
                placeholder="Search terminal city, address, or ZIP..."
              />

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setShowDriverModal(false)} className="px-4 py-2 rounded bg-slate-800 text-slate-300">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">
                  {editingDriver ? 'Save Driver Changes' : 'Enroll Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Maintenance Work Order Modal */}
      {showMaintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowMaintModal(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">Create Maintenance Work Order</h3>
            <form onSubmit={handleMaintSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Power Unit *</label>
                <select
                  value={maintTruckId}
                  onChange={(e) => setMaintTruckId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="">-- Select Truck --</option>
                  {trucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.unitNumber} - {t.make} {t.model}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Service Type</label>
                  <select
                    value={maintType}
                    onChange={(e) => setMaintType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="PM_A">PM-A Inspection / Oil</option>
                    <option value="PM_B">PM-B Full Service</option>
                    <option value="PM_C">PM-C Annual Overhaul</option>
                    <option value="TIRES">Tires &amp; Alignment</option>
                    <option value="BRAKES">Brakes &amp; Air</option>
                    <option value="ANNUAL_DOT">Annual DOT Inspection</option>
                    <option value="ENGINE">Engine / Aftertreatment</option>
                    <option value="HVAC">HVAC / Reefer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Scheduled Date</label>
                  <input
                    type="date"
                    value={maintDate}
                    onChange={(e) => setMaintDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Description *</label>
                <input
                  type="text"
                  required
                  value={maintDesc}
                  onChange={(e) => setMaintDesc(e.target.value)}
                  placeholder="e.g. 25,000 mi PM oil & filter service"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Vendor / Shop</label>
                  <input
                    type="text"
                    value={maintVendor}
                    onChange={(e) => setMaintVendor(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Estimated Cost ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={maintCost}
                    onChange={(e) => setMaintCost(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setShowMaintModal(false)} className="px-4 py-2 rounded bg-slate-800 text-slate-300">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">
                  Create Work Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmationModal
        isOpen={Boolean(deleteTruckId)}
        title="Remove Power Unit from Fleet"
        message="Are you sure you want to retire this truck from the active fleet inventory? Historical maintenance and fuel records will be preserved."
        confirmLabel="Yes, Retire Unit"
        onConfirm={() => {
          if (deleteTruckId) {
            deleteTruck(deleteTruckId);
            setDeleteTruckId(null);
          }
        }}
        onCancel={() => setDeleteTruckId(null)}
      />
    </div>
  );
};
