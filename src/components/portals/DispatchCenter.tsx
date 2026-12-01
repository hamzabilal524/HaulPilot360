import React, { useState, useEffect } from 'react';
import { useTrucking } from '../../context/TruckingContext';
import { Load, LoadStatus, EquipmentType, TruckDocument, LoadStop } from '../../types/trucking';
import { TruckMap } from '../map/TruckMap';
import { LocationSearchPicker, SelectedLocationValue } from '../map/LocationSearchPicker';
import { ConfirmationModal } from '../common/ConfirmationModal';
import {
  Plus,
  Search,
  AlertTriangle,
  UserCheck,
  Send,
  Trash2,
  ArrowRight,
  Upload,
  FileText,
  Download,
  ExternalLink,
  MapPin,
  Edit2,
  Archive,
  ArchiveRestore,
  ArrowUp,
  ArrowDown,
  Route as RouteIcon,
  Loader2,
  X,
  DollarSign,
} from 'lucide-react';

const EMPTY_STOP_LOCATION: SelectedLocationValue = {
  facilityName: '',
  address: '',
  city: '',
  state: '',
  zip: '',
  lat: 0,
  lng: 0,
};

function estimateRoadMiles(a: SelectedLocationValue, b: SelectedLocationValue): number {
  if (!a.lat || !a.lng || !b.lat || !b.lng) return 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.8; // Earth radius in miles
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLon * sinDLon;
  const straightMiles = 2 * R * Math.asin(Math.sqrt(h));
  return Math.max(1, Math.round(straightMiles * 1.15));
}

