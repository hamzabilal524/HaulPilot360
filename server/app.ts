import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { db, initDatabase } from './db.ts';
import { requireAuth, requireRoles } from './auth.ts';
import {
  cancelCarrierSubscription,
  createBillingPortalHandler,
  createCheckoutSessionHandler,
  getBillingConfigStatus,
  handleStripeWebhook,
  reactivateCarrierSubscription,
  validateCouponCode,
} from './billing.ts';
import { authRouter } from './routes/auth.ts';
import { operationsRouter } from './routes/operations.ts';
import { adminRouter } from './routes/admin.ts';
import { mapsRouter } from './routes/maps.ts';
import { cronRouter } from './routes/cron.ts';
import { hasValidWeatherCoordinates } from './weather.ts';
let initialized = false;

export function createApp(): express.Express {
  if (!initialized) {
    initDatabase();
    initialized = true;
  }

  const app = express();
  app.set('trust proxy', 1);

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self)');
    next();
  });

  // Raw body parser MUST be mounted before express.json() for Stripe HMAC webhook verification
  app.post(
    ['/api/stripe/webhook', '/api/webhooks/stripe'],
    express.raw({ type: 'application/json' }),
    handleStripeWebhook
  );

  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'HaulPilot 360', database: 'sqlite-wal', timestamp: new Date().toISOString() });
  });

  app.get('/api/public/config', (_req: Request, res: Response) => {
    const cmsRow = db.prepare('SELECT value_json FROM cms_config WHERE key = ?').get('platform') as
      | { value_json: string }
      | undefined;
    let cmsConfig = {};
    try {
      cmsConfig = cmsRow ? JSON.parse(cmsRow.value_json) : {};
    } catch {
      cmsConfig = {};
    }

    const plans = db.prepare('SELECT * FROM subscription_plans WHERE is_active = 1').all().map((p: any) => {
      let features: string[] = [];
      try {
        features = JSON.parse(p.included_features_json);
      } catch {
        features = [];
      }
      return {
        id: p.id,
        name: p.name,
        monthlyPrice: Number(p.monthly_price),
        annualPrice: Number(p.annual_price),
        maxDrivers: Number(p.max_drivers),
        maxTrucks: Number(p.max_trucks),
        trailerLimit: Number(p.trailer_limit),
        employeeLimit: Number(p.employee_limit),
        storageLimitGb: Number(p.storage_limit_gb),
        gpsAccess: Boolean(p.gps_access),
        trialPeriodDays: Number(p.trial_period_days),
        customPricing: Boolean(p.custom_pricing),
        includedFeatures: features,
        description: p.description,
        isPopular: Boolean(p.is_popular),
        isActive: Boolean(p.is_active ?? 1),
      };
    });

    res.json({
      cmsConfig,
      subscriptionPlans: plans,
      billingStatus: getBillingConfigStatus(),
    });
  });

  // Live NOAA National Weather Service Alerts API lookup from real coordinates
  app.get('/api/weather', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!hasValidWeatherCoordinates(req.query.lat, req.query.lng)) {
      res.json({ available: false, alerts: [], reason: 'GPS coordinates required for live weather alerts.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const nwsUrl = `https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lng.toFixed(4)}`;
      const response = await fetch(nwsUrl, {
        headers: {
          'User-Agent': 'HaulPilot360-Operations/1.0 (operations@haulpilot360.com)',
          Accept: 'application/geo+json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        res.json({ available: false, alerts: [], reason: `NWS weather feed HTTP ${response.status}` });
        return;
      }

      const data = (await response.json()) as { features?: Array<{ id?: string; properties?: Record<string, any> }> };
      const alerts = (data.features || []).slice(0, 6).map((f, idx) => {
        const p = f.properties || {};
        const sevRaw = String(p.severity || '').toLowerCase();
        const severity = sevRaw === 'extreme' || sevRaw === 'severe' ? 'CRITICAL' : sevRaw === 'moderate' ? 'WARNING' : 'ADVISORY';
        const eventName = String(p.event || 'Weather Advisory');
        const type = eventName.toLowerCase().includes('wind')
          ? 'HIGH_WIND'
          : eventName.toLowerCase().includes('winter') || eventName.toLowerCase().includes('snow') || eventName.toLowerCase().includes('ice')
          ? 'SNOW_ICE'
          : eventName.toLowerCase().includes('flood')
          ? 'FLOOD'
          : 'SEVERE_STORM';
        return {
          id: f.id || `nws-${idx}`,
          type,
          title: eventName,
          corridor: String(p.areaDesc || 'Current GPS Area'),
          severity,
          description: String(p.headline || p.description || '').slice(0, 260),
          recommendedAction: String(p.instruction || 'Monitor local road advisories and adjust commercial driving speed.').slice(0, 180),
          lat,
          lng,
          source: 'NOAA National Weather Service',
        };
      });

      res.json({ available: true, alerts, fetchedAt: new Date().toISOString() });
    } catch {
      res.json({ available: false, alerts: [], reason: 'Weather feed unreachable or timed out.' });
    } finally {
      clearTimeout(timer);
    }
  });

  // Billing routes
  app.get('/api/billing/status', (_req: Request, res: Response) => {
    res.json(getBillingConfigStatus());
  });

  app.post('/api/billing/validate-coupon', (req: Request, res: Response) => {
    const { code } = req.body as { code?: string };
    const valid = validateCouponCode(String(code || ''));
    if (!valid) {
      res.status(404).json({ valid: false, error: 'Discount code is invalid, inactive, or expired.' });
      return;
    }
    res.json({ valid: true, discount: valid });
  });

  app.post('/api/billing/checkout', requireAuth, requireRoles('OWNER', 'SUPER_ADMIN'), createCheckoutSessionHandler);
  app.post('/api/billing/portal', requireAuth, requireRoles('OWNER', 'SUPER_ADMIN'), createBillingPortalHandler);
  app.post('/api/billing/cancel', requireAuth, requireRoles('OWNER', 'SUPER_ADMIN'), cancelCarrierSubscription);
  app.post('/api/billing/reactivate', requireAuth, requireRoles('OWNER', 'SUPER_ADMIN'), reactivateCarrierSubscription);

  // Domain routers
  app.use('/api/maps', mapsRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/cron', cronRouter);
  app.use('/api', operationsRouter);

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[HaulPilot Server Error]', err);
    res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
  });

  return app;
}
