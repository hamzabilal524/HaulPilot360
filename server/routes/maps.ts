import express from 'express';
import type { Request, Response } from 'express';
import { db } from '../db.ts';
import { rateLimitAuth, requireAuth } from '../auth.ts';

export const mapsRouter = express.Router();

export interface NormalizedGeocodeResult {
  placeId: string;
  formattedAddress: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  lat: number;
  lng: number;
  locationType?: string;
}

function cleanMapsKey(raw: string | undefined): string {
  const k = (raw || '').trim();
  if (!k || /^MY_[A-Z0-9_]+$/i.test(k)) return '';
  return /^AIza[A-Za-z0-9_-]{20,}$/.test(k) ? k : '';
}

function getServerMapsApiKey(): { serverKey: string; browserKey: string } {
  const envServerKey = cleanMapsKey(process.env.GOOGLE_MAPS_API_KEY);
  const envViteKey = cleanMapsKey(process.env.VITE_GOOGLE_MAPS_API_KEY);

  let cmsKey = '';
  try {
    const cmsRow = db.prepare('SELECT value_json FROM cms_config WHERE key = ?').get('platform') as
      | { value_json: string }
      | undefined;
    if (cmsRow) {
      const parsed = JSON.parse(cmsRow.value_json) as { googleMapsApiKey?: string };
      cmsKey = cleanMapsKey(parsed.googleMapsApiKey);
    }
  } catch {
    cmsKey = '';
  }

  const browserKey = cmsKey || envViteKey;
  const serverKey = envServerKey || envViteKey || cmsKey;
  return { serverKey, browserKey };
}

function extractAddressComponent(
  components: Array<{ long_name: string; short_name: string; types: string[] }> | undefined,
  type: string,
  useShort = false
): string {
  if (!components) return '';
  const match = components.find((c) => c.types.includes(type));
  if (!match) return '';
  return useShort ? match.short_name : match.long_name;
}

function normalizeGeocodeItem(item: Record<string, any>): NormalizedGeocodeResult {
  const components = item.address_components as
    | Array<{ long_name: string; short_name: string; types: string[] }>
    | undefined;
  const streetNumber = extractAddressComponent(components, 'street_number');
  const route = extractAddressComponent(components, 'route');
  const subpremise = extractAddressComponent(components, 'subpremise');
  const city =
    extractAddressComponent(components, 'locality') ||
    extractAddressComponent(components, 'sublocality_level_1') ||
    extractAddressComponent(components, 'administrative_area_level_2');
  const state = extractAddressComponent(components, 'administrative_area_level_1', true);
  const zip = extractAddressComponent(components, 'postal_code');
  const country = extractAddressComponent(components, 'country', true);

  const streetLine = [streetNumber, route].filter(Boolean).join(' ').trim();
  const fullStreet = subpremise ? `${streetLine} #${subpremise}`.trim() : streetLine;

  return {
    placeId: String(item.place_id || ''),
    formattedAddress: String(item.formatted_address || ''),
    address: fullStreet || String(item.formatted_address || '').split(',')[0]?.trim() || '',
    city,
    state,
    zip,
    country,
    lat: Number(item.geometry?.location?.lat ?? 0),
    lng: Number(item.geometry?.location?.lng ?? 0),
    locationType: item.geometry?.location_type ? String(item.geometry.location_type) : undefined,
  };
}

mapsRouter.get('/status', (_req: Request, res: Response) => {
  const { serverKey, browserKey } = getServerMapsApiKey();
  res.json({
    browserKeyConfigured: Boolean(browserKey),
    serverGeocodingConfigured: Boolean(serverKey),
    mode: serverKey && browserKey ? 'live' : serverKey ? 'server_only' : 'unconfigured',
  });
});

