import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  APIProvider,
  Map as GoogleMapView,
  AdvancedMarker,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { useTrucking } from '../../context/TruckingContext';
import {
  TruckStopPOI,
  WeighStationPOI,
  WeatherRoadAlert,
  TruckAsset,
  DirectionsResult,
  GPSHistoryPoint,
} from '../../types/trucking';
import { LocationSearchPicker, SelectedLocationValue } from './LocationSearchPicker';
import {
  Navigation,
  Fuel,
  Scale,
  CloudAlert,
  Search,
  Crosshair,
  Truck,
  ExternalLink,
  Sliders,
  Phone,
  Bed,
  MapPin,
  AlertTriangle,
  Loader2,
  X,
  Route as RouteIcon,
  Maximize2,
  Minimize2,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  History,
  Save,
  PanelLeftOpen,
  PanelLeftClose,
  RefreshCw,
} from 'lucide-react';

interface TruckMapProps {
  initialCenter?: { lat: number; lng: number };
  initialZoom?: number;
  highlightTruckId?: string;
}

interface CustomSearchedPin {
  label: string;
  formattedAddress: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
}

interface AutocompleteCandidate {
  id: string;
  primaryText: string;
  secondaryText: string;
  prediction: any;
}

interface WaypointStopItem {
  id: string;
  location: SelectedLocationValue;
}

const EMPTY_LOCATION: SelectedLocationValue = {
  facilityName: '',
  address: '',
  city: '',
  state: '',
  zip: '',
  lat: 0,
  lng: 0,
};

const EMPTY_ROUTE_PATH: Array<{ lat: number; lng: number }> = [];

function hasValidCoords(loc?: { lat?: number; lng?: number } | null): boolean {
  return Boolean(
    loc &&
      typeof loc.lat === 'number' &&
      typeof loc.lng === 'number' &&
      !Number.isNaN(loc.lat) &&
      !Number.isNaN(loc.lng) &&
      (loc.lat !== 0 || loc.lng !== 0)
  );
}

function getTruckFreshness(truck: TruckAsset): 'LIVE' | 'STALE' | 'DISCONNECTED' {
  if (!truck.gpsConnected || !truck.currentLocation) return 'DISCONNECTED';
  const ts = new Date(truck.currentLocation.lastUpdated).getTime();
  if (Number.isNaN(ts)) return 'STALE';
  return Date.now() - ts < 15 * 60_000 ? 'LIVE' : 'STALE';
}

function formatClockTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatGpsBadgeLabel(status: string): string {
  switch (status) {
    case 'ACTIVE':
      return 'GPS: LIVE';
    case 'POOR_SIGNAL':
      return 'GPS: WEAK';
    case 'STALE':
      return 'GPS: STALE';
    case 'REQUESTING':
      return 'GPS: LOCATING';
    case 'DENIED':
      return 'GPS: DENIED';
    case 'UNAVAILABLE':
      return 'GPS: NO SIGNAL';
    case 'TIMEOUT':
      return 'GPS: TIMEOUT';
    case 'UNSUPPORTED':
      return 'GPS: UNSUPPORTED';
    default:
      return 'GPS: OFF';
  }
}

interface MapPlacesSearchBoxProps {
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  onSelectCustomLocation: (pin: CustomSearchedPin) => void;
  onServerLookup: () => void;
  lookupLoading: boolean;
  onPlacesError: (err: string | null) => void;
}