export const DispatchCenter: React.FC = () => {
  const {
    loads,
    addLoad,
    updateLoad,
    updateLoadStatus,
    assignLoad,
    deleteLoad,
    drivers,
    trucks,
    trailers,
    documents,
    addDocument,
    messages,
    sendMessage,
    carrierMembers,
    dispatcherCommissions,
    calculateDirections,
    cmsConfig,
    showToast,
  } = useTrucking();

  const [activeTab, setActiveTab] = useState<'board' | 'map' | 'messaging'>('board');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // New Load Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [brokerName, setBrokerName] = useState('');
  const [brokerPhone, setBrokerPhone] = useState('');
  const [rate, setRate] = useState(0);
  const [miles, setMiles] = useState(0);
  const [commodity, setCommodity] = useState('');
  const [weightLbs, setWeightLbs] = useState(0);
  const [equipmentType, setEquipmentType] = useState<EquipmentType>('53_DRY_VAN');
  const [boxLengthFeet, setBoxLengthFeet] = useState<number>(26);
  const [pickupLoc, setPickupLoc] = useState<SelectedLocationValue>(EMPTY_STOP_LOCATION);
  const [deliveryLoc, setDeliveryLoc] = useState<SelectedLocationValue>(EMPTY_STOP_LOCATION);
  const [specialNotes, setSpecialNotes] = useState('');
  const [createDispatcherId, setCreateDispatcherId] = useState('');
  const [createCommissionPct, setCreateCommissionPct] = useState(8);

  // Edit Load Modal state
  const [editingLoad, setEditingLoad] = useState<Load | null>(null);
  const [editBrokerName, setEditBrokerName] = useState('');
  const [editBrokerPhone, setEditBrokerPhone] = useState('');
  const [editRate, setEditRate] = useState(0);
  const [editMiles, setEditMiles] = useState(0);
  const [editCommodity, setEditCommodity] = useState('');
  const [editWeightLbs, setEditWeightLbs] = useState(0);
  const [editEquipmentType, setEditEquipmentType] = useState<EquipmentType>('53_DRY_VAN');
  const [editBoxLengthFeet, setEditBoxLengthFeet] = useState<number>(26);
  const [editStatus, setEditStatus] = useState<LoadStatus>('AVAILABLE');
  const [editDispatcherId, setEditDispatcherId] = useState('');
  const [editDispatcherName, setEditDispatcherName] = useState('');
  const [editCommissionPct, setEditCommissionPct] = useState(8);
  const [editSpecialNotes, setEditSpecialNotes] = useState('');
  const [editStops, setEditStops] = useState<LoadStop[]>([]);
  const [editRouteDistanceMeters, setEditRouteDistanceMeters] = useState<number | undefined>(undefined);
  const [editRouteDurationSec, setEditRouteDurationSec] = useState<number | undefined>(undefined);
  const [editRoutePolyline, setEditRoutePolyline] = useState<string | undefined>(undefined);
  const [calcRouteLoading, setCalcRouteLoading] = useState(false);

  // Auto-estimate corridor miles when both pickup and delivery coordinates are resolved and miles is 0
  useEffect(() => {
    if (miles === 0 && pickupLoc.lat !== 0 && deliveryLoc.lat !== 0) {
      const est = estimateRoadMiles(pickupLoc, deliveryLoc);
      if (est > 0) setMiles(est);
    }
  }, [pickupLoc, deliveryLoc, miles]);

  // Assign Modal state
  const [assignLoadTarget, setAssignLoadTarget] = useState<Load | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [selectedTruckId, setSelectedTruckId] = useState<string>('');
  const [selectedTrailerId, setSelectedTrailerId] = useState<string>('');

  // Delete confirmation
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Dispatch message form
  const [dispatchRecipientId, setDispatchRecipientId] = useState(drivers[0]?.id || '');
  const [dispatchMsgText, setDispatchMsgText] = useState('');

  useEffect(() => {
    if (!dispatchRecipientId && drivers[0]?.id) {
      setDispatchRecipientId(drivers[0].id);
    }
  }, [drivers, dispatchRecipientId]);

  const openEditLoadModal = (ld: Load) => {
    setEditingLoad(ld);
    setEditBrokerName(ld.brokerOrShipper);
    setEditBrokerPhone(ld.brokerPhone || '');
    setEditRate(ld.rate);
    setEditMiles(ld.miles);
    setEditCommodity(ld.commodity);
    setEditWeightLbs(ld.weightLbs);
    setEditEquipmentType(ld.equipmentType);
    setEditBoxLengthFeet(ld.boxLengthFeet || 26);
    setEditStatus(ld.status);
    setEditDispatcherId(ld.dispatcherId || '');
    setEditDispatcherName(ld.dispatcherName || '');
    setEditCommissionPct(ld.commissionRatePercent ?? 8);
    setEditSpecialNotes(ld.specialInstructions || '');
    setEditStops(ld.stops.length ? ld.stops.map((s) => ({ ...s })) : []);
    setEditRouteDistanceMeters(ld.routeDistanceMeters);
    setEditRouteDurationSec(ld.routeDurationSec);
    setEditRoutePolyline(ld.routePolyline);
  };

  // Filter loads
  const filteredLoads = loads.filter((l) => {
    if (!showArchived && l.archived) return false;
    if (showArchived && !l.archived && statusFilter === 'ARCHIVED_ONLY') return false;
    const matchesStatus = statusFilter === 'ALL' || statusFilter === 'ARCHIVED_ONLY' || l.status === statusFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      l.loadNumber.toLowerCase().includes(q) ||
      l.brokerOrShipper.toLowerCase().includes(q) ||
      l.commodity.toLowerCase().includes(q) ||
      (l.dispatcherName || '').toLowerCase().includes(q) ||
      l.stops.some(
        (s) =>
          s.city.toLowerCase().includes(q) ||
          s.state.toLowerCase().includes(q) ||
          (s.address || '').toLowerCase().includes(q)
      );
    return matchesStatus && matchesSearch;
  });

  const handleCreateLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !brokerName.trim() ||
      !commodity.trim() ||
      !pickupLoc.city.trim() ||
      !pickupLoc.state.trim() ||
      !deliveryLoc.city.trim() ||
      !deliveryLoc.state.trim()
    ) {
      showToast(
        'ERROR',
        'Required Fields Missing',
        'Please fill in broker, commodity, and full pickup & delivery city/state details.'
      );
      return;
    }

    const matchedDisp = carrierMembers.find((m) => m.id === createDispatcherId);

    const ok = await addLoad({
      brokerOrShipper: brokerName.trim(),
      brokerPhone: brokerPhone.trim(),
      rate: Number(rate),
      miles: Number(miles),
      commodity: commodity.trim(),
      weightLbs: Number(weightLbs),
      equipmentType,
      boxLengthFeet: equipmentType === 'BOX_TRUCK' ? Number(boxLengthFeet) : undefined,
      status: 'AVAILABLE',
      dispatcherId: matchedDisp?.id || undefined,
      dispatcherName: matchedDisp?.name || undefined,
      commissionRatePercent: Number(createCommissionPct || 8),
      stops: [
        {
          id: 'stp-' + Date.now() + '-1',
          type: 'PICKUP',
          facilityName: pickupLoc.facilityName?.trim() || `${pickupLoc.city.trim()} Shipper`,
          address: pickupLoc.address.trim(),
          city: pickupLoc.city.trim(),
          state: pickupLoc.state.trim().toUpperCase(),
          zip: pickupLoc.zip.trim(),
          lat: Number(pickupLoc.lat || 0),
          lng: Number(pickupLoc.lng || 0),
          scheduledTime: new Date().toISOString(),
        },
        {
          id: 'stp-' + Date.now() + '-2',
          type: 'DELIVERY',
          facilityName: deliveryLoc.facilityName?.trim() || `${deliveryLoc.city.trim()} Receiver`,
          address: deliveryLoc.address.trim(),
          city: deliveryLoc.city.trim(),
          state: deliveryLoc.state.trim().toUpperCase(),
          zip: deliveryLoc.zip.trim(),
          lat: Number(deliveryLoc.lat || 0),
          lng: Number(deliveryLoc.lng || 0),
          scheduledTime: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        },
      ],
      referenceNumbers: {},
      specialInstructions: specialNotes.trim(),
      documents: {},
    });
    if (!ok) return;

    setShowCreateModal(false);
    setBrokerName('');
    setBrokerPhone('');
    setCommodity('');
    setPickupLoc(EMPTY_STOP_LOCATION);
    setDeliveryLoc(EMPTY_STOP_LOCATION);
    setSpecialNotes('');
    setRate(0);
    setMiles(0);
    setWeightLbs(0);
    setCreateDispatcherId('');
  };

  const handleCalculateEditLoadRoute = async () => {
    if (editStops.length < 2) {
      showToast('ERROR', 'Stops Required', 'At least 2 stops are required to calculate route distance.');
      return;
    }
    const toPoint = (s: LoadStop) => {
      if (s.lat && s.lng && (s.lat !== 0 || s.lng !== 0)) return { lat: s.lat, lng: s.lng };
      return { address: [s.address, s.city, s.state, s.zip].filter(Boolean).join(', ') };
    };
    setCalcRouteLoading(true);
    try {
      const res = await calculateDirections({
        origin: toPoint(editStops[0]),
        destination: toPoint(editStops[editStops.length - 1]),
        intermediates: editStops.slice(1, -1).map(toPoint),
      });
      setEditMiles(Math.round(res.distanceMiles));
      setEditRouteDistanceMeters(res.distanceMeters);
      setEditRouteDurationSec(res.durationSeconds);
      setEditRoutePolyline(res.encodedPolyline);
      showToast('SUCCESS', 'Route Calculated', `${res.distanceMiles} mi · ${res.durationText}`);
    } catch (err) {
      showToast('ERROR', 'Route Lookup Failed', err instanceof Error ? err.message : 'Unable to reach Google Routes API.');
    } finally {
      setCalcRouteLoading(false);
    }
  };

  const handleSaveEditLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLoad) return;
    const matchedDisp = carrierMembers.find((m) => m.id === editDispatcherId);
    const ok = await updateLoad({
      id: editingLoad.id,
      loadNumber: editingLoad.loadNumber,
      brokerOrShipper: editBrokerName.trim(),
      brokerPhone: editBrokerPhone.trim(),
      rate: Number(editRate),
      miles: Number(editMiles),
      commodity: editCommodity.trim(),
      weightLbs: Number(editWeightLbs),
      equipmentType: editEquipmentType,
      boxLengthFeet: editEquipmentType === 'BOX_TRUCK' ? Number(editBoxLengthFeet) : undefined,
      status: editStatus,
      dispatcherId: editDispatcherId || undefined,
      dispatcherName: (matchedDisp?.name || editDispatcherName).trim() || undefined,
      commissionRatePercent: Number(editCommissionPct || 0),
      specialInstructions: editSpecialNotes.trim(),
      stops: editStops,
      routeDistanceMeters: editRouteDistanceMeters,
      routeDurationSec: editRouteDurationSec,
      routePolyline: editRoutePolyline,
    });
    if (ok) setEditingLoad(null);
  };

  const handleConfirmAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignLoadTarget) return;
    const ok = await assignLoad(
      assignLoadTarget.id,
      selectedDriverId || undefined,
      selectedTruckId || undefined,
      selectedTrailerId || undefined
    );
    if (!ok) return;
    setAssignLoadTarget(null);
  };

  const handleUploadLoadDocument = (
    load: Load,
    category: TruckDocument['category'],
    inputEl: HTMLInputElement
  ) => {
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
      await addDocument({
        title: `${load.loadNumber} - ${category.replace(/_/g, ' ')}`,
        category,
        issuedDate: new Date().toISOString().split('T')[0],
        expirationDate: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
        entityId: load.id,
        entityType: 'LOAD',
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileBase64: base64,
        verified: true,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSendDispatchBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchMsgText.trim() || !dispatchRecipientId) {
      showToast('ERROR', 'Recipient Required', 'Select an enrolled driver and enter a directive.');
      return;
    }
    const ok = await sendMessage(dispatchMsgText.trim(), dispatchRecipientId);
    if (ok) setDispatchMsgText('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div>
          <span className="text-[10px] uppercase font-mono tracking-wider text-amber-400">Fleet Operations &amp; Logistics</span>
          <h2 className="text-xl font-extrabold text-white mt-0.5">Central Dispatch Command</h2>
          <p className="text-xs text-slate-400 mt-1">
            Sequential load orders (HP-LD-0001+), crew assignment, BOL/POD uploads, and driver telematics.
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors shadow-md shadow-amber-500/20 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Freight Load</span>
        </button>
      </div>

      {/* Sub Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('board')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'board' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Dispatch Board ({loads.length})
        </button>
        <button
          onClick={() => setActiveTab('map')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'map' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Live Fleet &amp; Route Radar
        </button>
        <button
          onClick={() => setActiveTab('messaging')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'messaging' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Driver Telematics Channel ({messages.length})
        </button>
      </div>

      {/* Tab 1: Dispatch Board */}
      {activeTab === 'board' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-xl p-3 shadow-md">
            <div className="relative flex-1 w-full sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search load, broker, city..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
              {['ALL', 'AVAILABLE', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'DOCS_PENDING', 'COMPLETED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    statusFilter === st
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {st.replace(/_/g, ' ')}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowArchived((a) => !a)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border flex items-center gap-1 transition-colors ${
                  showArchived
                    ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Archive className="w-3 h-3" />
                <span>{showArchived ? 'Showing Archived' : 'Archived'}</span>
              </button>
            </div>
          </div>

          {dispatcherCommissions.length > 0 && (
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 font-bold text-white">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                <span>Dispatcher Commissions (Live Load Ledger)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {dispatcherCommissions.map((dc) => (
                  <span
                    key={dc.id}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-300"
                  >
                    <strong className="text-white">{dc.dispatcherName}</strong>: {dc.loadCount} load(s) &middot; $
                    {dc.grossRevenue.toLocaleString()} gross &rarr;{' '}
                    <span className="text-emerald-400 font-bold">
                      ${dc.totalCommission.toFixed(2)} ({dc.commissionRatePercent}%)
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {filteredLoads.length === 0 ? (
            <div className="p-10 rounded-2xl bg-slate-900 border border-dashed border-slate-800 text-center space-y-3">
              <p className="text-sm font-bold text-white">No Freight Loads Found</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Create your first freight order to auto-assign sequential tracking number HP-LD-0001 and dispatch a driver.
              </p>
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
              >
                + Create First Load
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredLoads.map((load) => {
                const assignedDriver = drivers.find((d) => d.id === load.assignedDriverId);
                const assignedTruck = trucks.find((t) => t.id === load.assignedTruckId);
                const loadDocs = documents.filter((d) => d.entityType === 'LOAD' && d.entityId === load.id);

                return (
                  <div
                    key={load.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl hover:border-slate-700 transition-all space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-sm font-extrabold text-amber-400 font-mono">{load.loadNumber}</span>
                        {load.dispatchNumber && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
                            {load.dispatchNumber}
                          </span>
                        )}
                        <span className="text-xs font-bold text-white">{load.commodity}</span>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {load.equipmentType.replace(/_/g, ' ')}
                          {load.equipmentType === 'BOX_TRUCK' && load.boxLengthFeet ? ` (${load.boxLengthFeet}ft)` : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded text-[11px] font-bold ${
                            load.status === 'IN_TRANSIT'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : load.status === 'DISPATCHED'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                              : load.status === 'COMPLETED' || load.status === 'DELIVERED'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {load.status.replace(/_/g, ' ')}
                        </span>

                        <select
                          value={load.status}
                          onChange={(e) => updateLoadStatus(load.id, e.target.value as LoadStatus)}
                          className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none"
                        >
                          <option value="AVAILABLE">AVAILABLE</option>
                          <option value="DISPATCHED">DISPATCHED</option>
                          <option value="AT_PICKUP">AT PICKUP</option>
                          <option value="LOADED">LOADED</option>
                          <option value="IN_TRANSIT">IN TRANSIT</option>
                          <option value="AT_DELIVERY">AT DELIVERY</option>
                          <option value="DELIVERED">DELIVERED</option>
                          <option value="DOCS_PENDING">DOCS PENDING</option>
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div className="space-y-1">
                        <div className="text-[10px] font-mono uppercase text-slate-400">
                          CORRIDOR ROUTE ({load.stops.length} STOPS)
                        </div>
                        <div className="font-bold text-white flex flex-wrap items-center gap-1.5">
                          <span>
                            {load.stops[0]?.city || '—'}, {load.stops[0]?.state || ''}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
                          <span>
                            {load.stops[load.stops.length - 1]?.city || '—'},{' '}
                            {load.stops[load.stops.length - 1]?.state || ''}
                          </span>
                          {load.stops.length > 2 && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono">
                              +{load.stops.length - 2} stop(s)
                            </span>
                          )}
                        </div>
                        {(load.stops[0]?.address || load.stops[load.stops.length - 1]?.address) && (
                          <div className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
                            <span className="truncate">
                              {load.stops[0]?.address || `${load.stops[0]?.city}, ${load.stops[0]?.state}`} &rarr;{' '}
                              {load.stops[load.stops.length - 1]?.address ||
                                `${load.stops[load.stops.length - 1]?.city}, ${load.stops[load.stops.length - 1]?.state}`}
                            </span>
                          </div>
                        )}
                        <div className="text-slate-400 text-[11px] font-mono flex flex-wrap items-center gap-2">
                          <span>
                            Distance: <b className="text-slate-200">{load.miles} mi</b>
                            {load.routeDurationSec ? ` (~${Math.round(load.routeDurationSec / 60)}m)` : ''} &middot; Weight:{' '}
                            <b className="text-slate-200">{load.weightLbs.toLocaleString()} lbs</b>
                          </span>
                          {load.stops[0]?.city && load.stops[load.stops.length - 1]?.city && (
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
                                load.stops[0].lat && load.stops[0].lng
                                  ? `${load.stops[0].lat},${load.stops[0].lng}`
                                  : `${load.stops[0].address ? `${load.stops[0].address}, ` : ''}${load.stops[0].city}, ${load.stops[0].state}`
                              )}&destination=${encodeURIComponent(
                                load.stops[load.stops.length - 1].lat && load.stops[load.stops.length - 1].lng
                                  ? `${load.stops[load.stops.length - 1].lat},${load.stops[load.stops.length - 1].lng}`
                                  : `${load.stops[load.stops.length - 1].address ? `${load.stops[load.stops.length - 1].address}, ` : ''}${load.stops[load.stops.length - 1].city}, ${load.stops[load.stops.length - 1].state}`
                              )}&travelmode=driving`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-amber-400 hover:underline font-sans font-semibold"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Open Route</span>
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1 font-mono">
                        <div className="text-[10px] uppercase text-slate-400 font-sans">BROKER / RATE</div>
                        <div className="font-bold text-white">{load.brokerOrShipper}</div>
                        <div className="text-[11px]">
                          Rate: <b className="text-emerald-400">${load.rate.toLocaleString()}</b>{' '}
                          {load.miles > 0 ? `($${(load.rate / load.miles).toFixed(2)}/mi)` : ''}
                        </div>
                        {load.dispatcherName && (
                          <div className="text-[10px] text-slate-400">
                            Disp: <span className="text-amber-300">{load.dispatcherName}</span> ({load.commissionRatePercent ?? 8}%)
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="text-[10px] font-mono uppercase text-slate-400">ASSIGNED CREW &amp; POWER</div>
                        {assignedDriver ? (
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{assignedDriver.name}</span>
                            <span className="text-[10px] font-mono text-slate-400">({assignedTruck?.unitNumber || 'No Truck'})</span>
                          </div>
                        ) : (
                          <div className="text-amber-400 font-bold flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" /> Unassigned
                          </div>
                        )}
                        <div className="text-[11px] text-slate-400 font-mono">
                          Driver Status: {assignedDriver?.currentDutyStatus.replace(/_/g, ' ') || 'None'}
                        </div>
                      </div>
                    </div>

                    {/* Load Documents */}
                    {loadDocs.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800/50">
                        {loadDocs.map((doc) => (
                          <a
                            key={doc.id}
                            href={doc.fileUrl || `/api/documents/${doc.id}/file`}
                            download={doc.fileName || `${doc.title}.pdf`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-slate-200 hover:border-amber-400"
                          >
                            <FileText className="w-3 h-3 text-amber-400" />
                            <span>{doc.category.replace(/_/g, ' ')}</span>
                            <Download className="w-3 h-3 text-slate-400" />
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Action Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/60 text-xs">
                      <div className="text-[11px] text-slate-400 font-mono">
                        Created: {new Date(load.createdDate).toLocaleDateString()}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 hover:border-amber-400 text-slate-300 font-semibold cursor-pointer flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Upload BOL/POD</span>
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) => handleUploadLoadDocument(load, 'BOL', e.currentTarget)}
                          />
                        </label>

                        <button
                          onClick={() => {
                            setAssignLoadTarget(load);
                            setSelectedDriverId(load.assignedDriverId || '');
                            setSelectedTruckId(load.assignedTruckId || '');
                            setSelectedTrailerId(load.assignedTrailerId || '');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold transition-colors flex items-center gap-1.5"
                        >
                          <UserCheck className="w-3.5 h-3.5 text-amber-400" />
                          <span>Assign Driver &amp; Truck</span>
                        </button>

                        <button
                          onClick={() => openEditLoadModal(load)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold transition-colors flex items-center gap-1"
                          title="Edit Load, Stops & Commission"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-amber-400" />
                          <span>Edit</span>
                        </button>

                        <button
                          onClick={() => updateLoad({ id: load.id, loadNumber: load.loadNumber, archived: !load.archived })}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-900/40 text-slate-400 hover:text-indigo-300 transition-colors"
                          title={load.archived ? 'Restore Archived Load' : 'Archive Load'}
                        >
                          {load.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                        </button>

                        <button
                          onClick={() => setDeleteTargetId(load.id)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/50 text-slate-400 hover:text-rose-300 transition-colors"
                          title="Delete Freight Order"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Map Telematics */}
      {activeTab === 'map' && (
        <div className="w-full">
          <TruckMap />
        </div>
      )}

      {/* Tab 3: Dispatch Messaging */}
      {activeTab === 'messaging' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <h3 className="text-sm font-bold text-white">Direct Dispatch Broadcast Channel</h3>
          <p className="text-xs text-slate-400">Transmit route directives, appointment updates, or gate codes directly to drivers.</p>

          {messages.length > 0 && (
            <div className="space-y-2 max-h-72 overflow-y-auto p-3 rounded-xl bg-slate-950 border border-slate-800">
              {messages.map((m) => (
                <div key={m.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
                  <div className="flex justify-between text-[10px] font-mono text-slate-400">
                    <span>
                      {m.senderName} ({m.senderRole})
                    </span>
                    <span>{new Date(m.timestamp).toLocaleString()}</span>
                  </div>
                  <div className="text-slate-100 mt-1">{m.content}</div>
                </div>
              ))}
            </div>
          )}

          {drivers.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
              Enroll at least one driver in Fleet Management before sending dispatch broadcasts.
            </div>
          ) : (
            <form onSubmit={handleSendDispatchBroadcast} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Select Driver</label>
                <select
                  value={dispatchRecipientId}
                  onChange={(e) => setDispatchRecipientId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.role.replace(/_/g, ' ')}) - {d.currentDutyStatus.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Message Directive</label>
                <textarea
                  rows={3}
                  required
                  value={dispatchMsgText}
                  onChange={(e) => setDispatchMsgText(e.target.value)}
                  placeholder="Enter delivery appointment, gate code, or safety instruction..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition-colors flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>Send Dispatch Message</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Create Load Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowCreateModal(false)} />
          <div className="relative w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">
              Create Freight Load (Auto ID: HP-LD-0001+)
            </h3>
            <form onSubmit={handleCreateLoad} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Broker / Shipper Name *</label>
                  <input
                    type="text"
                    required
                    value={brokerName}
                    onChange={(e) => setBrokerName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Broker Phone</label>
                  <input
                    type="text"
                    value={brokerPhone}
                    onChange={(e) => setBrokerPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Agreed Rate ($) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={rate}
                    onChange={(e) => setRate(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Trip Miles *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={miles}
                    onChange={(e) => setMiles(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Equipment Type</label>
                  <select
                    value={equipmentType}
                    onChange={(e) => setEquipmentType(e.target.value as EquipmentType)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="BOX_TRUCK">Box Truck (12&apos;-26&apos;)</option>
                    <option value="HOTSHOT">Hotshot</option>
                    <option value="53_DRY_VAN">53&apos; Dry Van</option>
                    <option value="53_REEFER">53&apos; Reefer</option>
                    <option value="FLATBED">Flatbed</option>
                    <option value="STEP_DECK">Step Deck</option>
                    <option value="POWER_ONLY">Power Only</option>
                    <option value="TANKER">Tanker</option>
                  </select>
                </div>
              </div>

              {equipmentType === 'BOX_TRUCK' && (
                <div>
                  <label className="block text-slate-400 mb-1">Required Box Length (ft)</label>
                  <select
                    value={boxLengthFeet}
                    onChange={(e) => setBoxLengthFeet(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  >
                    <option value={12}>12 ft</option>
                    <option value={16}>16 ft</option>
                    <option value={20}>20 ft</option>
                    <option value={24}>24 ft</option>
                    <option value={26}>26 ft</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Commodity Description *</label>
                  <input
                    type="text"
                    required
                    value={commodity}
                    onChange={(e) => setCommodity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Cargo Weight (lbs)</label>
                  <input
                    type="number"
                    min="0"
                    value={weightLbs}
                    onChange={(e) => setWeightLbs(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-800">
                <LocationSearchPicker
                  label="Pickup Location (Shipper) *"
                  accentColor="emerald"
                  apiKey={cmsConfig.googleMapsApiKey}
                  value={pickupLoc}
                  onChange={setPickupLoc}
                  placeholder="Search pickup address, warehouse, city, ZIP, or truck stop..."
                />

                <LocationSearchPicker
                  label="Delivery Location (Receiver) *"
                  accentColor="blue"
                  apiKey={cmsConfig.googleMapsApiKey}
                  value={deliveryLoc}
                  onChange={setDeliveryLoc}
                  placeholder="Search delivery address, receiver, city, ZIP, or dock..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Assign Dispatcher (Optional)</label>
                  <select
                    value={createDispatcherId}
                    onChange={(e) => setCreateDispatcherId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="">-- Unassigned --</option>
                    {carrierMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Dispatcher Commission (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={createCommissionPct}
                    onChange={(e) => setCreateCommissionPct(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Special Handling Instructions</label>
                <textarea
                  rows={2}
                  value={specialNotes}
                  onChange={(e) => setSpecialNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">
                  Create Freight Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Load Modal (Multi-Stop, Appointments, Google Route Calculator & Commissions) */}
      {editingLoad && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setEditingLoad(null)} />
          <div className="relative w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">
                Edit Load &amp; Multi-Stop Route: <span className="text-amber-400 font-mono">{editingLoad.loadNumber}</span>
              </h3>
              <button type="button" onClick={() => setEditingLoad(null)} className="text-slate-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditLoad} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Broker / Shipper *</label>
                  <input
                    type="text"
                    required
                    value={editBrokerName}
                    onChange={(e) => setEditBrokerName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Broker Phone</label>
                  <input
                    type="text"
                    value={editBrokerPhone}
                    onChange={(e) => setEditBrokerPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Load Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as LoadStatus)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="AVAILABLE">AVAILABLE</option>
                    <option value="DISPATCHED">DISPATCHED</option>
                    <option value="AT_PICKUP">AT PICKUP</option>
                    <option value="LOADED">LOADED</option>
                    <option value="IN_TRANSIT">IN TRANSIT</option>
                    <option value="AT_DELIVERY">AT DELIVERY</option>
                    <option value="DELIVERED">DELIVERED</option>
                    <option value="DOCS_PENDING">DOCS PENDING</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Rate ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editRate}
                    onChange={(e) => setEditRate(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Trip Miles</label>
                  <input
                    type="number"
                    min="0"
                    value={editMiles}
                    onChange={(e) => setEditMiles(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Commodity</label>
                  <input
                    type="text"
                    required
                    value={editCommodity}
                    onChange={(e) => setEditCommodity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Weight (lbs)</label>
                  <input
                    type="number"
                    min="0"
                    value={editWeightLbs}
                    onChange={(e) => setEditWeightLbs(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Equipment Type</label>
                  <select
                    value={editEquipmentType}
                    onChange={(e) => setEditEquipmentType(e.target.value as EquipmentType)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="BOX_TRUCK">Box Truck (12&apos;-26&apos;)</option>
                    <option value="HOTSHOT">Hotshot</option>
                    <option value="53_DRY_VAN">53&apos; Dry Van</option>
                    <option value="53_REEFER">53&apos; Reefer</option>
                    <option value="FLATBED">Flatbed</option>
                    <option value="STEP_DECK">Step Deck</option>
                    <option value="POWER_ONLY">Power Only</option>
                    <option value="TANKER">Tanker</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Dispatcher</label>
                  <select
                    value={editDispatcherId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditDispatcherId(val);
                      const m = carrierMembers.find((cm) => cm.id === val);
                      if (m) setEditDispatcherName(m.name);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="">-- Custom / Unassigned --</option>
                    {carrierMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Commission (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={editCommissionPct}
                    onChange={(e) => setEditCommissionPct(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>

              {!editDispatcherId && (
                <div>
                  <label className="block text-slate-400 mb-1">Custom Dispatcher Name (Optional)</label>
                  <input
                    type="text"
                    value={editDispatcherName}
                    onChange={(e) => setEditDispatcherName(e.target.value)}
                    placeholder="Enter external or house dispatcher name"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              )}

              {/* Stops & Appointments Editor */}
              <div className="space-y-3 pt-2 border-t border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-amber-400 uppercase font-mono text-[11px]">
                    Stops &amp; Appointments ({editStops.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCalculateEditLoadRoute}
                      disabled={calcRouteLoading || editStops.length < 2}
                      className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold text-[11px] flex items-center gap-1"
                    >
                      {calcRouteLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RouteIcon className="w-3 h-3" />}
                      <span>Calculate Google Route Miles</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditStops((prev) => [
                          ...prev,
                          {
                            id: 'stp-' + Date.now(),
                            type: 'WAYPOINT',
                            facilityName: '',
                            address: '',
                            city: '',
                            state: '',
                            zip: '',
                            lat: 0,
                            lng: 0,
                            scheduledTime: new Date().toISOString(),
                          },
                        ])
                      }
                      className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Stop</span>
                    </button>
                  </div>
                </div>

                {editStops.map((stp, idx) => (
                  <div key={stp.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-amber-400">#{idx + 1}</span>
                        <select
                          value={stp.type}
                          onChange={(e) =>
                            setEditStops((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, type: e.target.value as LoadStop['type'] } : item))
                            )
                          }
                          className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white text-[11px]"
                        >
                          <option value="PICKUP">PICKUP</option>
                          <option value="WAYPOINT">INTERMEDIATE STOP</option>
                          <option value="FUEL">FUEL STOP</option>
                          <option value="DELIVERY">DELIVERY</option>
                        </select>
                        <input
                          type="datetime-local"
                          value={stp.scheduledTime ? stp.scheduledTime.slice(0, 16) : ''}
                          onChange={(e) =>
                            setEditStops((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, scheduledTime: e.target.value ? new Date(e.target.value).toISOString() : '' }
                                  : item
                              )
                            )
                          }
                          className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white font-mono text-[11px]"
                        />
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setEditStops((prev) => {
                              const next = [...prev];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              return next;
                            })
                          }
                          className="p-1 rounded bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === editStops.length - 1}
                          onClick={() =>
                            setEditStops((prev) => {
                              const next = [...prev];
                              [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                              return next;
                            })
                          }
                          className="p-1 rounded bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        {editStops.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setEditStops((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 rounded bg-rose-500/20 text-rose-300"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <LocationSearchPicker
                      label={`Stop ${idx + 1} (${stp.type})`}
                      compact
                      accentColor={stp.type === 'PICKUP' ? 'emerald' : stp.type === 'DELIVERY' ? 'amber' : 'blue'}
                      apiKey={cmsConfig.googleMapsApiKey}
                      value={{
                        facilityName: stp.facilityName,
                        address: stp.address,
                        city: stp.city,
                        state: stp.state,
                        zip: stp.zip,
                        lat: stp.lat,
                        lng: stp.lng,
                      }}
                      onChange={(nextLoc) =>
                        setEditStops((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  facilityName: nextLoc.facilityName || item.facilityName,
                                  address: nextLoc.address,
                                  city: nextLoc.city,
                                  state: nextLoc.state,
                                  zip: nextLoc.zip,
                                  lat: nextLoc.lat,
                                  lng: nextLoc.lng,
                                }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Special Instructions</label>
                <textarea
                  rows={2}
                  value={editSpecialNotes}
                  onChange={(e) => setEditSpecialNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setEditingLoad(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Modal */}
      {assignLoadTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setAssignLoadTarget(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">
              Assign Crew &amp; Equipment: {assignLoadTarget.loadNumber}
            </h3>
            <form onSubmit={handleConfirmAssignment} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Assign Driver</label>
                <select
                  value={selectedDriverId}
                  onChange={(e) => {
                    const drvId = e.target.value;
                    setSelectedDriverId(drvId);
                    const drv = drivers.find((d) => d.id === drvId);
                    if (drv?.assignedTruckId) setSelectedTruckId(drv.assignedTruckId);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="">-- Select Driver --</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.role.replace(/_/g, ' ')}) &middot; {d.currentDutyStatus.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Assign Power Unit (Truck)</label>
                <select
                  value={selectedTruckId}
                  onChange={(e) => setSelectedTruckId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="">-- Select Fleet Truck --</option>
                  {trucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.unitNumber} - {t.make} {t.model} ({t.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Assign Trailer (Optional)</label>
                <select
                  value={selectedTrailerId}
                  onChange={(e) => setSelectedTrailerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="">-- Select Trailer --</option>
                  {trailers.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.unitNumber} ({tr.type.replace(/_/g, ' ')}) - {tr.status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setAssignLoadTarget(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">
                  Confirm &amp; Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmationModal
        isOpen={Boolean(deleteTargetId)}
        title="Delete Freight Order"
        message="Are you sure you want to remove this load order? This action cannot be reversed."
        confirmLabel="Yes, Delete Load"
        onConfirm={async () => {
          if (deleteTargetId) {
            await deleteLoad(deleteTargetId);
            setDeleteTargetId(null);
          }
        }}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
};