mapsRouter.get('/geocode', requireAuth, rateLimitAuth(60_000, 90), async (req: Request, res: Response) => {
  const { serverKey } = getServerMapsApiKey();
  if (!serverKey) {
    res.status(503).json({
      available: false,
      error:
        'Google Maps API key is not configured on the server (set GOOGLE_MAPS_API_KEY or VITE_GOOGLE_MAPS_API_KEY, or configure it in Super Admin CMS). You may enter address and coordinates manually.',
    });
    return;
  }

  const addressQuery = String(req.query.address || '').trim();
  const latParam = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
  const lngParam = req.query.lng !== undefined ? Number(req.query.lng) : NaN;
  const hasCoords = !Number.isNaN(latParam) && !Number.isNaN(lngParam);

  if (!addressQuery && !hasCoords) {
    res.status(400).json({
      available: false,
      error: 'Provide an address query (?address=...) or coordinates (?lat=...&lng=...).',
    });
    return;
  }

  if (hasCoords && (latParam < -90 || latParam > 90 || lngParam < -180 || lngParam > 180)) {
    res.status(400).json({
      available: false,
      error: 'Latitude must be between -90 and 90, and longitude between -180 and 180.',
    });
    return;
  }

  const params = new URLSearchParams({ key: serverKey });
  if (addressQuery) {
    params.set('address', addressQuery);
  } else {
    params.set('latlng', `${latParam},${lngParam}`);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const response = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      res.status(502).json({
        available: false,
        error: `Google Geocoding service returned HTTP ${response.status}.`,
      });
      return;
    }

    const data = (await response.json()) as {
      status?: string;
      error_message?: string;
      results?: Array<Record<string, any>>;
    };

    if (data.status === 'ZERO_RESULTS') {
      res.status(404).json({
        available: true,
        results: [],
        error: 'No matching location was found for that query.',
      });
      return;
    }

    if (data.status !== 'OK') {
      res.status(502).json({
        available: false,
        status: data.status,
        error:
          data.error_message ||
          `Google Geocoding error (${data.status || 'UNKNOWN'}). Verify Geocoding API is enabled and key restrictions permit server requests.`,
      });
      return;
    }

    const results = (data.results || []).slice(0, 6).map(normalizeGeocodeItem);
    res.json({
      available: true,
      results,
    });
  } catch (err) {
    res.status(502).json({
      available: false,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Location lookup timed out while contacting Google Geocoding API.'
          : 'Unable to reach Google Geocoding service.',
    });
  }
});

function decodeEncodedPolyline(encoded: string): Array<{ lat: number; lng: number }> {
  if (!encoded) return [];
  const path: Array<{ lat: number; lng: number }> = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    path.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return path;
}

interface RoutePointInput {
  lat?: number;
  lng?: number;
  address?: string;
  via?: boolean;
}

function toRoutesWaypoint(point: RoutePointInput | string | undefined): Record<string, any> | null {
  if (!point) return null;
  if (typeof point === 'string') {
    const trimmed = point.trim();
    return trimmed ? { address: trimmed } : null;
  }
  const hasCoords =
    typeof point.lat === 'number' &&
    typeof point.lng === 'number' &&
    !Number.isNaN(point.lat) &&
    !Number.isNaN(point.lng) &&
    (point.lat !== 0 || point.lng !== 0);

  if (hasCoords) {
    return {
      ...(point.via ? { via: true } : {}),
      location: {
        latLng: {
          latitude: Number(point.lat),
          longitude: Number(point.lng),
        },
      },
    };
  }
  if (point.address && point.address.trim()) {
    return {
      ...(point.via ? { via: true } : {}),
      address: point.address.trim(),
    };
  }
  return null;
}