const MapPlacesSearchBox: React.FC<MapPlacesSearchBoxProps> = ({
  searchQuery,
  onSearchQueryChange,
  onSelectCustomLocation,
  onServerLookup,
  lookupLoading,
  onPlacesError,
}) => {
  const placesLib = useMapsLibrary('places');
  const [candidates, setCandidates] = useState<AutocompleteCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const tokenRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastSelectedQueryRef = useRef<string>('');

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2 || (lastSelectedQueryRef.current && trimmed === lastSelectedQueryRef.current)) {
      setCandidates([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        if (!tokenRef.current) {
          tokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: tokenRef.current,
        });
        if (cancelled) return;
        const next: AutocompleteCandidate[] = (res.suggestions || [])
          .filter((s: any) => Boolean(s.placePrediction))
          .slice(0, 6)
          .map((s: any, idx: number) => ({
            id: String(s.placePrediction.placeId || idx),
            primaryText: String(s.placePrediction.mainText?.text || s.placePrediction.text?.text || ''),
            secondaryText: String(s.placePrediction.secondaryText?.text || ''),
            prediction: s.placePrediction,
          }));
        setCandidates(next);
        setOpen(next.length > 0);
        onPlacesError(null);
      } catch (err) {
        if (cancelled) return;
        setCandidates([]);
        onPlacesError(
          err instanceof Error
            ? `Google Places Autocomplete unavailable: ${err.message}. Click Go for server geocoding.`
            : 'Google Places Autocomplete unavailable.'
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [placesLib, searchQuery, onPlacesError]);

  const handleChoose = async (cand: AutocompleteCandidate) => {
    setOpen(false);
    setLoading(true);
    try {
      const place = cand.prediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
      });
      const lat = typeof place.location?.lat === 'function' ? place.location.lat() : Number(place.location?.lat || 0);
      const lng = typeof place.location?.lng === 'function' ? place.location.lng() : Number(place.location?.lng || 0);
      const formatted = String(place.formattedAddress || `${cand.primaryText} ${cand.secondaryText}`.trim());
      const comps: Array<Record<string, any>> = place.addressComponents || [];
      const cityComp = comps.find((c) => c.types?.includes('locality') || c.types?.includes('administrative_area_level_2'));
      const stateComp = comps.find((c) => c.types?.includes('administrative_area_level_1'));
      const city = String(cityComp?.longText || cityComp?.long_name || '');
      const state = String(stateComp?.shortText || stateComp?.short_name || '');

      lastSelectedQueryRef.current = formatted.trim();
      onSearchQueryChange(formatted);
      onSelectCustomLocation({
        label: String(place.displayName || cand.primaryText || formatted),
        formattedAddress: formatted,
        city,
        state,
        lat,
        lng,
      });
      onPlacesError(null);
      if (placesLib) tokenRef.current = new placesLib.AutocompleteSessionToken();
    } catch (err) {
      onPlacesError(err instanceof Error ? err.message : 'Unable to resolve selected place.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <div className="flex items-center gap-1.5">
        <Search className="w-4 h-4 text-amber-400 shrink-0" />
        <input
          type="text"
          placeholder="Search ANY address, city, ZIP, truck stop, highway..."
          value={searchQuery}
          onChange={(e) => {
            onSearchQueryChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => candidates.length > 0 && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && searchQuery.trim()) {
              e.preventDefault();
              setOpen(false);
              onServerLookup();
            }
          }}
          className="w-full bg-transparent text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
        />
        {(loading || lookupLoading) && <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" />}
        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              onSearchQueryChange('');
              setCandidates([]);
            }}
            className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
            title="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onServerLookup();
          }}
          disabled={!searchQuery.trim() || lookupLoading}
          className="px-2 py-1 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-[10px] whitespace-nowrap"
        >
          Go
        </button>
      </div>

      {open && candidates.length > 0 && (
        <ul className="absolute left-0 right-0 top-9 z-40 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {candidates.map((cand) => (
            <li key={cand.id}>
              <button
                type="button"
                onClick={() => handleChoose(cand)}
                className="w-full text-left px-3 py-2 hover:bg-amber-50 dark:hover:bg-slate-800 flex items-start gap-2 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{cand.primaryText}</div>
                  {cand.secondaryText && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{cand.secondaryText}</div>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

interface RouteOverlayProps {
  routePath: Array<{ lat: number; lng: number }>;
  historyPath: Array<{ lat: number; lng: number }>;
}

const RouteAndHistoryOverlay: React.FC<RouteOverlayProps> = ({ routePath, historyPath }) => {
  const googleMap = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');

  useEffect(() => {
    const gMaps = (window as any).google?.maps;
    if (!googleMap || !mapsLib || !gMaps) return;

    const overlays: any[] = [];

    if (routePath.length >= 2) {
      const routePoly = new mapsLib.Polyline({
        path: routePath,
        geodesic: true,
        strokeColor: '#F28C28',
        strokeOpacity: 0.94,
        strokeWeight: 5,
        zIndex: 20,
      });
      routePoly.setMap(googleMap);
      overlays.push(routePoly);
    }

    if (historyPath.length >= 2) {
      const historyPoly = new mapsLib.Polyline({
        path: historyPath,
        geodesic: true,
        strokeColor: '#06B6D4',
        strokeOpacity: 0.9,
        strokeWeight: 4,
        zIndex: 25,
      });
      historyPoly.setMap(googleMap);
      overlays.push(historyPoly);
    }

    const combined = routePath.length >= 2 ? routePath : historyPath.length >= 2 ? historyPath : [];
    if (combined.length >= 2) {
      const BoundsCtor = coreLib?.LatLngBounds || gMaps.LatLngBounds;
      if (BoundsCtor) {
        const bounds = new BoundsCtor();
        for (const pt of combined) {
          bounds.extend(pt);
        }
        googleMap.fitBounds(bounds, 64);
      }
    }

    return () => {
      for (const poly of overlays) {
        poly.setMap(null);
      }
    };
  }, [googleMap, mapsLib, coreLib, routePath, historyPath]);

  return null;
};

export const TruckMap: React.FC<TruckMapProps> = ({
  initialCenter = { lat: 39.8283, lng: -98.5795 },
  initialZoom = 4.5,
  highlightTruckId,
}) => {
  const {
    trucks,
    loads,
    updateLoad,
    truckStops,
    weighStations,
    weatherAlerts,
    cmsConfig,
    isTrackingGPS,
    gpsStatus,
    gpsError,
    gpsLastUpdated,
    gpsAccuracyMeters,
    liveCoordinates,
    toggleGPSTracking,
    refreshFleetLocations,
    refreshLiveWeather,
    fetchGpsHistory,
    calculateDirections,
    showToast,
  } = useTrucking();

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const hasAutoCenteredGpsRef = useRef<boolean>(false);
  const [refreshingFleet, setRefreshingFleet] = useState(false);

  const [showTruckStops, setShowTruckStops] = useState(true);
  const [showWeighStations, setShowWeighStations] = useState(true);
  const [showWeatherAlerts, setShowWeatherAlerts] = useState(true);
  const [showFleetTrucks, setShowFleetTrucks] = useState(true);
  const [mapType, setMapType] = useState<'roadmap' | 'satellite' | 'hybrid' | 'terrain'>('roadmap');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Slide-over panel (Fleet Tracker & Route Planner)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'route' | 'fleet'>('route');

  // Search & Pin
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPOI, setSelectedPOI] = useState<TruckStopPOI | WeighStationPOI | WeatherRoadAlert | TruckAsset | null>(null);
  const [customPin, setCustomPin] = useState<CustomSearchedPin | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapQuotaExceeded, setMapQuotaExceeded] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Route Planner State
  const [routeOrigin, setRouteOrigin] = useState<SelectedLocationValue>(EMPTY_LOCATION);
  const [routeWaypoints, setRouteWaypoints] = useState<WaypointStopItem[]>([]);
  const [routeDestination, setRouteDestination] = useState<SelectedLocationValue>(EMPTY_LOCATION);
  const [avoidTolls, setAvoidTolls] = useState(false);
  const [avoidHighways, setAvoidHighways] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeResult, setRouteResult] = useState<DirectionsResult | null>(null);
  const [targetLoadId, setTargetLoadId] = useState<string>('');
  const [savingRouteToLoad, setSavingRouteToLoad] = useState(false);

  // Fleet Search & GPS History Trail State
  const [fleetSearch, setFleetSearch] = useState('');
  const [fleetStatusFilter, setFleetStatusFilter] = useState<'ALL' | 'LIVE' | 'STALE' | 'DISCONNECTED'>('ALL');
  const [gpsTrailTruck, setGpsTrailTruck] = useState<TruckAsset | null>(null);
  const [gpsTrailPoints, setGpsTrailPoints] = useState<GPSHistoryPoint[]>([]);
  const [loadingTrailId, setLoadingTrailId] = useState<string | null>(null);

  // Commercial Truck Specs Modal
  const [truckHeightFeet, setTruckHeightFeet] = useState(13);
  const [truckHeightInches, setTruckHeightInches] = useState(6);
  const [grossWeightLbs, setGrossWeightLbs] = useState(80000);
  const [hasHazmat, setHasHazmat] = useState(false);
  const [showTruckConfigModal, setShowTruckConfigModal] = useState(false);

  const [center, setCenter] = useState(initialCenter);
  const [zoom, setZoom] = useState(initialZoom);

  const mapsApiKey = (
    cmsConfig.googleMapsApiKey ||
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) ||
    ''
  ).trim();

  const hasApiKey = /^AIza[A-Za-z0-9_-]{20,}$/.test(mapsApiKey);

  useEffect(() => {
    const onQuota = () => {
      setMapQuotaExceeded(true);
      setMapError('Google Maps API key quota exceeded or restricted. Check Google Cloud billing & HTTP referrer settings.');
    };
    const prevAuthFailure = (window as any).gm_authFailure;
    (window as any).gm_authFailure = () => {
      setMapQuotaExceeded(true);
      setMapError(
        'Google Maps API key authentication failed (check HTTP referrer restrictions, billing, or Maps JavaScript API enablement).'
      );
      if (typeof prevAuthFailure === 'function') prevAuthFailure();
    };
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuota);
      (window as any).gm_authFailure = prevAuthFailure;
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && mapContainerRef.current?.requestFullscreen) {
        await mapContainerRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      showToast('INFO', 'Fullscreen Unavailable', 'Browser blocked fullscreen request on embedded frame.');
    }
  };

  const liveTrucks = useMemo(
    () => trucks.filter((t) => Boolean(t.gpsConnected && t.currentLocation)),
    [trucks]
  );

  const filteredDrawerTrucks = useMemo(() => {
    const q = fleetSearch.trim().toLowerCase();
    return trucks.filter((t) => {
      const freshness = getTruckFreshness(t);
      if (fleetStatusFilter !== 'ALL' && freshness !== fleetStatusFilter) return false;
      if (!q) return true;
      return (
        t.unitNumber.toLowerCase().includes(q) ||
        t.make.toLowerCase().includes(q) ||
        t.model.toLowerCase().includes(q) ||
        (t.currentLocation?.city || '').toLowerCase().includes(q) ||
        (t.currentLocation?.state || '').toLowerCase().includes(q)
      );
    });
  }, [trucks, fleetSearch, fleetStatusFilter]);

  const activeLoad = useMemo(
    () => loads.find((l) => !l.archived && l.status !== 'COMPLETED' && l.status !== 'CANCELLED'),
    [loads]
  );

  useEffect(() => {
    if (!targetLoadId && activeLoad?.id) {
      setTargetLoadId(activeLoad.id);
    }
  }, [activeLoad?.id, targetLoadId]);

  useEffect(() => {
    if (highlightTruckId) {
      const trk = liveTrucks.find((t) => t.id === highlightTruckId);
      if (trk?.currentLocation) {
        setCenter({ lat: trk.currentLocation.lat, lng: trk.currentLocation.lng });
        setZoom(11);
        setSelectedPOI(trk);
      }
    }
  }, [highlightTruckId, liveTrucks]);

  useEffect(() => {
    if (!liveCoordinates) {
      hasAutoCenteredGpsRef.current = false;
      return;
    }
    if (!hasAutoCenteredGpsRef.current) {
      hasAutoCenteredGpsRef.current = true;
      setCenter({ lat: liveCoordinates.lat, lng: liveCoordinates.lng });
      setZoom(11);
    }
  }, [liveCoordinates]);

  const handleSelectCustomLocation = useCallback(
    async (pin: CustomSearchedPin) => {
      setSelectedPOI(null);
      setCustomPin(pin);
      setCenter({ lat: pin.lat, lng: pin.lng });
      setZoom(13);
      await refreshLiveWeather(pin.lat, pin.lng);
    },
    [refreshLiveWeather]
  );

  const handleServerGeocodeLookup = useCallback(async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setLookupLoading(true);
    setMapError(null);
    try {
      const res = await fetch(`/api/maps/geocode?address=${encodeURIComponent(q)}`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok || !data.results?.length) {
        setMapError(data.error || 'No matching location found.');
        showToast('WARNING', 'Location Lookup', data.error || 'No matching location found.');
        return;
      }
      const primary = data.results[0];
      await handleSelectCustomLocation({
        label: primary.formattedAddress || q,
        formattedAddress: primary.formattedAddress || q,
        city: primary.city || '',
        state: primary.state || '',
        lat: Number(primary.lat),
        lng: Number(primary.lng),
      });
    } catch {
      setMapError('Unable to reach server geocoding endpoint.');
    } finally {
      setLookupLoading(false);
    }
  }, [handleSelectCustomLocation, searchQuery, showToast]);

  const handlePinReverseGeocode = useCallback(
    async (lat: number, lng: number) => {
      setCustomPin({
        label: 'Selected Map Pin',
        formattedAddress: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        city: '',
        state: '',
        lat,
        lng,
      });
      setSelectedPOI(null);
      try {
        const res = await fetch(`/api/maps/geocode?lat=${lat}&lng=${lng}`, { credentials: 'include' });
        const data = await res.json();
        if (res.ok && data.results?.length) {
          const primary = data.results[0];
          setCustomPin({
            label: primary.address || 'Selected Map Pin',
            formattedAddress: primary.formattedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
            city: primary.city || '',
            state: primary.state || '',
            lat,
            lng,
          });
          setMapError(null);
        }
      } catch {
        // Keep exact numeric coordinates even if reverse lookup is unavailable
      }
      await refreshLiveWeather(lat, lng);
    },
    [refreshLiveWeather]
  );

  const handleLocateMe = () => {
    if (liveCoordinates) {
      setCenter({ lat: liveCoordinates.lat, lng: liveCoordinates.lng });
      setZoom(12);
      showToast('INFO', 'Centered on Live GPS', `${liveCoordinates.lat.toFixed(4)}, ${liveCoordinates.lng.toFixed(4)}`);
      return;
    }
    toggleGPSTracking();
  };

  const toRouteInput = (loc: SelectedLocationValue) => {
    if (hasValidCoords(loc)) {
      return { lat: loc.lat, lng: loc.lng };
    }
    const addr = [loc.address, loc.city, loc.state, loc.zip].filter(Boolean).join(', ').trim();
    return addr ? { address: addr } : null;
  };

  const handleCalculateRoute = async () => {
    const originInput = toRouteInput(routeOrigin);
    const destInput = toRouteInput(routeDestination);
    if (!originInput || !destInput) {
      setRouteError('Select or enter both Origin and Destination locations.');
      return;
    }
    const intermediateInputs = routeWaypoints
      .map((w) => toRouteInput(w.location))
      .filter((x): x is { lat: number; lng: number } | { address: string } => Boolean(x));

    setRouteLoading(true);
    setRouteError(null);
    try {
      const result = await calculateDirections({
        origin: originInput,
        destination: destInput,
        intermediates: intermediateInputs,
        avoidTolls,
        avoidHighways,
      });
      setRouteResult(result);
      if (result.path?.length) {
        setCenter(result.path[Math.floor(result.path.length / 2)]);
      }
      showToast('SUCCESS', 'Route Calculated', `${result.distanceMiles} mi · Est. ${result.durationText}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to calculate route via Google Routes API.';
      setRouteError(msg);
      setRouteResult(null);
    } finally {
      setRouteLoading(false);
    }
  };

  const handleAddWaypoint = () => {
    setRouteWaypoints((prev) => [
      ...prev,
      { id: 'wp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5), location: { ...EMPTY_LOCATION } },
    ]);
  };

  const handleMoveWaypoint = (idx: number, dir: -1 | 1) => {
    setRouteWaypoints((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleSaveRouteToLoad = async () => {
    if (!targetLoadId || !routeResult) return;
    const ld = loads.find((l) => l.id === targetLoadId);
    if (!ld) return;
    setSavingRouteToLoad(true);
    try {
      const stopsPayload = [
        {
          id: ld.stops[0]?.id || 'stp-orig-' + Date.now(),
          type: 'PICKUP' as const,
          facilityName: routeOrigin.facilityName || `${routeOrigin.city || 'Origin'} Shipper`,
          address: routeOrigin.address,
          city: routeOrigin.city || ld.stops[0]?.city || '',
          state: routeOrigin.state || ld.stops[0]?.state || '',
          zip: routeOrigin.zip,
          lat: Number(routeOrigin.lat || 0),
          lng: Number(routeOrigin.lng || 0),
          scheduledTime: ld.stops[0]?.scheduledTime || new Date().toISOString(),
        },
        ...routeWaypoints
          .filter((w) => w.location.city || w.location.address || hasValidCoords(w.location))
          .map((w, idx) => ({
            id: w.id,
            type: 'WAYPOINT' as const,
            facilityName: w.location.facilityName || `Stop ${idx + 2}`,
            address: w.location.address,
            city: w.location.city,
            state: w.location.state,
            zip: w.location.zip,
            lat: Number(w.location.lat || 0),
            lng: Number(w.location.lng || 0),
            scheduledTime: new Date().toISOString(),
          })),
        {
          id: ld.stops[ld.stops.length - 1]?.id || 'stp-dest-' + Date.now(),
          type: 'DELIVERY' as const,
          facilityName: routeDestination.facilityName || `${routeDestination.city || 'Destination'} Receiver`,
          address: routeDestination.address,
          city: routeDestination.city || ld.stops[ld.stops.length - 1]?.city || '',
          state: routeDestination.state || ld.stops[ld.stops.length - 1]?.state || '',
          zip: routeDestination.zip,
          lat: Number(routeDestination.lat || 0),
          lng: Number(routeDestination.lng || 0),
          scheduledTime: ld.stops[ld.stops.length - 1]?.scheduledTime || new Date(Date.now() + 86400_000).toISOString(),
        },
      ];

      await updateLoad({
        id: ld.id,
        loadNumber: ld.loadNumber,
        miles: Math.round(routeResult.distanceMiles),
        routeDistanceMeters: routeResult.distanceMeters,
        routeDurationSec: routeResult.durationSeconds,
        routePolyline: routeResult.encodedPolyline,
        stops: stopsPayload,
      });
    } finally {
      setSavingRouteToLoad(false);
    }
  };

  const handleLoadTruckGpsTrail = async (truck: TruckAsset) => {
    setLoadingTrailId(truck.id);
    try {
      const pts = await fetchGpsHistory(truck.id);
      setGpsTrailTruck(truck);
      setGpsTrailPoints(pts);
      if (pts.length === 0) {
        showToast('INFO', `No GPS History (${truck.unitNumber})`, 'No historical GPS fixes recorded for this unit yet.');
      } else {
        const lastPt = pts[pts.length - 1];
        setCenter({ lat: lastPt.lat, lng: lastPt.lng });
        setZoom(11);
        showToast('SUCCESS', `Loaded ${truck.unitNumber} Trail`, `${pts.length} real GPS ping(s) rendered.`);
      }
    } finally {
      setLoadingTrailId(null);
    }
  };

  const buildPlannerExternalGoogleMapsUrl = () => {
    const o = hasValidCoords(routeOrigin)
      ? `${routeOrigin.lat},${routeOrigin.lng}`
      : [routeOrigin.address, routeOrigin.city, routeOrigin.state].filter(Boolean).join(', ');
    const d = hasValidCoords(routeDestination)
      ? `${routeDestination.lat},${routeDestination.lng}`
      : [routeDestination.address, routeDestination.city, routeDestination.state].filter(Boolean).join(', ');
    const wps = routeWaypoints
      .map((w) =>
        hasValidCoords(w.location)
          ? `${w.location.lat},${w.location.lng}`
          : [w.location.address, w.location.city, w.location.state].filter(Boolean).join(', ')
      )
      .filter(Boolean);
    const params = new URLSearchParams({
      api: '1',
      origin: o,
      destination: d,
      travelmode: 'driving',
    });
    if (wps.length > 0) params.set('waypoints', wps.join('|'));
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  };

  const filteredStops = useMemo(() => {
    if (!searchQuery.trim()) return truckStops;
    const q = searchQuery.toLowerCase();
    return truckStops.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.state.toLowerCase().includes(q) ||
        s.interstate.toLowerCase().includes(q)
    );
  }, [truckStops, searchQuery]);

  const filteredWeighStations = useMemo(() => {
    if (!searchQuery.trim()) return weighStations;
    const q = searchQuery.toLowerCase();
    return weighStations.filter(
      (ws) =>
        ws.name.toLowerCase().includes(q) ||
        ws.state.toLowerCase().includes(q) ||
        ws.highway.toLowerCase().includes(q)
    );
  }, [weighStations, searchQuery]);

  const getGoogleMapsNavUrl = (destLat: number, destLng: number) =>
    `https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}&travelmode=driving`;

  const gpsTrailLatLngPath = useMemo(
    () => gpsTrailPoints.map((p) => ({ lat: p.lat, lng: p.lng })),
    [gpsTrailPoints]
  );

  const useLiveGoogleMaps = hasApiKey && !mapQuotaExceeded;

  const mapWorkspace = (
    <div
      ref={mapContainerRef}
      className={`relative w-full ${
        isFullscreen ? 'h-screen rounded-none' : 'h-[700px] lg:h-[780px] rounded-2xl'
      } overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col shadow-2xl`}
    >
      {/* Top Google Maps Action Bar */}
      <div className="p-2.5 sm:p-3 bg-slate-100 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-md">
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all shrink-0 ${
              drawerOpen
                ? 'bg-[#F28C28] border-[#F28C28] text-slate-950 shadow-sm'
                : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-amber-500'
            }`}
            title="Toggle Route Planner & Fleet Panel"
          >
            {drawerOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4 text-amber-500" />}
            <span className="hidden sm:inline">Routes &amp; Fleet</span>
          </button>

          <div className="flex items-center gap-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 shadow-sm flex-1 min-w-0">
            {useLiveGoogleMaps ? (
              <MapPlacesSearchBox
                searchQuery={searchQuery}
                onSearchQueryChange={setSearchQuery}
                onSelectCustomLocation={handleSelectCustomLocation}
                onServerLookup={handleServerGeocodeLookup}
                lookupLoading={lookupLoading}
                onPlacesError={setMapError}
              />
            ) : (
              <div className="flex items-center gap-1.5 flex-1">
                <Search className="w-4 h-4 text-amber-400 shrink-0" />
                <input
                  type="text"
                  placeholder="Search ANY address, city, ZIP, truck stop..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchQuery.trim()) {
                      e.preventDefault();
                      handleServerGeocodeLookup();
                    }
                  }}
                  className="w-full bg-transparent text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                />
                {lookupLoading && <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" />}
                <button
                  type="button"
                  onClick={handleServerGeocodeLookup}
                  disabled={!searchQuery.trim() || lookupLoading}
                  className="px-2 py-1 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-[10px]"
                >
                  Go
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowTruckStops(!showTruckStops)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              showTruckStops
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-600 dark:text-amber-300'
                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400'
            }`}
          >
            <Fuel className="w-3.5 h-3.5" />
            <span>Stops ({filteredStops.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowWeighStations(!showWeighStations)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              showWeighStations
                ? 'bg-blue-500/20 border-blue-500/50 text-blue-600 dark:text-blue-300'
                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Scales</span>
          </button>

          <button
            type="button"
            onClick={() => setShowWeatherAlerts(!showWeatherAlerts)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              showWeatherAlerts
                ? 'bg-rose-500/20 border-rose-500/50 text-rose-600 dark:text-rose-300'
                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400'
            }`}
          >
            <CloudAlert className="w-3.5 h-3.5" />
            <span>NOAA ({weatherAlerts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerOpen(true);
              setDrawerTab('fleet');
            }}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              showFleetTrucks
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-600 dark:text-emerald-300'
                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Fleet ({liveTrucks.length}/{trucks.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTruckConfigModal(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 transition-all shadow-sm"
            title="Truck Dimensions & Clearance"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-500" />
            <span className="font-mono text-[11px]">
              {truckHeightFeet}&apos;{truckHeightInches}&quot; &middot; {(grossWeightLbs / 1000).toFixed(0)}k{hasHazmat ? ' HAZ' : ''}
            </span>
          </button>

          {/* Map Layer Mode Switcher: Street / Satellite / Hybrid / Terrain */}
          <div className="flex items-center p-0.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-[10px] font-bold">
            {(['roadmap', 'satellite', 'hybrid', 'terrain'] as const).map((layerMode) => (
              <button
                key={layerMode}
                type="button"
                onClick={() => setMapType(layerMode)}
                className={`px-2 py-1 rounded-md capitalize transition-colors ${
                  mapType === layerMode
                    ? 'bg-[#F28C28] text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {layerMode === 'roadmap' ? 'Map' : layerMode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleGPSTracking}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              gpsStatus === 'ACTIVE'
                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-600 dark:text-emerald-400'
                : gpsStatus === 'POOR_SIGNAL' || gpsStatus === 'STALE' || gpsStatus === 'REQUESTING'
                ? 'bg-amber-500/20 border-amber-500 text-amber-600 dark:text-amber-300'
                : gpsStatus === 'DENIED' || gpsStatus === 'UNAVAILABLE' || gpsStatus === 'TIMEOUT' || gpsStatus === 'UNSUPPORTED'
                ? 'bg-rose-500/20 border-rose-500 text-rose-600 dark:text-rose-300'
                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                gpsStatus === 'ACTIVE'
                  ? 'bg-emerald-400 animate-pulse'
                  : gpsStatus === 'POOR_SIGNAL' || gpsStatus === 'STALE' || gpsStatus === 'REQUESTING'
                  ? 'bg-amber-400 animate-pulse'
                  : gpsStatus === 'DENIED' || gpsStatus === 'UNAVAILABLE' || gpsStatus === 'TIMEOUT' || gpsStatus === 'UNSUPPORTED'
                  ? 'bg-rose-500'
                  : 'bg-slate-500'
              }`}
            />
            <span>{formatGpsBadgeLabel(gpsStatus)}</span>
          </button>

          <button
            type="button"
            onClick={handleLocateMe}
            className="p-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition-all shadow-md"
            title="Center on My GPS Location"
          >
            <Crosshair className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-amber-500 transition-all shadow-sm"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Map'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Honest API / Geocoding / GPS Error Notice */}
      {(!hasApiKey || mapError || gpsError) && (
        <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2 z-20">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {gpsError ||
                mapError ||
                'Google Maps browser API key not configured. Add VITE_GOOGLE_MAPS_API_KEY or configure it in Super Admin CMS to unlock interactive satellite tiles, click-to-pin, and Places autocomplete.'}
            </span>
          </div>
          {mapError && !gpsError && (
            <button type="button" onClick={() => setMapError(null)} className="text-amber-500 hover:underline font-bold">
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Main Map View + Slide-Over Drawer */}
      <div className="flex-1 w-full h-full relative">
        {/* Left Slide-Over Drawer for Commercial Route Planner & Fleet Telemetry */}
        {drawerOpen && (
          <div className="absolute top-3 left-3 bottom-24 z-30 w-80 sm:w-96 max-w-[calc(100%-1.5rem)] rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/60">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setDrawerTab('route')}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors ${
                    drawerTab === 'route'
                      ? 'bg-[#F28C28] text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <RouteIcon className="w-3.5 h-3.5" />
                  <span>Route Planner</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('fleet')}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors ${
                    drawerTab === 'fleet'
                      ? 'bg-[#F28C28] text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Fleet ({trucks.length})</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
              {drawerTab === 'route' ? (
                <>
                  <LocationSearchPicker
                    label="Origin"
                    accentColor="emerald"
                    compact
                    showFacilityInput={false}
                    insideProvider={useLiveGoogleMaps}
                    apiKey={cmsConfig.googleMapsApiKey}
                    value={routeOrigin}
                    onChange={setRouteOrigin}
                    placeholder="Origin address, city, ZIP..."
                  />

                  {routeWaypoints.map((wp, idx) => (
                    <div key={wp.id} className="space-y-1">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[10px] font-mono font-bold text-blue-500 uppercase">
                          Intermediate Stop #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveWaypoint(idx, -1)}
                            className="p-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-30"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === routeWaypoints.length - 1}
                            onClick={() => handleMoveWaypoint(idx, 1)}
                            className="p-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-30"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRouteWaypoints((prev) => prev.filter((item) => item.id !== wp.id))}
                            className="p-1 rounded bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
                            title="Remove Stop"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <LocationSearchPicker
                        label={`Waypoint ${idx + 1}`}
                        accentColor="blue"
                        compact
                        showFacilityInput={false}
                        insideProvider={useLiveGoogleMaps}
                        apiKey={cmsConfig.googleMapsApiKey}
                        value={wp.location}
                        onChange={(nextLoc) =>
                          setRouteWaypoints((prev) =>
                            prev.map((item) => (item.id === wp.id ? { ...item, location: nextLoc } : item))
                          )
                        }
                        placeholder="Stop address, fuel stop, or city..."
                      />
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={handleAddWaypoint}
                    disabled={routeWaypoints.length >= 10}
                    className="w-full py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-500 hover:text-amber-500 font-semibold flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Intermediate Stop</span>
                  </button>

                  <LocationSearchPicker
                    label="Destination"
                    accentColor="amber"
                    compact
                    showFacilityInput={false}
                    insideProvider={useLiveGoogleMaps}
                    apiKey={cmsConfig.googleMapsApiKey}
                    value={routeDestination}
                    onChange={setRouteDestination}
                    placeholder="Destination receiver, city, ZIP..."
                  />

                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px]">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={avoidTolls}
                        onChange={(e) => setAvoidTolls(e.target.checked)}
                        className="accent-amber-500"
                      />
                      <span>Avoid Tolls</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={avoidHighways}
                        onChange={(e) => setAvoidHighways(e.target.checked)}
                        className="accent-amber-500"
                      />
                      <span>Avoid Highways</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={handleCalculateRoute}
                    disabled={routeLoading}
                    className="w-full py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] disabled:opacity-50 text-slate-950 font-extrabold flex items-center justify-center gap-2 shadow-lg"
                  >
                    {routeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RouteIcon className="w-4 h-4" />}
                    <span>{routeLoading ? 'Calculating Route...' : 'Calculate Google Route'}</span>
                  </button>

                  {routeError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{routeError}</span>
                    </div>
                  )}

                  {routeResult && (
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                        <div>
                          <div className="text-[10px] uppercase font-mono text-slate-500">Total Distance</div>
                          <div className="text-base font-black text-emerald-600 dark:text-emerald-400 font-mono">
                            {routeResult.distanceMiles} mi
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] uppercase font-mono text-slate-500">Drive ETA</div>
                          <div className="text-base font-black text-amber-600 dark:text-amber-400 font-mono">
                            {routeResult.durationText}
                          </div>
                        </div>
                      </div>

                      {routeResult.legs.length > 1 && (
                        <div className="space-y-1 text-[11px] font-mono">
                          {routeResult.legs.map((leg) => (
                            <div key={leg.legIndex} className="flex justify-between text-slate-600 dark:text-slate-300">
                              <span>Leg {leg.legIndex + 1}</span>
                              <span>
                                {leg.distanceMiles} mi · {leg.durationText}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-800 dark:text-amber-200">
                        <strong>
                          Truck Clearance Profile ({truckHeightFeet}&apos;{truckHeightInches}&quot; /{' '}
                          {grossWeightLbs.toLocaleString()} lbs{hasHazmat ? ' / HazMat' : ''}):
                        </strong>{' '}
                        {routeResult.commercialTruckNotice}
                      </div>

                      <a
                        href={buildPlannerExternalGoogleMapsUrl()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center justify-center gap-1.5 text-[11px]"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                        <span>Open Directions in Google Maps</span>
                      </a>

                      {loads.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                          <label className="block text-[10px] font-bold uppercase text-slate-500">
                            Attach Route &amp; Miles to Load
                          </label>
                          <div className="flex gap-1.5">
                            <select
                              value={targetLoadId}
                              onChange={(e) => setTargetLoadId(e.target.value)}
                              className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px]"
                            >
                              {loads.map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.loadNumber} ({l.brokerOrShipper})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={handleSaveRouteToLoad}
                              disabled={!targetLoadId || savingRouteToLoad}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 shrink-0"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{savingRouteToLoad ? 'Saving...' : 'Save'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={fleetSearch}
                        onChange={(e) => setFleetSearch(e.target.value)}
                        placeholder="Filter unit #, make, city, state..."
                        className="flex-1 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          setRefreshingFleet(true);
                          await refreshFleetLocations();
                          setRefreshingFleet(false);
                        }}
                        disabled={refreshingFleet}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-amber-500/20 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 flex items-center gap-1 text-[10px] font-bold shrink-0"
                        title="Refresh Fleet GPS Locations"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshingFleet ? 'animate-spin text-amber-400' : ''}`} />
                        <span>Sync</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <div className="flex flex-wrap gap-1">
                        {(['ALL', 'LIVE', 'STALE', 'DISCONNECTED'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setFleetStatusFilter(st)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              fleetStatusFilter === st
                                ? 'bg-[#F28C28] border-[#F28C28] text-slate-950'
                                : 'bg-slate-100 dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowFleetTrucks((v) => !v)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          showFleetTrucks
                            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                            : 'bg-slate-100 dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-400'
                        }`}
                      >
                        {showFleetTrucks ? 'Pins On' : 'Pins Off'}
                      </button>
                    </div>
                  </div>

                  {gpsTrailTruck && (
                    <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-between gap-2 text-[11px]">
                      <div>
                        <div className="font-bold text-cyan-600 dark:text-cyan-300">
                          GPS Breadcrumb: {gpsTrailTruck.unitNumber}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 font-mono">
                          {gpsTrailPoints.length} logged ping(s)
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setGpsTrailTruck(null);
                          setGpsTrailPoints([]);
                        }}
                        className="px-2 py-1 rounded bg-slate-800 text-white text-[10px] font-semibold"
                      >
                        Clear
                      </button>
                    </div>
                  )}

                  {filteredDrawerTrucks.length === 0 ? (
                    <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-500">
                      {trucks.length === 0
                        ? 'No fleet power units enrolled yet.'
                        : 'No trucks match the current filter.'}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredDrawerTrucks.map((trk) => {
                        const freshness = getTruckFreshness(trk);
                        return (
                          <div
                            key={trk.id}
                            className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (trk.currentLocation) {
                                    setCenter({ lat: trk.currentLocation.lat, lng: trk.currentLocation.lng });
                                    setZoom(12);
                                    setSelectedPOI(trk);
                                  } else {
                                    showToast('INFO', trk.unitNumber, 'Truck GPS is currently disconnected.');
                                  }
                                }}
                                className="text-left min-w-0 flex-1"
                              >
                                <div className="font-bold text-slate-900 dark:text-white font-mono flex items-center gap-1.5">
                                  <span>{trk.unitNumber}</span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                      freshness === 'LIVE'
                                        ? 'bg-emerald-500/20 text-emerald-500'
                                        : freshness === 'STALE'
                                        ? 'bg-amber-500/20 text-amber-500'
                                        : 'bg-slate-500/20 text-slate-400'
                                    }`}
                                  >
                                    {freshness}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {trk.year} {trk.make} {trk.model}
                                </div>
                                <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                  {trk.currentLocation
                                    ? `${trk.currentLocation.lat.toFixed(4)}, ${trk.currentLocation.lng.toFixed(4)} (${trk.currentLocation.speedMph} mph${trk.currentLocation.accuracyMeters !== undefined ? `, ±${trk.currentLocation.accuracyMeters}m` : ''}) · ${formatClockTime(trk.currentLocation.lastUpdated)}`
                                    : 'No GPS coordinates'}
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleLoadTruckGpsTrail(trk)}
                                disabled={loadingTrailId === trk.id}
                                className="px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-600 dark:text-cyan-300 border border-cyan-500/30 text-[10px] font-bold flex items-center gap-1 shrink-0"
                                title="View Real GPS Breadcrumb Trail"
                              >
                                {loadingTrailId === trk.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <History className="w-3 h-3" />
                                )}
                                <span>Trail</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {useLiveGoogleMaps ? (
          <GoogleMapView
            center={center}
            zoom={zoom}
            onCameraChanged={(ev) => {
              setCenter(ev.detail.center);
              setZoom(ev.detail.zoom);
            }}
            onClick={(ev) => {
              const latLng = ev.detail?.latLng;
              if (!latLng) return;
              handlePinReverseGeocode(Number(latLng.lat), Number(latLng.lng));
            }}
            mapId="DEMO_MAP_ID"
            mapTypeId={mapType}
            style={{ width: '100%', height: '100%' }}
            gestureHandling="greedy"
            zoomControl
            rotateControl
            scaleControl
            streetViewControl
            mapTypeControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          >
            <RouteAndHistoryOverlay
              routePath={routeResult?.path || EMPTY_ROUTE_PATH}
              historyPath={gpsTrailLatLngPath}
            />

            {/* Live Device GPS Pin */}
            {liveCoordinates && (
              <AdvancedMarker
                position={{ lat: liveCoordinates.lat, lng: liveCoordinates.lng }}
                title={`My Live GPS (${liveCoordinates.lat.toFixed(5)}, ${liveCoordinates.lng.toFixed(5)})`}
              >
                <div className="relative flex items-center justify-center">
                  <span className="absolute w-7 h-7 rounded-full bg-cyan-400/40 animate-ping" />
                  <div className="relative w-5 h-5 rounded-full bg-cyan-400 border-2 border-white shadow-xl flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-slate-950" />
                  </div>
                </div>
              </AdvancedMarker>
            )}

              {/* Route Planner Endpoint Pins */}
              {hasValidCoords(routeOrigin) && (
                <AdvancedMarker position={{ lat: routeOrigin.lat, lng: routeOrigin.lng }} title="Route Origin">
                  <div className="w-7 h-7 rounded-full bg-emerald-600 border-2 border-white text-white font-black text-[11px] flex items-center justify-center shadow-lg">
                    O
                  </div>
                </AdvancedMarker>
              )}

              {routeWaypoints.map(
                (wp, idx) =>
                  hasValidCoords(wp.location) && (
                    <AdvancedMarker
                      key={wp.id}
                      position={{ lat: wp.location.lat, lng: wp.location.lng }}
                      title={`Stop #${idx + 1}`}
                    >
                      <div className="w-6 h-6 rounded-full bg-blue-600 border-2 border-white text-white font-bold text-[10px] flex items-center justify-center shadow-lg">
                        {idx + 1}
                      </div>
                    </AdvancedMarker>
                  )
              )}

              {hasValidCoords(routeDestination) && (
                <AdvancedMarker
                  position={{ lat: routeDestination.lat, lng: routeDestination.lng }}
                  title="Route Destination"
                >
                  <div className="w-7 h-7 rounded-full bg-rose-600 border-2 border-white text-white font-black text-[11px] flex items-center justify-center shadow-lg">
                    D
                  </div>
                </AdvancedMarker>
              )}

              {customPin && (
                <AdvancedMarker
                  position={{ lat: customPin.lat, lng: customPin.lng }}
                  draggable
                  onDragEnd={(ev) => {
                    const pos = ev.latLng;
                    if (!pos) return;
                    const lat = typeof pos.lat === 'function' ? pos.lat() : Number(pos.lat);
                    const lng = typeof pos.lng === 'function' ? pos.lng() : Number(pos.lng);
                    handlePinReverseGeocode(lat, lng);
                  }}
                  title={`${customPin.label} (Drag to adjust pin)`}
                >
                  <div className="w-9 h-9 rounded-full bg-rose-600 border-2 border-white flex items-center justify-center text-white shadow-xl cursor-grab">
                    <MapPin className="w-5 h-5" />
                  </div>
                </AdvancedMarker>
              )}

              {showTruckStops &&
                filteredStops.map((stop) => (
                  <AdvancedMarker
                    key={stop.id}
                    position={{ lat: stop.lat, lng: stop.lng }}
                    onClick={() => setSelectedPOI(stop)}
                    title={`${stop.name} (${stop.interstate})`}
                  >
                    <div className="w-8 h-8 rounded-full bg-amber-500 border-2 border-slate-950 flex items-center justify-center text-slate-950 font-bold shadow-lg cursor-pointer">
                      <Fuel className="w-4 h-4" />
                    </div>
                  </AdvancedMarker>
                ))}

              {showWeighStations &&
                filteredWeighStations.map((ws) => (
                  <AdvancedMarker
                    key={ws.id}
                    position={{ lat: ws.lat, lng: ws.lng }}
                    onClick={() => setSelectedPOI(ws)}
                    title={`Scale: ${ws.name}`}
                  >
                    <div className="w-7 h-7 rounded-full bg-blue-600 border-2 border-slate-950 flex items-center justify-center text-white shadow-lg cursor-pointer">
                      <Scale className="w-3.5 h-3.5" />
                    </div>
                  </AdvancedMarker>
                ))}

              {showWeatherAlerts &&
                weatherAlerts.map((wa) => (
                  <AdvancedMarker
                    key={wa.id}
                    position={{ lat: wa.lat, lng: wa.lng }}
                    onClick={() => setSelectedPOI(wa)}
                    title={`Alert: ${wa.title}`}
                  >
                    <div className="w-7 h-7 rounded-full bg-rose-600 border-2 border-slate-950 flex items-center justify-center text-white shadow-lg cursor-pointer">
                      <CloudAlert className="w-3.5 h-3.5" />
                    </div>
                  </AdvancedMarker>
                ))}

              {showFleetTrucks &&
                liveTrucks.map(
                  (trk) =>
                    trk.currentLocation && (
                      <AdvancedMarker
                        key={trk.id}
                        position={{ lat: trk.currentLocation.lat, lng: trk.currentLocation.lng }}
                        onClick={() => setSelectedPOI(trk)}
                        title={`${trk.unitNumber} - ${trk.make} ${trk.model}`}
                      >
                        <div className="px-2 py-1 rounded-md bg-emerald-500 border border-slate-950 text-slate-950 font-bold text-[10px] shadow-lg flex items-center gap-1 font-mono cursor-pointer">
                          <Truck className="w-3 h-3" />
                          <span>{trk.unitNumber}</span>
                        </div>
                      </AdvancedMarker>
                    )
                )}

              {selectedPOI && 'brand' in selectedPOI && (
                <InfoWindow position={{ lat: selectedPOI.lat, lng: selectedPOI.lng }} onCloseClick={() => setSelectedPOI(null)}>
                  <div className="p-1 max-w-xs text-slate-900">
                    <div className="font-bold text-sm text-slate-900">{selectedPOI.name}</div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {selectedPOI.address}, {selectedPOI.city}, {selectedPOI.state} &middot; {selectedPOI.interstate}{' '}
                      {selectedPOI.exitNumber}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                      <span className="text-[11px] text-slate-500">{selectedPOI.phone}</span>
                      <a
                        href={getGoogleMapsNavUrl(selectedPOI.lat, selectedPOI.lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-500 text-slate-950 hover:bg-amber-400"
                      >
                        Navigate
                      </a>
                    </div>
                  </div>
                </InfoWindow>
              )}
            </GoogleMapView>
        ) : (
          /* Fallback Reference Vector Map when Google Maps browser JS key is absent */
          <div className="w-full h-full relative bg-slate-950 flex flex-col items-center justify-center p-4">
            <svg viewBox="0 0 1000 600" className="w-full h-full max-h-[620px] select-none">
              <rect width="1000" height="600" fill="#0B1420" />
              <path d="M 80 230 Q 350 210, 520 220 T 910 210" stroke="#253140" strokeWidth="2.5" fill="none" strokeDasharray="6,4" />
              <text x="360" y="200" fill="#64748B" fontSize="9" fontFamily="JetBrains Mono">I-80 CORRIDOR</text>
              <path d="M 120 380 Q 400 390, 600 370 T 880 370" stroke="#253140" strokeWidth="2.5" fill="none" strokeDasharray="6,4" />
              <text x="380" y="380" fill="#64748B" fontSize="9" fontFamily="JetBrains Mono">I-40 CORRIDOR</text>
              <path d="M 90 440 Q 450 490, 700 480 T 890 460" stroke="#253140" strokeWidth="2.5" fill="none" strokeDasharray="6,4" />
              <text x="400" y="505" fill="#64748B" fontSize="9" fontFamily="JetBrains Mono">I-10 SOUTHERN CORRIDOR</text>
              <path d="M 870 520 Q 860 350, 890 220 T 930 110" stroke="#253140" strokeWidth="2.5" fill="none" strokeDasharray="6,4" />
              <text x="900" y="320" fill="#64748B" fontSize="9" fontFamily="JetBrains Mono">I-95 EAST</text>

              {/* Calculated Route Polyline */}
              {routeResult?.path && routeResult.path.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#F28C28"
                  strokeWidth="4"
                  strokeLinecap="round"
                  points={routeResult.path
                    .map((p) => `${((p.lng + 125) / 58) * 1000},${((50 - p.lat) / 25) * 600}`)
                    .join(' ')}
                />
              )}

              {/* Historical GPS Trail Polyline */}
              {gpsTrailLatLngPath.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#06B6D4"
                  strokeWidth="3.5"
                  strokeDasharray="5,3"
                  points={gpsTrailLatLngPath
                    .map((p) => `${((p.lng + 125) / 58) * 1000},${((50 - p.lat) / 25) * 600}`)
                    .join(' ')}
                />
              )}

              {customPin && (
                <g transform={`translate(${((customPin.lng + 125) / 58) * 1000}, ${((50 - customPin.lat) / 25) * 600})`}>
                  <circle r="10" fill="#E11D48" stroke="#FFFFFF" strokeWidth="2" />
                  <text x="12" y="4" fill="#FDA4AF" fontSize="10" fontWeight="bold">
                    {customPin.city || customPin.label}
                  </text>
                </g>
              )}

              {liveCoordinates && (
                <g transform={`translate(${((liveCoordinates.lng + 125) / 58) * 1000}, ${((50 - liveCoordinates.lat) / 25) * 600})`}>
                  <circle r="14" fill="#06B6D4" opacity="0.28" />
                  <circle r="6" fill="#06B6D4" stroke="#FFFFFF" strokeWidth="2" />
                  <text x="10" y="4" fill="#67E8F9" fontSize="9" fontWeight="bold">
                    MY GPS
                  </text>
                </g>
              )}

              {showFleetTrucks &&
                liveTrucks.map(
                  (t) =>
                    t.currentLocation && (
                      <g
                        key={t.id}
                        transform={`translate(${((t.currentLocation.lng + 125) / 58) * 1000}, ${((50 - t.currentLocation.lat) / 25) * 600})`}
                        className="cursor-pointer hover:opacity-80"
                        onClick={() => setSelectedPOI(t)}
                      >
                        <rect x="-28" y="-14" width="56" height="20" rx="4" fill="#10B981" stroke="#022c22" strokeWidth="1.5" />
                        <text x="0" y="0" textAnchor="middle" fill="#022c22" fontSize="9" fontWeight="bold" fontFamily="JetBrains Mono">
                          {t.unitNumber}
                        </text>
                      </g>
                    )
                )}

              {showTruckStops &&
                filteredStops.map((s) => (
                  <g
                    key={s.id}
                    transform={`translate(${((s.lng + 125) / 58) * 1000}, ${((50 - s.lat) / 25) * 600})`}
                    className="cursor-pointer hover:opacity-80"
                    onClick={() => setSelectedPOI(s)}
                  >
                    <circle r="7" fill="#F28C28" stroke="#0B1420" strokeWidth="2" />
                    <text x="10" y="3" fill="#FFAA4C" fontSize="9" fontWeight="500">
                      {s.name.split(' ')[0]} {s.city}
                    </text>
                  </g>
                ))}

              {showWeighStations &&
                filteredWeighStations.map((ws) => (
                  <g
                    key={ws.id}
                    transform={`translate(${((ws.lng + 125) / 58) * 1000}, ${((50 - ws.lat) / 25) * 600})`}
                    className="cursor-pointer hover:opacity-80"
                    onClick={() => setSelectedPOI(ws)}
                  >
                    <rect x="-5" y="-5" width="10" height="10" rx="2" fill="#3B82F6" stroke="#0B1420" strokeWidth="1.5" />
                    <text x="8" y="3" fill="#93C5FD" fontSize="8">
                      Scale ({ws.state})
                    </text>
                  </g>
                ))}

              {showWeatherAlerts &&
                weatherAlerts.map((w) => (
                  <g
                    key={w.id}
                    transform={`translate(${((w.lng + 125) / 58) * 1000}, ${((50 - w.lat) / 25) * 600})`}
                    className="cursor-pointer hover:opacity-80"
                    onClick={() => setSelectedPOI(w)}
                  >
                    <circle r="14" fill="#E11D48" opacity="0.25" />
                    <circle r="6" fill="#E11D48" />
                    <text x="10" y="3" fill="#FDA4AF" fontSize="9" fontWeight="bold">
                      {w.type}
                    </text>
                  </g>
                ))}
            </svg>
          </div>
        )}

        {/* Searched / Dropped Custom Location Card */}
        {customPin && !selectedPOI && (
          <div className="absolute top-4 right-4 z-30 w-80 max-w-[calc(100%-2rem)] rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 p-4 shadow-2xl text-slate-900 dark:text-slate-100">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div>
                <span className="text-[10px] uppercase font-mono tracking-wider text-rose-500 font-bold">
                  Searched / Selected Pin
                </span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{customPin.label}</h4>
              </div>
              <button
                type="button"
                onClick={() => setCustomPin(null)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white text-xs px-2 py-1 rounded bg-slate-100 dark:bg-slate-800"
              >
                ✕
              </button>
            </div>
            <div className="py-2.5 text-xs space-y-1.5">
              <div className="text-slate-700 dark:text-slate-300">{customPin.formattedAddress}</div>
              <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                Coords: {customPin.lat.toFixed(5)}, {customPin.lng.toFixed(5)}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 mb-2">
              <button
                type="button"
                onClick={() => {
                  setRouteOrigin({
                    facilityName: customPin.label,
                    address: customPin.formattedAddress,
                    city: customPin.city,
                    state: customPin.state,
                    zip: '',
                    lat: customPin.lat,
                    lng: customPin.lng,
                  });
                  setDrawerOpen(true);
                  setDrawerTab('route');
                }}
                className="py-1.5 px-2 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] border border-emerald-500/30"
              >
                Set as Origin
              </button>
              <button
                type="button"
                onClick={() => {
                  setRouteDestination({
                    facilityName: customPin.label,
                    address: customPin.formattedAddress,
                    city: customPin.city,
                    state: customPin.state,
                    zip: '',
                    lat: customPin.lat,
                    lng: customPin.lng,
                  });
                  setDrawerOpen(true);
                  setDrawerTab('route');
                }}
                className="py-1.5 px-2 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[11px] border border-amber-500/30"
              >
                Set as Dest
              </button>
            </div>
            <a
              href={getGoogleMapsNavUrl(customPin.lat, customPin.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Directions in Google Maps</span>
            </a>
          </div>
        )}

        {/* Live GPS / Active Load Bottom HUD */}
        <div className="absolute bottom-4 left-4 right-4 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
              <Navigation className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  {routeResult
                    ? `Route Ready: ${routeResult.distanceMiles} mi · ${routeResult.durationText}`
                    : activeLoad
                    ? `${activeLoad.loadNumber} Active Freight Route`
                    : 'Commercial Truck Navigation'}
                </span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                    gpsStatus === 'ACTIVE'
                      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
                      : gpsStatus === 'POOR_SIGNAL' || gpsStatus === 'STALE' || gpsStatus === 'REQUESTING'
                      ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30'
                      : gpsStatus === 'DENIED' || gpsStatus === 'UNAVAILABLE' || gpsStatus === 'TIMEOUT' || gpsStatus === 'UNSUPPORTED'
                      ? 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/30'
                      : 'text-slate-600 dark:text-slate-400 bg-slate-500/10 border-slate-500/30'
                  }`}
                >
                  {liveCoordinates
                    ? `${gpsStatus === 'POOR_SIGNAL' ? 'Weak GPS' : gpsStatus === 'STALE' ? 'Stale GPS' : 'Live GPS'} (${liveCoordinates.lat.toFixed(4)}, ${liveCoordinates.lng.toFixed(4)}${gpsAccuracyMeters !== null ? ` · ±${gpsAccuracyMeters}m` : ''} · ${formatClockTime(gpsLastUpdated)})`
                    : gpsStatus === 'REQUESTING'
                    ? 'Acquiring GPS Signal...'
                    : gpsStatus === 'DENIED'
                    ? 'Location Permission Denied'
                    : gpsStatus === 'UNAVAILABLE'
                    ? 'GPS Position Unavailable'
                    : gpsStatus === 'TIMEOUT'
                    ? 'GPS Timeout'
                    : 'GPS Disconnected'}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                {gpsError
                  ? gpsError
                  : activeLoad
                  ? `${activeLoad.stops[0]?.city}, ${activeLoad.stops[0]?.state} -> ${activeLoad.stops[activeLoad.stops.length - 1]?.city}, ${activeLoad.stops[activeLoad.stops.length - 1]?.state} (${activeLoad.miles} mi)`
                  : 'Open Routes & Fleet to plan multi-stop corridors, inspect GPS trails, or search any address above'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(true);
                setDrawerTab('route');
              }}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-colors whitespace-nowrap flex items-center gap-1.5"
            >
              <RouteIcon className="w-3.5 h-3.5 text-amber-400" />
              <span>Plan Route</span>
            </button>
            <button
              type="button"
              onClick={toggleGPSTracking}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors whitespace-nowrap"
            >
              {isTrackingGPS ? 'Disconnect Live GPS' : 'Connect Live GPS'}
            </button>
          </div>
        </div>

        {/* Selected POI Detail Drawer */}
        {selectedPOI && (
          <div className="absolute top-4 right-4 z-30 w-80 max-w-[calc(100%-2rem)] rounded-2xl bg-slate-900/95 backdrop-blur-md border border-slate-700 p-4 shadow-2xl text-slate-100">
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-mono tracking-wider text-amber-400">
                  {'brand' in selectedPOI
                    ? 'Commercial Truck Stop'
                    : 'status' in selectedPOI && 'highway' in selectedPOI
                    ? 'State Weigh Station'
                    : 'severity' in selectedPOI
                    ? 'NOAA Road & Weather Alert'
                    : 'Live GPS Unit'}
                </span>
                <h4 className="text-sm font-bold text-white mt-0.5">
                  {'name' in selectedPOI
                    ? selectedPOI.name
                    : 'unitNumber' in selectedPOI
                    ? `Unit ${selectedPOI.unitNumber} (${selectedPOI.make} ${selectedPOI.model})`
                    : selectedPOI.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPOI(null)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-slate-800"
              >
                ✕
              </button>
            </div>

            <div className="py-3 text-xs space-y-2">
              {'brand' in selectedPOI && (
                <>
                  <div className="text-slate-300">
                    {selectedPOI.address}, {selectedPOI.city}, {selectedPOI.state}
                  </div>
                  <div className="grid grid-cols-2 gap-2 bg-slate-950 p-2 rounded-lg font-mono">
                    <div>
                      CAT Scale: <span className="text-blue-400 font-bold">{selectedPOI.hasCATScale ? 'YES' : 'NO'}</span>
                    </div>
                    <div>
                      Showers: <span className="text-white font-bold">{selectedPOI.hasShowers ? 'YES' : 'NO'}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-slate-400 pt-1">
                    <span className="flex items-center gap-1 font-mono">
                      <Bed className="w-3.5 h-3.5" /> {selectedPOI.parkingTotalSpots ?? 'N/A'} truck spaces
                    </span>
                    <a href={`tel:${selectedPOI.phone}`} className="flex items-center gap-1 text-amber-400 hover:underline">
                      <Phone className="w-3.5 h-3.5" /> Call
                    </a>
                  </div>
                </>
              )}

              {'status' in selectedPOI && 'highway' in selectedPOI && (
                <div className="text-slate-300">
                  Highway: <b className="text-white">{selectedPOI.highway} {selectedPOI.mileMarker}</b> ({selectedPOI.direction})
                </div>
              )}

              {'severity' in selectedPOI && (
                <>
                  <div className="text-rose-400 font-bold">{selectedPOI.severity} ALERT</div>
                  <div className="text-slate-300">{selectedPOI.description}</div>
                </>
              )}

              {'unitNumber' in selectedPOI && selectedPOI.currentLocation && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2 bg-slate-950 p-2 rounded-lg font-mono text-[11px]">
                    <div>
                      Speed: <span className="text-emerald-400 font-bold">{selectedPOI.currentLocation.speedMph} mph</span>
                    </div>
                    <div>
                      Accuracy:{' '}
                      <span className="text-cyan-300 font-bold">
                        {selectedPOI.currentLocation.accuracyMeters !== undefined
                          ? `±${selectedPOI.currentLocation.accuracyMeters}m`
                          : 'N/A'}
                      </span>
                    </div>
                    <div className="col-span-2">
                      Coords:{' '}
                      <span className="text-slate-200">
                        {selectedPOI.currentLocation.lat.toFixed(5)}, {selectedPOI.currentLocation.lng.toFixed(5)}
                      </span>
                    </div>
                    <div className="col-span-2 text-slate-400">
                      Updated: <span className="text-slate-200">{formatClockTime(selectedPOI.currentLocation.lastUpdated)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLoadTruckGpsTrail(selectedPOI)}
                    className="w-full py-1.5 px-3 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Show GPS Breadcrumb Trail</span>
                  </button>
                </div>
              )}
            </div>

            {'lat' in selectedPOI && (
              <div className="pt-2 border-t border-slate-800">
                <a
                  href={getGoogleMapsNavUrl(selectedPOI.lat, selectedPOI.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Directions in Google Maps</span>
                </a>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Truck Routing Dimensions Modal */}
      {showTruckConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowTruckConfigModal(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">Commercial Truck Routing Specifications</h3>
            <div className="py-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Max Height (Feet)</label>
                  <input
                    type="number"
                    min="10"
                    max="15"
                    value={truckHeightFeet}
                    onChange={(e) => setTruckHeightFeet(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Inches</label>
                  <input
                    type="number"
                    min="0"
                    max="11"
                    value={truckHeightInches}
                    onChange={(e) => setTruckHeightInches(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Gross Vehicle Weight (lbs)</label>
                <input
                  type="number"
                  step="500"
                  min="10000"
                  max="120000"
                  value={grossWeightLbs}
                  onChange={(e) => setGrossWeightLbs(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                />
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span>HazMat Classified Cargo</span>
                <input type="checkbox" checked={hasHazmat} onChange={(e) => setHasHazmat(e.target.checked)} className="w-4 h-4 accent-amber-500" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowTruckConfigModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowTruckConfigModal(false);
                  showToast('SUCCESS', 'Truck Specs Applied', `${truckHeightFeet}'${truckHeightInches}", ${grossWeightLbs} lbs`);
                }}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs"
              >
                Save Specs
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (useLiveGoogleMaps) {
    return (
      <APIProvider
        apiKey={mapsApiKey}
        libraries={['places', 'maps']}
        onError={() => {
          setMapQuotaExceeded(true);
          setMapError('Failed to load Google Maps JavaScript SDK. Showing fallback reference map.');
        }}
      >
        {mapWorkspace}
      </APIProvider>
    );
  }

  return mapWorkspace;
};
