import React, { useState, useEffect, useRef, useCallback } from 'react';
import { APIProvider, Map as GoogleMapView, AdvancedMarker, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  MapPin,
  Search,
  Loader2,
  AlertTriangle,
  Crosshair,
  ChevronDown,
  ChevronUp,
  Edit3,
  Check,
  Navigation,
} from 'lucide-react';

export interface SelectedLocationValue {
  facilityName?: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  lat: number;
  lng: number;
}

interface LocationSearchPickerProps {
  label: string;
  value: SelectedLocationValue;
  onChange: (next: SelectedLocationValue) => void;
  apiKey?: string;
  placeholder?: string;
  accentColor?: 'emerald' | 'amber' | 'blue';
  showFacilityInput?: boolean;
  compact?: boolean;
  insideProvider?: boolean;
}

interface PlaceSuggestionItem {
  id: string;
  primaryText: string;
  secondaryText: string;
  prediction: any;
}

function getValidBrowserMapsKey(propKey?: string): string {
  const key = (propKey || (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '').trim();
  return /^AIza[A-Za-z0-9_-]{20,}$/.test(key) ? key : '';
}

function parsePlaceAddressComponents(
  components: Array<Record<string, any>> | undefined,
  formattedAddress: string
) {
  const findComp = (type: string, preferShort = false): string => {
    if (!components) return '';
    const found = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
    if (!found) return '';
    if (preferShort) {
      return String(found.shortText || found.short_name || found.longText || found.long_name || '');
    }
    return String(found.longText || found.long_name || found.shortText || found.short_name || '');
  };

  const streetNumber = findComp('street_number');
  const route = findComp('route');
  const city =
    findComp('locality') ||
    findComp('sublocality_level_1') ||
    findComp('administrative_area_level_2');
  const state = findComp('administrative_area_level_1', true);
  const zip = findComp('postal_code');
  const street = [streetNumber, route].filter(Boolean).join(' ').trim();

  return {
    address: street || formattedAddress.split(',')[0]?.trim() || formattedAddress,
    city,
    state,
    zip,
  };
}

interface PlacesAutocompleteFieldProps {
  query: string;
  onQueryChange: (val: string) => void;
  onPlaceSelected: (loc: SelectedLocationValue) => void;
  onError: (msg: string | null) => void;
  placeholder: string;
}

const PlacesAutocompleteField: React.FC<PlacesAutocompleteFieldProps> = ({
  query,
  onQueryChange,
  onPlaceSelected,
  onError,
  placeholder,
}) => {
  const placesLib = useMapsLibrary('places');
  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const tokenRef = useRef<any>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lastSelectedTextRef = useRef<string>('');

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = query.trim();
    if (trimmed.length < 2 || (lastSelectedTextRef.current && trimmed === lastSelectedTextRef.current)) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        if (!tokenRef.current) {
          tokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const response = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: tokenRef.current,
        });
        if (cancelled) return;
        const items: PlaceSuggestionItem[] = (response.suggestions || [])
          .filter((s: any) => Boolean(s.placePrediction))
          .slice(0, 6)
          .map((s: any, idx: number) => ({
            id: String(s.placePrediction.placeId || idx),
            primaryText: String(s.placePrediction.mainText?.text || s.placePrediction.text?.text || ''),
            secondaryText: String(s.placePrediction.secondaryText?.text || ''),
            prediction: s.placePrediction,
          }));
        setSuggestions(items);
        setDropdownOpen(items.length > 0);
        onError(null);
      } catch (err) {
        if (cancelled) return;
        setSuggestions([]);
        onError(
          err instanceof Error
            ? `Places Autocomplete unavailable: ${err.message}. You can use Server Lookup or manual entry below.`
            : 'Places Autocomplete unavailable. Check Google Places API (New) permissions.'
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [placesLib, query, onError]);

  const handleSelectSuggestion = async (item: PlaceSuggestionItem) => {
    setDropdownOpen(false);
    setLoading(true);
    try {
      const place = item.prediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
      });
      const lat = typeof place.location?.lat === 'function' ? place.location.lat() : Number(place.location?.lat || 0);
      const lng = typeof place.location?.lng === 'function' ? place.location.lng() : Number(place.location?.lng || 0);
      const formattedAddress = String(place.formattedAddress || `${item.primaryText}${item.secondaryText ? `, ${item.secondaryText}` : ''}`);
      const parsed = parsePlaceAddressComponents(place.addressComponents, formattedAddress);
      const facility =
        place.displayName && !formattedAddress.startsWith(String(place.displayName))
          ? String(place.displayName)
          : undefined;

      lastSelectedTextRef.current = formattedAddress.trim();
      onQueryChange(formattedAddress);
      onPlaceSelected({
        facilityName: facility,
        address: parsed.address,
        city: parsed.city,
        state: parsed.state,
        zip: parsed.zip,
        lat,
        lng,
      });
      onError(null);
      if (placesLib) {
        tokenRef.current = new placesLib.AutocompleteSessionToken();
      }
    } catch (err) {
      onError(
        err instanceof Error
          ? `Could not load place details: ${err.message}`
          : 'Could not retrieve coordinates for the selected place.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={wrapperRef} className="relative flex-1">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-amber-500 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setDropdownOpen(true);
          }}
          onFocus={() => suggestions.length > 0 && setDropdownOpen(true)}
          placeholder={placeholder}
          className="w-full pl-8 pr-8 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
        />
        {loading && <Loader2 className="w-3.5 h-3.5 text-amber-500 animate-spin absolute right-2.5" />}
      </div>

      {dropdownOpen && suggestions.length > 0 && (
        <ul className="absolute z-40 mt-1 w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {suggestions.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => handleSelectSuggestion(s)}
                className="w-full text-left px-3 py-2 hover:bg-amber-50 dark:hover:bg-slate-800 transition-colors flex items-start gap-2"
              >
                <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{s.primaryText}</div>
                  {s.secondaryText && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{s.secondaryText}</div>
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

export const LocationSearchPicker: React.FC<LocationSearchPickerProps> = ({
  label,
  value,
  onChange,
  apiKey,
  placeholder = 'Search any US address, city, ZIP, truck stop, warehouse...',
  accentColor = 'amber',
  showFacilityInput = true,
  compact = false,
  insideProvider = false,
}) => {
  const browserMapsKey = getValidBrowserMapsKey(apiKey);
  const [searchText, setSearchText] = useState(
    [value.address, value.city, value.state, value.zip].filter(Boolean).join(', ')
  );
  const [showMap, setShowMap] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mapQuotaError, setMapQuotaError] = useState(false);
  const [geocodeCandidates, setGeocodeCandidates] = useState<Array<SelectedLocationValue & { formattedAddress: string }>>([]);

  useEffect(() => {
    const handleQuota = () => {
      setMapQuotaError(true);
      setErrorMsg('Google Maps quota or key authorization error occurred. Check API billing/restrictions or enter address manually.');
    };
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const hasCoords =
    typeof value.lat === 'number' &&
    typeof value.lng === 'number' &&
    !Number.isNaN(value.lat) &&
    !Number.isNaN(value.lng) &&
    (value.lat !== 0 || value.lng !== 0);

  const runServerGeocode = useCallback(
    async (params: { address?: string; lat?: number; lng?: number }) => {
      setLookupLoading(true);
      setErrorMsg(null);
      setGeocodeCandidates([]);
      try {
        const qs = new URLSearchParams();
        if (params.address) qs.set('address', params.address);
        if (params.lat !== undefined && params.lng !== undefined) {
          qs.set('lat', String(params.lat));
          qs.set('lng', String(params.lng));
        }
        const res = await fetch(`/api/maps/geocode?${qs.toString()}`, { credentials: 'include' });
        const data = await res.json();
        if (!res.ok || !data.results?.length) {
          setErrorMsg(data.error || 'Location lookup could not find a matching address.');
          if (params.lat !== undefined && params.lng !== undefined) {
            onChange({
              ...value,
              lat: params.lat,
              lng: params.lng,
            });
          }
          return;
        }

        const primary = data.results[0];
        const nextVal: SelectedLocationValue = {
          facilityName: value.facilityName,
          address: primary.address || value.address,
          city: primary.city || '',
          state: primary.state || '',
          zip: primary.zip || '',
          lat: Number(primary.lat),
          lng: Number(primary.lng),
        };
        onChange(nextVal);
        setSearchText(primary.formattedAddress || [nextVal.address, nextVal.city, nextVal.state].filter(Boolean).join(', '));
        if (data.results.length > 1) {
          setGeocodeCandidates(data.results);
        }
      } catch {
        setErrorMsg('Network error reaching server geocoding endpoint. Enter address fields manually.');
      } finally {
        setLookupLoading(false);
      }
    },
    [onChange, value]
  );

  const badgeStyle =
    accentColor === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
      : accentColor === 'blue'
      ? 'text-blue-600 dark:text-blue-400 border-blue-500/30 bg-blue-500/10'
      : 'text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/10';

  const mapCenter = hasCoords ? { lat: value.lat, lng: value.lng } : { lat: 39.8283, lng: -98.5795 };
  const mapZoom = hasCoords ? 14 : 4;

  return (
    <div className="p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${badgeStyle}`}>
            <MapPin className="w-3 h-3" /> {label}
          </span>
          {hasCoords && (
            <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <Check className="w-3 h-3" /> {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowMap((s) => !s)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-amber-500 transition-colors"
          >
            <Crosshair className="w-3 h-3 text-amber-500" />
            <span>{showMap ? 'Hide Map Pin' : 'Pick on Map'}</span>
            {showMap ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={() => setShowManual((m) => !m)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-amber-500 transition-colors"
          >
            <Edit3 className="w-3 h-3" />
            <span>{showManual ? 'Hide Fields' : 'Manual Entry'}</span>
          </button>
        </div>
      </div>

      {showFacilityInput && (
        <input
          type="text"
          value={value.facilityName || ''}
          onChange={(e) => onChange({ ...value, facilityName: e.target.value })}
          placeholder="Facility / Shipper / Receiver / Truck Stop Name (Optional)"
          className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
        />
      )}

      {/* Search bar: Uses Google Places Autocomplete (New) when browser key active + server geocode lookup button */}
      <div className="flex flex-col sm:flex-row gap-2">
        {browserMapsKey && !mapQuotaError ? (
          insideProvider ? (
            <PlacesAutocompleteField
              query={searchText}
              onQueryChange={setSearchText}
              onPlaceSelected={(nextLoc) => {
                onChange({
                  ...nextLoc,
                  facilityName: nextLoc.facilityName || value.facilityName || '',
                });
              }}
              onError={setErrorMsg}
              placeholder={placeholder}
            />
          ) : (
            <APIProvider
              apiKey={browserMapsKey}
              libraries={['places', 'maps']}
              onError={() => {
                setMapQuotaError(true);
                setErrorMsg('Failed to load Google Maps JS SDK. Use Find Address or Manual Entry below.');
              }}
            >
              <PlacesAutocompleteField
                query={searchText}
                onQueryChange={setSearchText}
                onPlaceSelected={(nextLoc) => {
                  onChange({
                    ...nextLoc,
                    facilityName: nextLoc.facilityName || value.facilityName || '',
                  });
                }}
                onError={setErrorMsg}
                placeholder={placeholder}
              />
            </APIProvider>
          )
        ) : (
          <div className="relative flex-1 flex items-center">
            <Search className="w-3.5 h-3.5 text-amber-500 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchText.trim()) {
                  e.preventDefault();
                  runServerGeocode({ address: searchText.trim() });
                }
              }}
              placeholder={placeholder}
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
            />
          </div>
        )}

        <button
          type="button"
          disabled={lookupLoading || !searchText.trim()}
          onClick={() => runServerGeocode({ address: searchText.trim() })}
          className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
        >
          {lookupLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
          <span>Find Address</span>
        </button>
      </div>

      {!browserMapsKey && (
        <div className="flex items-start gap-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-700 dark:text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Live Google Maps Autocomplete requires a valid browser API key (configure in Super Admin CMS or <code>VITE_GOOGLE_MAPS_API_KEY</code>). Use <strong>Find Address</strong> (server lookup) or <strong>Manual Entry</strong> below.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-700 dark:text-rose-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {geocodeCandidates.length > 1 && (
        <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
          <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
            Multiple matches — select exact location:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {geocodeCandidates.map((cand, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  onChange({
                    facilityName: value.facilityName,
                    address: cand.address,
                    city: cand.city,
                    state: cand.state,
                    zip: cand.zip,
                    lat: cand.lat,
                    lng: cand.lng,
                  });
                  setSearchText(cand.formattedAddress);
                  setGeocodeCandidates([]);
                }}
                className="px-2 py-1 rounded text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-amber-500"
              >
                {cand.formattedAddress}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Selected Location Readout */}
      {(value.address || value.city || value.state || hasCoords) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-[11px]">
          <div className="text-slate-800 dark:text-slate-200 truncate">
            <span className="font-semibold">Selected:</span>{' '}
            {[value.address, value.city, value.state, value.zip].filter(Boolean).join(', ') || 'Coordinates only'}
          </div>
          {hasCoords && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${value.lat},${value.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-600 dark:text-amber-400 hover:underline font-mono text-[10px]"
            >
              GPS: {value.lat.toFixed(4)}, {value.lng.toFixed(4)}
            </a>
          )}
        </div>
      )}

      {/* Interactive Mini-Map for Direct Click & Draggable Marker Pin */}
      {showMap && (
        <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-900">
          {browserMapsKey && !mapQuotaError ? (
            <div className={compact ? 'h-44 w-full' : 'h-56 w-full'}>
              {insideProvider ? (
                <GoogleMapView
                  center={mapCenter}
                  zoom={mapZoom}
                  mapId="DEMO_MAP_ID"
                  gestureHandling="greedy"
                  style={{ width: '100%', height: '100%' }}
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  onClick={(ev) => {
                    const latLng = ev.detail?.latLng;
                    if (!latLng) return;
                    const lat = Number(latLng.lat);
                    const lng = Number(latLng.lng);
                    runServerGeocode({ lat, lng });
                  }}
                >
                  {hasCoords && (
                    <AdvancedMarker
                      position={{ lat: value.lat, lng: value.lng }}
                      draggable
                      onDragEnd={(ev) => {
                        const pos = ev.latLng;
                        if (!pos) return;
                        const lat = typeof pos.lat === 'function' ? pos.lat() : Number(pos.lat);
                        const lng = typeof pos.lng === 'function' ? pos.lng() : Number(pos.lng);
                        runServerGeocode({ lat, lng });
                      }}
                      title="Drag pin to adjust exact pickup/delivery location"
                    />
                  )}
                </GoogleMapView>
              ) : (
                <APIProvider
                  apiKey={browserMapsKey}
                  libraries={['places', 'maps']}
                  onError={() => {
                    setMapQuotaError(true);
                    setErrorMsg('Failed to load Google Maps JS SDK. Use Find Address or Manual Entry below.');
                  }}
                >
                  <GoogleMapView
                    center={mapCenter}
                    zoom={mapZoom}
                    mapId="DEMO_MAP_ID"
                    gestureHandling="greedy"
                    style={{ width: '100%', height: '100%' }}
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    onClick={(ev) => {
                      const latLng = ev.detail?.latLng;
                      if (!latLng) return;
                      const lat = Number(latLng.lat);
                      const lng = Number(latLng.lng);
                      runServerGeocode({ lat, lng });
                    }}
                  >
                    {hasCoords && (
                      <AdvancedMarker
                        position={{ lat: value.lat, lng: value.lng }}
                        draggable
                        onDragEnd={(ev) => {
                          const pos = ev.latLng;
                          if (!pos) return;
                          const lat = typeof pos.lat === 'function' ? pos.lat() : Number(pos.lat);
                          const lng = typeof pos.lng === 'function' ? pos.lng() : Number(pos.lng);
                          runServerGeocode({ lat, lng });
                        }}
                        title="Drag pin to adjust exact pickup/delivery location"
                      />
                    )}
                  </GoogleMapView>
                </APIProvider>
              )}
            </div>
          ) : (
            <div className="p-4 text-xs text-slate-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Interactive pin-drop map is unavailable without a valid browser Google Maps API key.</span>
            </div>
          )}
          <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-900 text-[10px] text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
            Click anywhere on the map to drop a pin, or drag the marker to refine coordinates.
          </div>
        </div>
      )}

      {/* Manual Address + Coordinate Fields Fallback */}
      {(showManual || (!value.city && !value.state && !browserMapsKey)) && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
          <input
            type="text"
            value={value.address}
            onChange={(e) => onChange({ ...value, address: e.target.value })}
            placeholder="Street Address"
            className="sm:col-span-5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={value.city}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
            placeholder="City *"
            className="sm:col-span-3 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="text"
            maxLength={3}
            value={value.state}
            onChange={(e) => onChange({ ...value, state: e.target.value.toUpperCase() })}
            placeholder="ST *"
            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white uppercase font-mono"
          />
          <input
            type="text"
            value={value.zip}
            onChange={(e) => onChange({ ...value, zip: e.target.value })}
            placeholder="ZIP"
            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-mono"
          />
          <div className="sm:col-span-6">
            <input
              type="number"
              step="any"
              value={value.lat || ''}
              onChange={(e) => onChange({ ...value, lat: Number(e.target.value || 0) })}
              placeholder="Latitude (e.g. 32.7767)"
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-mono"
            />
          </div>
          <div className="sm:col-span-6">
            <input
              type="number"
              step="any"
              value={value.lng || ''}
              onChange={(e) => onChange({ ...value, lng: Number(e.target.value || 0) })}
              placeholder="Longitude (e.g. -96.7970)"
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-mono"
            />
          </div>
        </div>
      )}
    </div>
  );
};
