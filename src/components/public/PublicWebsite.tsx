import React, { useState } from 'react';
import { useTrucking } from '../../context/TruckingContext';
import { TruckMap } from '../map/TruckMap';
import {
  Navigation,
  Fuel,
  Clock,
  ArrowRight,
  CheckCircle2,
  Mail,
  ChevronDown,
  Building2,
  ExternalLink,
  PlusCircle,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { PWAInstallButton } from '../common/PWAInstallButton';
import heroSemiImg from '../../assets/images/hero_american_semi_1794424047743.jpg';

export const PublicWebsite: React.FC = () => {
  const {
    setRole,
    setRegistrationModalOpen,
    openRegistrationWithPlan,
    openAuthModal,
    authUser,
    superAdminExists,
    subscriptionPlans,
    cmsConfig,
    showToast,
  } = useTrucking();

  const [activeTab, setActiveTab] = useState<'map' | 'hos' | 'dispatch' | 'ifta'>('map');
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [showContactModal, setShowContactModal] = useState(false);
  const [showLegalModal, setShowLegalModal] = useState<string | null>(null);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactFleetSize, setContactFleetSize] = useState('1-5 Trucks');
  const [contactMessage, setContactMessage] = useState('');

  const handlePortalNavigate = (targetRole: Parameters<typeof setRole>[0]) => {
    if (!authUser) {
      const targetPortal =
        targetRole === 'DISPATCHER'
          ? 'DISPATCHER'
          : targetRole === 'MOBILE_APP' || targetRole === 'DRIVER'
          ? 'DRIVER'
          : 'OWNER';
      openAuthModal('LOGIN', targetPortal);
      return;
    }
    setRole(targetRole);
  };

  const handleAdminFooterClick = () => {
    if (authUser?.role === 'SUPER_ADMIN') {
      setRole('SUPER_ADMIN');
      return;
    }
    openAuthModal(superAdminExists ? 'LOGIN' : 'ADMIN_SETUP', 'SUPER_ADMIN');
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName || !contactEmail) {
      showToast('ERROR', 'Missing Fields', 'Please provide your name and email address.');
      return;
    }
    showToast(
      'INFO',
      'Inquiry Recorded',
      `Thank you ${contactName}. Reach our operations team directly at ${cmsConfig.contactEmail} for enterprise onboarding.`
    );
    setShowContactModal(false);
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  };

  const visiblePlans = subscriptionPlans.filter((p) => p.id !== 'FREE_TRIAL');

  const faqs = [
    {
      q: 'Does HaulPilot 360 support Box Trucks, Hotshots, and Class 8 Semis?',
      a: 'Yes. HaulPilot 360 supports Box Trucks (12ft, 16ft, 20ft, 24ft, 26ft, and custom lengths), Hotshot pickups, 53ft Dry Vans, Reefers, Flatbeds, Step Decks, Power Only, and Tankers with height, weight, and axle configuration tracking.',
    },
    {
      q: 'How does the HOS & DVIR module handle FMCSA regulations?',
      a: 'The system models 70-hour/8-day property-carrying rules, 11-hour driving limits, 14-hour shift windows, and 30-minute break timers, complete with digital pre-trip and post-trip DVIR inspection logging and mechanic defect sign-offs.',
    },
    {
      q: 'How does multi-tenant carrier workspace isolation work?',
      a: 'Each carrier registers an independent SQLite-backed workspace starting with clean 0001 sequential identifiers (HP-DRV-0001, HP-TRK-0001, HP-LD-0001, HP-INV-0001) and zero sample clutter. Users only access records belonging to their authenticated carrier.',
    },
    {
      q: 'How do subscriptions and payments work?',
      a: 'Carriers choose Monthly or Annual billing tiers backed by Stripe Checkout and cryptographic webhook verification. Subscriptions activate only upon verified payment confirmation or configured free-trial policies.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800">
        <div className="absolute inset-0 z-0">
          <img
            src={heroSemiImg}
            alt="American Class 8 Semi-Truck on open highway"
            className="w-full h-full object-cover opacity-35 object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-slate-950/40" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-20 pb-24 lg:pt-28 lg:pb-32">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold mb-6">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span>Commercial Freight Telematics & Carrier Operating System</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight">
              {cmsConfig.heroHeadline}
            </h1>

            <p className="mt-6 text-base sm:text-lg text-slate-300 leading-relaxed font-normal">
              {cmsConfig.heroSubheadline}
            </p>

            {/* Hero CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                onClick={() => setRegistrationModalOpen(true)}
                className="flex items-center gap-2 px-6 py-3.5 rounded-xl bg-amber-500 text-slate-950 font-black text-sm hover:bg-amber-400 transition-all shadow-lg shadow-amber-500/25 whitespace-nowrap"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Register Carrier Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {authUser ? (
                <button
                  onClick={() =>
                    setRole(
                      authUser.role === 'SUPER_ADMIN'
                        ? 'SUPER_ADMIN'
                        : authUser.role === 'DRIVER'
                        ? 'DRIVER'
                        : authUser.role === 'DISPATCHER'
                        ? 'DISPATCHER'
                        : authUser.role === 'STAFF'
                        ? 'ACCOUNTANT'
                        : 'OWNER_DASHBOARD'
                    )
                  }
                  className="flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-900 border border-emerald-500/40 text-emerald-300 font-semibold text-sm hover:bg-slate-800 transition-all shadow-md whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Open My Workspace</span>
                </button>
              ) : (
                <>
                  <button
                    onClick={() => openAuthModal('LOGIN', 'ANY')}
                    className="flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-semibold text-sm hover:bg-slate-800 transition-all shadow-md whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4 text-amber-400" />
                    <span>Sign In to Workspace</span>
                  </button>
                  <button
                    onClick={handleAdminFooterClick}
                    className="flex items-center gap-2 px-4 py-3.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-500 dark:text-rose-300 font-bold text-sm hover:bg-rose-500/20 transition-all shadow-md whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{superAdminExists ? 'Admin Login' : 'Admin Setup'}</span>
                  </button>
                </>
              )}

              <button
                onClick={() => handlePortalNavigate('DISPATCHER')}
                className="flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-semibold text-sm hover:bg-slate-800 transition-all shadow-md whitespace-nowrap"
              >
                <Building2 className="w-4 h-4 text-amber-400" />
                <span>Dispatch Center</span>
              </button>

              <button
                onClick={() => handlePortalNavigate('MOBILE_APP')}
                className="flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-900 border border-purple-500/30 text-purple-300 font-semibold text-sm hover:bg-slate-800 transition-all shadow-md whitespace-nowrap"
              >
                <span>Driver Mobile Suite</span>
              </button>

              <PWAInstallButton variant="outline" />
            </div>

            {/* Platform Capability Strip */}
            <div className="mt-12 pt-8 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-6 text-slate-400 font-mono text-xs">
              <div>
                <div className="text-lg font-bold text-white tabular-nums">12'–53'</div>
                <div className="text-[11px] text-slate-400 font-sans">Box Trucks to Class 8 Semis</div>
              </div>
              <div>
                <div className="text-lg font-bold text-amber-400 tabular-nums">70h / 8d</div>
                <div className="text-[11px] text-slate-400 font-sans">FMCSA HOS & DVIR Engine</div>
              </div>
              <div>
                <div className="text-lg font-bold text-emerald-400 tabular-nums">50 States</div>
                <div className="text-[11px] text-slate-400 font-sans">IFTA Fuel Tax Ledger</div>
              </div>
              <div>
                <div className="text-lg font-bold text-cyan-400 tabular-nums">NOAA + GPS</div>
                <div className="text-[11px] text-slate-400 font-sans">Live Weather & Geolocation</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Map Showcase Section */}
      <section className="py-16 lg:py-24 max-w-7xl mx-auto px-4 sm:px-6 w-full">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-amber-400">Integrated Freight Navigation</div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
              United States Corridor Map & Truck Stop Directory
            </h2>
            <p className="text-sm text-slate-400 mt-2 max-w-2xl">
              Explore Pilot Flying J, Love’s, TA Petro reference stops, weigh station directories, and live browser-permitted GPS + NOAA severe weather advisories.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handlePortalNavigate('COMPANY_FLEET')}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 hover:text-white transition-colors"
            >
              <span>Open Fleet Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="w-full">
          <TruckMap />
        </div>
      </section>

      {/* Platform Capability Preview Tabs */}
      <section className="py-16 bg-slate-900/40 border-y border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <div className="inline-block px-3 py-1 rounded bg-slate-800 border border-slate-700 text-[11px] font-mono text-amber-400 uppercase tracking-wider mb-3">
              Platform Capability Preview
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              Built for Every Role in the American Supply Chain
            </h2>
            <p className="text-sm text-slate-400 mt-2">
              Illustrative workflow preview below. Newly registered carrier workspaces start clean at $0.00 and sequence 0001.
            </p>

            {/* Segmented Tab Controls */}
            <div className="mt-6 inline-flex flex-wrap justify-center items-center p-1 rounded-xl bg-slate-900 border border-slate-800 gap-1">
              <button
                onClick={() => setActiveTab('map')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  activeTab === 'map' ? 'bg-amber-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                Commercial Equipment
              </button>
              <button
                onClick={() => setActiveTab('hos')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  activeTab === 'hos' ? 'bg-amber-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                HOS Clocks & DVIR
              </button>
              <button
                onClick={() => setActiveTab('dispatch')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  activeTab === 'dispatch' ? 'bg-amber-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                Dispatch Command
              </button>
              <button
                onClick={() => setActiveTab('ifta')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  activeTab === 'ifta' ? 'bg-amber-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                Fuel & IFTA Tax
              </button>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 lg:p-8 shadow-2xl">
            {activeTab === 'map' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/10 text-amber-400 font-mono text-xs mb-3">
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Fleet Spec & Equipment Modeling</span>
                  </div>
                  <h3 className="text-xl font-bold text-white">Box Trucks, Hotshots & Class 8 Fleets</h3>
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                    Configure every truck and trailer in your fleet—from 12ft–26ft Box Trucks and Hotshots to 53ft Dry Vans, Reefers, Flatbeds, Step Decks, and Tankers—with clearance height, gross weight, and axle profiles.
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-300">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Box Truck length support (12ft, 16ft, 20ft, 24ft, 26ft & custom)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Real browser GPS telemetry & live NOAA weather alerts when enabled</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Truck stop & weigh station directory across major US interstates</span>
                    </li>
                  </ul>
                  <div className="mt-6">
                    <button
                      onClick={() => handlePortalNavigate('DRIVER')}
                      className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors"
                    >
                      Open Driver Portal
                    </button>
                  </div>
                </div>
                <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 p-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-xs font-mono">
                    <span className="text-slate-400">CAPABILITY PREVIEW · EQUIPMENT MATRIX</span>
                    <span className="text-amber-400">ILLUSTRATIVE</span>
                  </div>
                  <div className="mt-3 space-y-2 text-xs font-mono">
                    <div className="flex justify-between p-2 rounded bg-slate-900">
                      <span className="text-slate-400">Box Truck Lengths:</span>
                      <span className="text-white font-bold">12ft / 16ft / 20ft / 24ft / 26ft</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-slate-900">
                      <span className="text-slate-400">Trailer & Power Types:</span>
                      <span className="text-white font-bold">Dry Van, Reefer, Flatbed, Hotshot</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-slate-900">
                      <span className="text-slate-400">Workspace Unit Sequence:</span>
                      <span className="text-amber-400 font-bold">Starts at HP-TRK-0001</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-slate-900">
                      <span className="text-slate-400">Height / Weight Spec:</span>
                      <span className="text-emerald-400 font-bold">13&apos; 6&quot; / Up to 80,000 lbs</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'hos' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/10 text-amber-400 font-mono text-xs mb-3">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Hours of Service & DVIR</span>
                  </div>
                  <h3 className="text-xl font-bold text-white">FMCSA 70h/8d Clocks & Digital DVIR</h3>
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                    Log duty status transitions, export roadside inspection JSON packages, and file pre-trip/post-trip DVIR checklists with certified mechanic defect sign-offs.
                  </p>
                  <div className="mt-6">
                    <button
                      onClick={() => handlePortalNavigate('DRIVER')}
                      className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors"
                    >
                      Open Driver HOS Clocks
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-center">
                    <span className="text-[10px] uppercase font-mono text-slate-400 block">Driving Limit (Sample)</span>
                    <span className="text-2xl font-bold text-amber-400 font-mono mt-1 block">11:00</span>
                    <span className="text-[10px] text-slate-500">Max Daily Drive</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-center">
                    <span className="text-[10px] uppercase font-mono text-slate-400 block">Shift Window (Sample)</span>
                    <span className="text-2xl font-bold text-white font-mono mt-1 block">14:00</span>
                    <span className="text-[10px] text-slate-500">On-Duty Window</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-center">
                    <span className="text-[10px] uppercase font-mono text-slate-400 block">Weekly Cycle (Sample)</span>
                    <span className="text-2xl font-bold text-emerald-400 font-mono mt-1 block">70:00</span>
                    <span className="text-[10px] text-slate-500">70h / 8-Day Rule</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-center">
                    <span className="text-[10px] uppercase font-mono text-slate-400 block">Break Timer (Sample)</span>
                    <span className="text-2xl font-bold text-cyan-400 font-mono mt-1 block">08:00</span>
                    <span className="text-[10px] text-slate-500">30 Min Break Rule</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'dispatch' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/10 text-amber-400 font-mono text-xs mb-3">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Fleet & Freight Dispatch</span>
                  </div>
                  <h3 className="text-xl font-bold text-white">Sequential Dispatch & BOL/POD Vault</h3>
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                    Every load is assigned sequential workspace tracking numbers (HP-LD-0001 and HP-DSP-0001), driver/unit conflict checks, load-linked messaging, and real BOL/POD file uploads stored in SQLite.
                  </p>
                  <div className="mt-6">
                    <button
                      onClick={() => handlePortalNavigate('DISPATCHER')}
                      className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors"
                    >
                      Enter Dispatch Command
                    </button>
                  </div>
                </div>
                <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 p-4 font-mono text-xs">
                  <div className="text-slate-400 pb-2 border-b border-slate-800 text-[11px]">
                    CAPABILITY PREVIEW · DISPATCH LIFECYCLE
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-white">HP-LD-0001 · HP-DSP-0001</div>
                        <div className="text-[11px] text-slate-400">Available → Dispatched → Loaded → Delivered</div>
                      </div>
                      <span className="px-2 py-1 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                        WORKFLOW
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-white">Real File Attachments</div>
                        <div className="text-[11px] text-slate-400">Rate Cons, BOLs & PODs stored per tenant</div>
                      </div>
                      <span className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        VAULT
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'ifta' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/10 text-amber-400 font-mono text-xs mb-3">
                    <Fuel className="w-3.5 h-3.5" />
                    <span>IFTA, Settlements & Invoicing</span>
                  </div>
                  <h3 className="text-xl font-bold text-white">Automated Ledger & CSV Accounting Exports</h3>
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                    Record diesel purchases by state, approve driver expenses, calculate driver settlements from delivered loads, track 30/60/90+ day A/R aging, and export Chart of Accounts CSV reports.
                  </p>
                  <div className="mt-6">
                    <button
                      onClick={() => handlePortalNavigate('ACCOUNTANT')}
                      className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors"
                    >
                      Open Settlements & Accounting
                    </button>
                  </div>
                </div>
                <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 p-4 font-mono text-xs">
                  <div className="text-slate-400 pb-2 border-b border-slate-800 text-[11px]">
                    CAPABILITY PREVIEW · ACCOUNTING ENGINE
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="flex justify-between p-2 rounded bg-slate-900">
                      <span className="text-slate-400">Driver Settlements:</span>
                      <span className="text-white font-bold">HP-PAY-0001+</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-slate-900">
                      <span className="text-slate-400">Freight Invoices:</span>
                      <span className="text-white font-bold">HP-INV-0001+</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-slate-900">
                      <span className="text-slate-400">Starting Empty Workspace:</span>
                      <span className="text-emerald-400 font-bold">$0.00 Verified</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Dynamic Subscription Pricing Plans */}
      <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 w-full">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="text-xs font-mono uppercase tracking-wider text-amber-400">SaaS Subscriptions</div>
          <h2 className="text-3xl font-extrabold text-white mt-1">Plans for Owner-Operators and Enterprise Fleets</h2>
          <p className="text-sm text-slate-400 mt-2">
            Switch between monthly and annual billing. Verified via Stripe Checkout upon workspace registration.
          </p>

          <div className="mt-6 inline-flex items-center p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              onClick={() => setBillingCycle('MONTHLY')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                billingCycle === 'MONTHLY' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Monthly Billing
            </button>
            <button
              onClick={() => setBillingCycle('ANNUAL')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                billingCycle === 'ANNUAL' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Annual Billing (Save ~17%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {visiblePlans.map((plan) => {
            const displayPrice =
              billingCycle === 'MONTHLY' ? plan.monthlyPrice : Math.round(plan.annualPrice / 12);

            return (
              <div
                key={plan.id}
                className={`rounded-2xl bg-slate-900 p-6 flex flex-col justify-between relative shadow-xl transition-all ${
                  plan.isPopular ? 'border-2 border-amber-500 shadow-amber-500/10' : 'border border-slate-800 hover:border-slate-700'
                }`}
              >
                {plan.isPopular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] uppercase tracking-wider whitespace-nowrap">
                    Most Popular
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">{plan.id}</span>
                    {plan.trialPeriodDays && plan.trialPeriodDays > 0 ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono font-bold">
                        {plan.trialPeriodDays}-Day Trial
                      </span>
                    ) : null}
                  </div>
                  <h3 className="text-2xl font-bold text-white mt-1">{plan.name}</h3>
                  <div className="mt-4 flex items-baseline gap-1">
                    {plan.customPricing ? (
                      <span className="text-3xl font-extrabold text-white font-mono">
                        From ${displayPrice}/mo
                      </span>
                    ) : (
                      <>
                        <span className="text-4xl font-extrabold text-white font-mono">${displayPrice}</span>
                        <span className="text-xs text-slate-400">
                          / mo {billingCycle === 'ANNUAL' ? `($${plan.annualPrice}/yr)` : ''}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-3">{plan.description}</p>

                  <div className="mt-4 p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 flex justify-between">
                    <span>Trucks: {plan.maxTrucks >= 999 ? 'Unlimited' : plan.maxTrucks}</span>
                    <span>Drivers: {plan.maxDrivers >= 999 ? 'Unlimited' : plan.maxDrivers}</span>
                  </div>

                  <ul className="mt-5 space-y-2 text-xs text-slate-300">
                    {plan.includedFeatures.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  onClick={() => openRegistrationWithPlan(plan.id, billingCycle)}
                  className={`mt-8 w-full py-2.5 rounded-xl font-bold text-xs transition-colors ${
                    plan.isPopular
                      ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  Select {plan.name}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Frequently Asked Questions */}
      <section className="py-16 bg-slate-900/30 border-t border-slate-800/80">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="text-center mb-10">
            <h2 className="text-2xl font-bold text-white">Frequently Asked Questions</h2>
            <p className="text-xs text-slate-400 mt-1">Clear answers regarding commercial equipment, isolation, and compliance.</p>
          </div>

          <div className="space-y-3">
            {faqs.map((f, i) => (
              <div
                key={i}
                className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="w-full flex items-center justify-between p-4 text-left font-semibold text-sm text-white hover:text-amber-400 transition-colors"
                >
                  <span>{f.q}</span>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${openFaq === i ? 'rotate-180 text-amber-400' : ''}`} />
                </button>
                {openFaq === i && (
                  <div className="px-4 pb-4 text-xs text-slate-300 leading-relaxed border-t border-slate-800/60 pt-3">
                    {f.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-800/80 bg-slate-950 py-12 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-slate-950 font-bold">
              HP
            </div>
            <div>
              <div className="font-bold text-white">{cmsConfig.brandName}</div>
              <div className="text-[11px] text-slate-400">{cmsConfig.tagline}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <button onClick={() => setShowLegalModal('terms')} className="hover:text-white transition-colors">
              Terms of Service
            </button>
            <button onClick={() => setShowLegalModal('privacy')} className="hover:text-white transition-colors">
              Privacy & GPS Policy
            </button>
            <button onClick={() => setShowLegalModal('compliance')} className="hover:text-white transition-colors">
              FMCSA / DOT Compliance
            </button>
            <button onClick={() => setShowContactModal(true)} className="hover:text-amber-400 font-semibold transition-colors">
              Contact Carrier Operations
            </button>
            <button onClick={handleAdminFooterClick} className="text-slate-400 hover:text-white transition-colors">
              {superAdminExists ? 'Platform Admin' : 'Initialize Platform Admin'}
            </button>
          </div>

          <div className="text-slate-400 font-mono text-[11px]">
            Emergency Rescue: {cmsConfig.emergencyHotline}
          </div>
        </div>
      </footer>

      {/* Contact Sales / Support Modal */}
      {showContactModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowContactModal(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-bold text-white">Contact Carrier Operations</h3>
              </div>
              <button
                onClick={() => setShowContactModal(false)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-slate-800"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleContactSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 font-medium mb-1">Your Full Name *</label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">Work / Dispatch Email *</label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">Fleet Asset Size</label>
                <select
                  value={contactFleetSize}
                  onChange={(e) => setContactFleetSize(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-amber-400 focus:outline-none"
                >
                  <option value="1 Truck (Owner Operator)">1 Truck (Owner Operator)</option>
                  <option value="2-10 Trucks">2-10 Trucks</option>
                  <option value="11-50 Trucks">11-50 Trucks</option>
                  <option value="50+ Trucks Enterprise">50+ Trucks Enterprise</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">Operational Requirements or Message</label>
                <textarea
                  rows={3}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Tell us about your equipment types and dispatch requirements..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowContactModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  Send Inquiry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Legal & Compliance Modal */}
      {showLegalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowLegalModal(null)} />
          <div className="relative w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">
                {showLegalModal === 'terms'
                  ? 'HaulPilot 360 Terms of Service'
                  : showLegalModal === 'privacy'
                  ? 'Privacy, Location & GPS Retention Policy'
                  : 'FMCSA & DOT Regulatory Compliance Notice'}
              </h3>
              <button
                onClick={() => setShowLegalModal(null)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-slate-800"
              >
                ✕
              </button>
            </div>

            <div className="py-4 text-xs text-slate-300 space-y-3 leading-relaxed">
              {showLegalModal === 'terms' && (
                <>
                  <p>
                    <b>1. Commercial Motor Vehicle Operating Agreement:</b> HaulPilot 360 provides routing, dispatch, and compliance assistance software. The commercial motor vehicle operator remains at all times legally responsible for vehicle safety, posted weight limits, bridge height clearances, and adherence to state and federal road restrictions.
                  </p>
                  <p>
                    <b>2. Device Safety While Operating:</b> In accordance with FMCSA 49 CFR Part 392.80 and 392.82, commercial drivers are strictly prohibited from manually typing, texting, or adjusting software settings while the vehicle is in motion.
                  </p>
                  <p>
                    <b>3. Subscription Terms:</b> Services are provided on a monthly or annual cadence with Stripe Checkout verification.
                  </p>
                </>
              )}

              {showLegalModal === 'privacy' && (
                <>
                  <p>
                    <b>1. Explicit Driver GPS Telematics:</b> Live GPS tracking is enabled only when explicitly permitted by the user&apos;s browser/device and shows clear ON/OFF status indicators.
                  </p>
                  <p>
                    <b>2. Tenant Data Isolation:</b> Carrier workspaces are strictly isolated at the database and API layer.
                  </p>
                </>
              )}

              {showLegalModal === 'compliance' && (
                <>
                  <p>
                    <b>1. Hours of Service (49 CFR Part 395):</b> Models standard 70-hour/8-day property-carrying rules and 11-hour driving limits with JSON eRODS export support.
                  </p>
                  <p>
                    <b>2. Driver Vehicle Inspection Reports (49 CFR Part 396.11):</b> Records pre-trip and post-trip inspections and requires mechanic sign-off on flagged defects.
                  </p>
                </>
              )}
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setShowLegalModal(null)}
                className="px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
              >
                Close Policy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
