import React, { useState, useEffect } from 'react';
import { useTrucking } from '../../context/TruckingContext';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { PasswordInput } from '../common/PasswordInput';
import {
  RefreshCw,
  Save,
  Key,
  CreditCard,
  Download,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { SuperAdminBillingControl } from './SuperAdminBillingControl';

export const SuperAdminCMS: React.FC = () => {
  const {
    authUser,
    superAdminExists,
    setRole,
    openAuthModal,
    changePassword,
    cmsConfig,
    updateCMSConfig,
    resetAllData,
    adminTotals,
    integrationsStatus,
    auditLogs,
    carriers,
    updateCarrierBranding,
    createCarrierAndInviteOwner,
    refreshAdminOverview,
    showToast,
  } = useTrucking();

  const [activeTab, setActiveTab] = useState<'billing' | 'carriers' | 'branding' | 'integrations' | 'system'>('billing');
  const [selectedBrandingCarrierId, setSelectedBrandingCarrierId] = useState("");
  const [carrierBrandName, setCarrierBrandName] = useState("");
  const [carrierLogoUrl, setCarrierLogoUrl] = useState("");
  const [carrierPrimaryColor, setCarrierPrimaryColor] = useState("#101C2C");
  const [carrierAccentColor, setCarrierAccentColor] = useState("#2563EB");
  const [savingCarrierBranding, setSavingCarrierBranding] = useState(false);
  const [newCarrier, setNewCarrier] = useState({
    companyName: '',
    ownerName: '',
    ownerEmail: '',
    phone: '',
    dotNumber: '',
    mcNumber: '',
    address: '',
    city: '',
    state: '',
    zip: '',
    fleetSize: '1 Power Unit',
    businessType: 'OWNER_OPERATOR_FLEET',
  });
  const [creatingCarrier, setCreatingCarrier] = useState(false);
  const [createdInviteUrl, setCreatedInviteUrl] = useState('');
  const [createdInviteEmailSent, setCreatedInviteEmailSent] = useState(false);

  // Form fields for CMS synchronized with SQLite
  const [brandName, setBrandName] = useState(cmsConfig.brandName);
  const [tagline, setTagline] = useState(cmsConfig.tagline);
  const [heroHeadline, setHeroHeadline] = useState(cmsConfig.heroHeadline);
  const [heroSubheadline, setHeroSubheadline] = useState(cmsConfig.heroSubheadline);
  const [emergencyHotline, setEmergencyHotline] = useState(cmsConfig.emergencyHotline);
  const [contactEmail, setContactEmail] = useState(cmsConfig.contactEmail);
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState(cmsConfig.googleMapsApiKey || '');

  useEffect(() => {
    setBrandName(cmsConfig.brandName);
    setTagline(cmsConfig.tagline);
    setHeroHeadline(cmsConfig.heroHeadline);
    setHeroSubheadline(cmsConfig.heroSubheadline);
    setEmergencyHotline(cmsConfig.emergencyHotline);
    setContactEmail(cmsConfig.contactEmail);
    setGoogleMapsApiKey(cmsConfig.googleMapsApiKey || '');
  }, [cmsConfig]);

  useEffect(() => {
    if (authUser?.role === 'SUPER_ADMIN') {
      refreshAdminOverview();
    }
  }, [authUser?.role, refreshAdminOverview]);

  useEffect(() => {
    if (carriers.length === 0) {
      setSelectedBrandingCarrierId("");
      return;
    }

    const selectedCarrier = carriers.find((carrier) => carrier.id === selectedBrandingCarrierId) || carriers[0];
    if (!selectedCarrier) return;

    if (selectedCarrier.id !== selectedBrandingCarrierId) {
      setSelectedBrandingCarrierId(selectedCarrier.id);
    }
    setCarrierBrandName(selectedCarrier.brandName || selectedCarrier.name || "");
    setCarrierLogoUrl(selectedCarrier.logoUrl || "");
    setCarrierPrimaryColor(selectedCarrier.primaryColor || "#101C2C");
    setCarrierAccentColor(selectedCarrier.accentColor || "#2563EB");
  }, [carriers, selectedBrandingCarrierId]);

  const [showResetModal, setShowResetModal] = useState(false);
  const [currentAdminPw, setCurrentAdminPw] = useState('');
  const [newAdminPw, setNewAdminPw] = useState('');
  const [confirmAdminPw, setConfirmAdminPw] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  const handleSaveCMS = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateCMSConfig({
      brandName,
      tagline,
      heroHeadline,
      heroSubheadline,
      emergencyHotline,
      contactEmail,
      googleMapsApiKey,
    });
  };

  const handleSaveCarrierBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBrandingCarrierId) {
      showToast('ERROR', 'No Carrier Selected', 'Select a carrier before saving branding.');
      return;
    }
    setSavingCarrierBranding(true);
    try {
      await updateCarrierBranding(selectedBrandingCarrierId, {
        brandName: carrierBrandName.trim(),
        logoUrl: carrierLogoUrl.trim(),
        primaryColor: carrierPrimaryColor,
        accentColor: carrierAccentColor,
      });
    } finally {
      setSavingCarrierBranding(false);
    }
  };

  const handleCreateCarrier = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatedInviteUrl('');

    if (!newCarrier.companyName.trim() || !newCarrier.ownerName.trim() || !newCarrier.ownerEmail.trim()) {
      showToast('ERROR', 'Required Fields Missing', 'Company name, owner name, and owner email are required.');
      return;
    }

    setCreatingCarrier(true);
    try {
      const result = await createCarrierAndInviteOwner({
        ...newCarrier,
        companyName: newCarrier.companyName.trim(),
        ownerName: newCarrier.ownerName.trim(),
        ownerEmail: newCarrier.ownerEmail.trim().toLowerCase(),
      });

      if (result.ok) {
        setCreatedInviteUrl(result.inviteUrl || '');
        setCreatedInviteEmailSent(Boolean(result.emailSent));
        setNewCarrier({
          companyName: '',
          ownerName: '',
          ownerEmail: '',
          phone: '',
          dotNumber: '',
          mcNumber: '',
          address: '',
          city: '',
          state: '',
          zip: '',
          fleetSize: '1 Power Unit',
          businessType: 'OWNER_OPERATOR_FLEET',
        });
      }
    } finally {
      setCreatingCarrier(false);
    }
  };
  const integrationsList = [
    {
      name: 'SQLite WAL Persistent Database',
      category: 'Transactional Multi-Tenant Storage',
      configured: integrationsStatus?.sqliteDatabase ?? true,
      details: 'Primary data store for carriers, users, fleet assets, loads, documents, and billing.',
    },
    {
      name: 'Stripe Checkout & Customer Portal',
      category: 'Recurring SaaS Subscriptions',
      configured: Boolean(integrationsStatus?.stripeBilling),
      details: integrationsStatus?.stripeBilling
        ? 'STRIPE_SECRET_KEY detected on backend.'
        : 'Requires STRIPE_SECRET_KEY & STRIPE_PUBLISHABLE_KEY environment variables.',
    },
    {
      name: 'Stripe HMAC-SHA256 Webhook Engine',
      category: 'Payment Event Verification',
      configured: Boolean(integrationsStatus?.stripeWebhooks),
      details: integrationsStatus?.stripeWebhooks
        ? 'STRIPE_WEBHOOK_SECRET active for /api/stripe/webhook.'
        : 'Requires STRIPE_WEBHOOK_SECRET to verify live Stripe events.',
    },
    {
      name: 'SMTP Transactional Email',
      category: 'Verification & Billing Alerts',
      configured: Boolean(integrationsStatus?.smtpEmail),
      details: integrationsStatus?.smtpEmail
        ? 'SMTP_URL configured for live email dispatch.'
        : 'Requires SMTP_URL environment variable for external email delivery.',
    },
    {
      name: 'Google Maps Platform',
      category: 'Maps, Geocoding & Corridor Views',
      configured: Boolean(integrationsStatus?.googleMaps || import.meta.env.VITE_GOOGLE_MAPS_API_KEY),
      details: 'Client Maps JS SDK initialization and server/CMS key management.',
    },
    {
      name: 'QuickBooks Online OAuth 2.0',
      category: 'External GL Accounting Sync',
      configured: Boolean(integrationsStatus?.quickBooks),
      details: integrationsStatus?.quickBooks
        ? 'QUICKBOOKS_CLIENT_ID detected.'
        : 'Requires QUICKBOOKS_CLIENT_ID & QUICKBOOKS_CLIENT_SECRET (local CSV export remains active).',
    },
  ];

  if (authUser?.role !== 'SUPER_ADMIN') {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-4 shadow-xl">
          <ShieldCheck className="w-10 h-10 text-rose-400 mx-auto" />
          <h2 className="text-xl font-extrabold text-white">Super Administrator Access Required</h2>
          <p className="text-xs text-slate-400">
            Platform CMS, billing plan management, and operational database reset controls are restricted to authenticated Super Administrators.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
            <button
              type="button"
              onClick={() => openAuthModal(superAdminExists ? 'LOGIN' : 'ADMIN_SETUP', 'SUPER_ADMIN')}
              className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
            >
              {superAdminExists ? 'Sign In as Super Admin' : 'Initialize Super Admin Account'}
            </button>
            <button
              type="button"
              onClick={() => setRole(authUser ? 'OWNER_DASHBOARD' : 'PUBLIC')}
              className="px-5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs hover:bg-slate-700"
            >
              Return to {authUser ? 'Carrier Dashboard' : 'Public Website'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase font-mono tracking-wider text-rose-400 font-bold">PLATFORM GOVERNANCE</span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30">
              SUPER ADMINISTRATOR
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-white mt-1">HaulPilot 360 System Command & CMS</h2>
          <p className="text-xs text-slate-400 mt-1">
            Platform CMS branding, real integration readiness checks, SQLite backup downloads, audit logs, and clean reset controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href="/api/admin/backup"
            download
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 hover:text-white hover:bg-slate-700 font-semibold text-xs transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>Download SQLite Backup (.db)</span>
          </a>

          <button
            onClick={() => setShowResetModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-950/40 border border-rose-800 text-rose-300 hover:bg-rose-900/60 font-semibold text-xs transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Clean Operational Reset (0001)</span>
          </button>
        </div>
      </div>

      {/* System Health Strip (Live SQLite Totals) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-[11px] text-slate-400 font-mono">TOTAL COMPANIES</div>
          <div className="text-2xl font-extrabold text-white font-mono mt-1">{adminTotals?.carriers ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {adminTotals?.activeCompanies ?? 0} Active · {adminTotals?.suspendedCompanies ?? 0} Suspended
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-[11px] text-slate-400 font-mono">SUBSCRIPTIONS</div>
          <div className="text-2xl font-extrabold text-emerald-400 font-mono mt-1">
            {adminTotals?.activeSubscriptions ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {adminTotals?.trialing ?? 0} Trial · {adminTotals?.expiredSubscriptions ?? 0} Expired
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-[11px] text-slate-400 font-mono">USERS & DRIVERS</div>
          <div className="text-2xl font-extrabold text-amber-400 font-mono mt-1">{adminTotals?.users ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{adminTotals?.drivers ?? 0} Enrolled Drivers</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-[11px] text-slate-400 font-mono">FLEET ASSETS</div>
          <div className="text-2xl font-extrabold text-cyan-400 font-mono mt-1">{adminTotals?.trucks ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{adminTotals?.loads ?? 0} Platform Loads</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-[11px] text-slate-400 font-mono">PAYMENT TXNS</div>
          <div className="text-2xl font-extrabold text-emerald-400 font-mono mt-1">
            {adminTotals?.successfulPayments ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {adminTotals?.failedPayments ?? 0} Failed · {adminTotals?.refunds ?? 0} Refunds
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
          <div className="text-[11px] text-slate-400 font-mono">REVENUE COLLECTED</div>
          <div className="text-2xl font-extrabold text-[#FFAA4C] font-mono mt-1">
            ${(adminTotals?.totalRevenueCollected ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            ${(adminTotals?.totalRefunded ?? 0).toLocaleString()} Refunded
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('billing')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 ${
            activeTab === 'billing' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>SaaS Billing, Plans & Webhooks</span>
        </button>
        <button
          onClick={() => setActiveTab('carriers')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${
            activeTab === 'carriers' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Create / Provision Carrier
        </button>        <button
          onClick={() => setActiveTab('branding')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${
            activeTab === 'branding' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Branding & Public Website CMS
        </button>
        <button
          onClick={() => setActiveTab('integrations')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${
            activeTab === 'integrations' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Integration Readiness & API Keys
        </button>
        <button
          onClick={() => setActiveTab('system')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${
            activeTab === 'system' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
          }`}
        >
          Security & Audit Log ({auditLogs.length})
        </button>
      </div>

      {/* Tab 0: SaaS Billing Control */}
      {activeTab === 'billing' && <SuperAdminBillingControl />}
      {/* Manual Carrier Provisioning */}
      {activeTab === 'carriers' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div>
            <h3 className="text-lg font-extrabold text-white">Create Carrier Workspace</h3>
            <p className="text-xs text-slate-400 mt-1">
              Create a separate carrier workspace and invite its owner to set a password.
            </p>
          </div>

          <form onSubmit={handleCreateCarrier} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { key: 'companyName', label: 'Company Name *', required: true },
                { key: 'ownerName', label: 'Owner Full Name *', required: true },
                { key: 'ownerEmail', label: 'Owner Email *', required: true },
                { key: 'phone', label: 'Phone Number' },
                { key: 'dotNumber', label: 'USDOT Number' },
                { key: 'mcNumber', label: 'MC Number' },
                { key: 'address', label: 'Street Address' },
                { key: 'city', label: 'City' },
                { key: 'state', label: 'State' },
                { key: 'zip', label: 'ZIP Code' },
              ].map((field) => (
                <label key={field.key} className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300">{field.label}</span>
                  <input
                    type="text"
                    required={field.required}
                    value={newCarrier[field.key as keyof typeof newCarrier]}
                    onChange={(e) => setNewCarrier((prev) => ({
                      ...prev,
                      [field.key]: e.target.value,
                    }))}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm outline-none focus:border-amber-500"
                  />
                </label>
              ))}

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-300">Fleet Size</span>
                <select
                  value={newCarrier.fleetSize}
                  onChange={(e) => setNewCarrier((prev) => ({ ...prev, fleetSize: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                >
                  {['1 Power Unit', '2-5 Power Units', '6-10 Power Units', '11-25 Power Units', '26-50 Power Units', '51+ Power Units'].map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-300">Business Type</span>
                <select
                  value={newCarrier.businessType}
                  onChange={(e) => setNewCarrier((prev) => ({ ...prev, businessType: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                >
                  <option value="OWNER_OPERATOR_FLEET">Owner Operator / Fleet</option>
                  <option value="MOTOR_CARRIER">Motor Carrier</option>
                  <option value="FLEET">Fleet</option>
                </select>
              </label>
            </div>

            <div className="flex justify-end border-t border-slate-800 pt-4">
              <button
                type="submit"
                disabled={creatingCarrier}
                className="px-6 py-3 rounded-xl bg-amber-500 text-slate-950 font-extrabold text-xs hover:bg-amber-400 disabled:opacity-50"
              >
                {creatingCarrier ? 'Creating Carrier...' : 'Create Carrier & Invite Owner'}
              </button>
            </div>
          </form>

          {createdInviteUrl && (
            <div className="border border-emerald-700/50 bg-emerald-950/20 rounded-xl p-4 space-y-3">
              <h4 className="text-sm font-bold text-emerald-300">Carrier Workspace Created</h4>
              <p className="text-xs text-slate-300">
                {createdInviteEmailSent
                  ? 'The owner invitation email was sent successfully.'
                  : 'Email was not sent. Share this invitation link with the owner manually.'}
              </p>
              <label className="block text-xs text-slate-400">Owner Invitation Link</label>
              <input
                readOnly
                value={createdInviteUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdInviteUrl)
                    .then(() => showToast('SUCCESS', 'Link Copied', 'Invitation link copied to clipboard.'))
                    .catch(() => showToast('ERROR', 'Copy Failed', 'Select and copy the invitation link manually.'));
                }}
                className="px-4 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs font-bold hover:bg-slate-700"
              >
                Copy Invitation Link
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab 1: Branding CMS */}
      {activeTab === 'branding' && (
        <>
        <form onSubmit={handleSaveCMS} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 text-xs">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white">Dynamic Business & CMS Customization</h3>
            <p className="text-slate-400">All changes persist directly into SQLite and update public marketing views immediately.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-400 font-medium mb-1">Platform Brand Name</label>
              <input
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-bold"
              />
            </div>

            <div>
              <label className="block text-slate-400 font-medium mb-1">Official Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-400 font-medium mb-1">Homepage Headline</label>
            <input
              type="text"
              value={heroHeadline}
              onChange={(e) => setHeroHeadline(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-semibold"
            />
          </div>

          <div>
            <label className="block text-slate-400 font-medium mb-1">Homepage Subheadline</label>
            <textarea
              rows={3}
              value={heroSubheadline}
              onChange={(e) => setHeroSubheadline(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-400 font-medium mb-1">Emergency 24/7 Heavy Tow & Rescue Hotline</label>
              <input
                type="text"
                value={emergencyHotline}
                onChange={(e) => setEmergencyHotline(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-amber-400 font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-400 font-medium mb-1">Operations Contact Email</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex justify-end">
            <button
              type="submit"
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition-colors shadow-md shadow-amber-500/20"
            >
              <Save className="w-4 h-4" />
              <span>Save CMS Changes</span>
            </button>
          </div>

        </form>
        <form onSubmit={handleSaveCarrierBranding} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 text-xs">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white">Carrier White-Label Branding</h3>
            <p className="text-slate-400">Set each carrier brand name, logo, and colors independently.</p>
          </div>
          {carriers.length === 0 ? (
            <p className="text-amber-300">No carrier accounts are available yet.</p>
          ) : (
            <>
              <div>
                <label className="block text-slate-400 font-medium mb-1">Select Carrier</label>
                <select value={selectedBrandingCarrierId} onChange={(e) => setSelectedBrandingCarrierId(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white">
                  {carriers.map((carrier) => <option key={carrier.id} value={carrier.id}>{carrier.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 font-medium mb-1">Brand Name</label>
                <input type="text" required maxLength={80} value={carrierBrandName} onChange={(e) => setCarrierBrandName(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
              </div>
              <div>
                <label className="block text-slate-400 font-medium mb-1">Logo URL (HTTPS)</label>
                <input type="text" maxLength={2048} value={carrierLogoUrl} onChange={(e) => setCarrierLogoUrl(e.target.value)} placeholder="https://example.com/logo.png" className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-400 font-medium mb-1">Primary Color</label>
                  <div className="flex items-center gap-3"><input type="color" value={carrierPrimaryColor} onChange={(e) => setCarrierPrimaryColor(e.target.value)} className="h-10 w-16 rounded bg-slate-950 border border-slate-700" /><span className="text-white">{carrierPrimaryColor}</span></div>
                </div>
                <div>
                  <label className="block text-slate-400 font-medium mb-1">Accent Color</label>
                  <div className="flex items-center gap-3"><input type="color" value={carrierAccentColor} onChange={(e) => setCarrierAccentColor(e.target.value)} className="h-10 w-16 rounded bg-slate-950 border border-slate-700" /><span className="text-white">{carrierAccentColor}</span></div>
                </div>
              </div>
              <div className="flex justify-end border-t border-slate-800 pt-4">
                <button type="submit" disabled={savingCarrierBranding || carriers.length === 0} className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold rounded-lg flex items-center gap-2">
                  <Save size={14} />
                  {savingCarrierBranding ? 'Saving Branding...' : 'Save Carrier Branding'}
                </button>
              </div>
            </>
          )}
        </form>
        </>
      )}

      {/* Tab 2: Integrations */}
      {activeTab === 'integrations' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Google Maps Platform Credentials</h3>
                <p className="text-slate-400">Configure or override the official Google Maps API key.</p>
              </div>
              <Key className="w-5 h-5 text-amber-400" />
            </div>

            <div className="space-y-2">
              <label className="block text-slate-400 font-medium">Google Maps API Key (VITE_GOOGLE_MAPS_API_KEY)</label>
              <PasswordInput
                placeholder="AIzaSy... (leave blank to use environment key)"
                value={googleMapsApiKey}
                onChange={(e) => setGoogleMapsApiKey(e.target.value)}
                inputClassName="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
              />
              <span className="text-[11px] text-slate-500 block">
                Maps key powers live satellite/map tiles, Places autocomplete, and corridor plotting.
              </span>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => updateCMSConfig({ googleMapsApiKey })}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
              >
                Apply Maps Key
              </button>
            </div>
          </div>

          {/* Real Integration Status List */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 text-xs">
            <h3 className="text-sm font-bold text-white border-b border-slate-800 pb-3">
              Server Integration Readiness Check
            </h3>
            <div className="space-y-3">
              {integrationsList.map((item, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-xs">{item.name}</span>
                      <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                        {item.category}
                      </span>
                    </div>
                    <div className="text-slate-400 mt-1">{item.details}</div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded text-[10px] font-bold font-mono whitespace-nowrap self-start md:self-auto ${
                      item.configured
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {item.configured ? 'CONFIGURED' : 'NOT CONFIGURED'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Live Security & Audit Log + Super Admin Password Change */}
      {activeTab === 'system' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (newAdminPw !== confirmAdminPw) {
                showToast('ERROR', 'Password Mismatch', 'New password and confirmation must match.');
                return;
              }
              setChangingPw(true);
              const ok = await changePassword(currentAdminPw, newAdminPw);
              setChangingPw(false);
              if (ok) {
                setCurrentAdminPw('');
                setNewAdminPw('');
                setConfirmAdminPw('');
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 text-xs"
          >
            <div className="border-b border-slate-800 pb-3 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#F28C28]" />
              <h3 className="text-sm font-bold text-white">Change Super Administrator Password</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Current Password *</label>
                <PasswordInput
                  required
                  value={currentAdminPw}
                  onChange={(e) => setCurrentAdminPw(e.target.value)}
                  inputClassName="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">New Password (Min 8 chars) *</label>
                <PasswordInput
                  required
                  minLength={8}
                  value={newAdminPw}
                  onChange={(e) => setNewAdminPw(e.target.value)}
                  inputClassName="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Confirm New Password *</label>
                <PasswordInput
                  required
                  minLength={8}
                  value={confirmAdminPw}
                  onChange={(e) => setConfirmAdminPw(e.target.value)}
                  inputClassName="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={changingPw}
                className="px-5 py-2 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black disabled:opacity-50"
              >
                {changingPw ? 'Updating...' : 'Update Super Admin Password'}
              </button>
            </div>
          </form>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 text-xs font-mono">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white font-sans flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                System Security & Compliance Audit Ledger
              </h3>
              <span className="text-[11px] text-slate-400">Live SQLite audit_logs</span>
            </div>

            {auditLogs.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-slate-950 border border-dashed border-slate-800 text-slate-400 font-sans">
                No audit log entries recorded yet.
              </div>
            ) : (
              <div className="space-y-2 text-slate-300 max-h-[500px] overflow-y-auto">
                {auditLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <span className="text-slate-500 mr-2">[{new Date(entry.createdAt).toISOString()}]</span>
                      <span className="text-white font-bold">{entry.action}</span>
                      {entry.userEmail && <span className="text-amber-400 ml-2">by {entry.userEmail}</span>}
                      {entry.details && <div className="text-slate-400 text-[11px] mt-0.5 font-sans">{entry.details}</div>}
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-400 text-[10px] self-start sm:self-center">
                      {entry.resourceType}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      <ConfirmationModal
        isOpen={showResetModal}
        title="Execute Clean Operational Reset?"
        message="This will remove all non-admin carrier workspaces, drivers, trucks, loads, invoices, settlements, and reset sequential counters back to 0001. Super Admin accounts and plan pricing remain preserved."
        confirmLabel="Yes, Clean Reset to 0001"
        onConfirm={async () => {
          const ok = await resetAllData();
          if (ok) setShowResetModal(false);
        }}
        onCancel={() => setShowResetModal(false)}
      />
    </div>
  );
};