function formatDurationSeconds(sec: number): string {
  const totalMins = Math.max(1, Math.round(sec / 60));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

mapsRouter.post('/directions', requireAuth, rateLimitAuth(60_000, 60), async (req: Request, res: Response) => {
  const { serverKey } = getServerMapsApiKey();
  if (!serverKey) {
    res.status(503).json({
      available: false,
      error:
        'Google Maps API key is not configured on the server (set GOOGLE_MAPS_API_KEY or VITE_GOOGLE_MAPS_API_KEY, or configure it in Super Admin CMS).',
    });
    return;
  }

  const { origin, destination, intermediates, avoidTolls, avoidHighways } = req.body as {
    origin?: RoutePointInput | string;
    destination?: RoutePointInput | string;
    intermediates?: Array<RoutePointInput | string>;
    avoidTolls?: boolean;
    avoidHighways?: boolean;
  };

  const originWp = toRoutesWaypoint(origin);
  const destWp = toRoutesWaypoint(destination);
  if (!originWp || !destWp) {
    res.status(400).json({
      available: false,
      error: 'Valid origin and destination locations (coordinates or address) are required.',
    });
    return;
  }

  const intermediateWps = Array.isArray(intermediates)
    ? intermediates.map((wp) => toRoutesWaypoint(wp)).filter((wp): wp is Record<string, any> => Boolean(wp))
    : [];

  if (intermediateWps.length > 25) {
    res.status(400).json({
      available: false,
      error: 'Maximum of 25 intermediate stops supported per route calculation.',
    });
    return;
  }

  const payload: Record<string, any> = {
    origin: originWp,
    destination: destWp,
    travelMode: 'DRIVE',
    routingPreference: 'TRAFFIC_AWARE',
    computeAlternativeRoutes: false,
    routeModifiers: {
      avoidTolls: Boolean(avoidTolls),
      avoidHighways: Boolean(avoidHighways),
      avoidFerries: true,
    },
    languageCode: 'en-US',
    units: 'IMPERIAL',
  };
  if (intermediateWps.length > 0) {
    payload.intermediates = intermediateWps;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': serverKey,
        'X-Goog-FieldMask':
          'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.distanceMeters,routes.legs.duration',
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const data = (await response.json()) as {
      error?: { message?: string; status?: string };
      routes?: Array<{
        distanceMeters?: number;
        duration?: string;
        polyline?: { encodedPolyline?: string };
        legs?: Array<{ distanceMeters?: number; duration?: string }>;
      }>;
    };

    if (!response.ok || data.error) {
      res.status(502).json({
        available: false,
        error:
          data.error?.message ||
          `Google Routes API error (HTTP ${response.status}). Verify Routes API is enabled on your GCP project.`,
      });
      return;
    }

    const primary = data.routes?.[0];
    if (!primary) {
      res.status(404).json({
        available: true,
        error: 'No drivable route found between the specified stops.',
      });
      return;
    }

    const distanceMeters = Number(primary.distanceMeters || 0);
    const durationSeconds = Number(String(primary.duration || '0s').replace(/[^0-9.]/g, '')) || 0;
    const encodedPolyline = String(primary.polyline?.encodedPolyline || '');
    const path = decodeEncodedPolyline(encodedPolyline);
    const legs = (primary.legs || []).map((leg, idx) => {
      const lm = Number(leg.distanceMeters || 0);
      const ls = Number(String(leg.duration || '0s').replace(/[^0-9.]/g, '')) || 0;
      return {
        legIndex: idx,
        distanceMeters: lm,
        distanceMiles: Number((lm / 1609.344).toFixed(1)),
        durationSeconds: ls,
        durationText: formatDurationSeconds(ls),
      };
    });

    res.json({
      available: true,
      distanceMeters,
      distanceMiles: Number((distanceMeters / 1609.344).toFixed(1)),
      durationSeconds,
      durationText: formatDurationSeconds(durationSeconds),
      encodedPolyline,
      path,
      legs,
      commercialTruckNotice:
        'Calculated via Google Routes API (DRIVE). Always verify bridge height clearances, axle weight limits, and hazmat restrictions.',
    });
  } catch (err) {
    res.status(502).json({
      available: false,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Route calculation timed out contacting Google Routes API.'
          : 'Unable to reach Google Routes API service.',
    });
  }
});
