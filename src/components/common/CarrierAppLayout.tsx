import React, { useState } from 'react';
import { useTrucking, UserRole } from '../../context/TruckingContext';
import {
  TrendingUp,
  Navigation,
  Building2,
  Truck,
  Layers,
  ChevronDown,
  ChevronRight,
  DollarSign,
  FileText,
  Calendar,
  FileSpreadsheet,
  Users,
  Film,
  Lock,
  PlusCircle,
  Building,
  ShieldCheck,
  Smartphone,
  Sun,
  Moon,
  Bell,
  Menu,
  X,
  Clock,
  Radio,
  Fuel,
  LogOut,
  CreditCard,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { canAccessPortal } from '../../utils/rbac';

interface NavGroup {
  name: string;
  items: {
    key: UserRole;
    label: string;
    icon: React.ReactNode;
    badge?: string;
  }[];
}

export const CarrierAppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    role,
    setRole,
    authUser,
    logout,
    setAuthModalOpen,
    setAuthModalMode,
    activeCarrier,
    carriers,
    switchCarrier,
    isDark,
    toggleTheme,
    setRegistrationModalOpen,
    setShowTruckIntro,
    renewals,
    invoices,
    loads,
    trucks,
    cmsConfig,
  } = useTrucking();
  const carrierBrandName = activeCarrier.brandName?.trim() || activeCarrier.name || cmsConfig.brandName || 'HaulPilot 360';
  const carrierPrimaryColor = /^#[0-9A-Fa-f]{6}$/.test(activeCarrier.primaryColor || '') ? activeCarrier.primaryColor : '#101C2C';
  const carrierAccentColor = /^#[0-9A-Fa-f]{6}$/.test(activeCarrier.accentColor || '') ? activeCarrier.accentColor : '#2563EB';
  const carrierInitials = carrierBrandName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [carrierDropdownOpen, setCarrierDropdownOpen] = useState(false);

  // Expanded groups state for collapsible categories
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    'Command & Executive': true,
    'Fleet & Dispatch': true,
    'Financial Command': true,
    'Safety & Compliance': true,
    'Driver & Mobile': true,
  });

  const toggleGroup = (groupName: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupName]: !prev[groupName],
    }));
  };

  // Urgent alerts count
  const urgentRenewals = renewals.filter((r) => r.daysRemaining <= 30);
  const overdueInvoices = invoices.filter((i) => i.status === 'OVERDUE');
  const alertCount = urgentRenewals.length + overdueInvoices.length;

  const ALL_NAV_GROUPS: NavGroup[] = [
    {
      name: 'Command & Executive',
      items: [
        {
          key: 'OWNER_DASHBOARD',
          label: 'Executive Overview',
          icon: <TrendingUp className="w-4 h-4 text-[#F28C28]" />,
        },
        {
          key: 'COMPANY_FLEET',
          label: 'Live Fleet Radar & GPS',
          icon: <Radio className="w-4 h-4 text-cyan-400" />,
          badge: `${trucks.filter((t) => t.status === 'ACTIVE').length} Live`,
        },
      ],
    },
    {
      name: 'Fleet & Dispatch',
      items: [
        {
          key: 'DISPATCHER',
          label: 'Loads & Dispatch',
          icon: <Navigation className="w-4 h-4 text-indigo-400" />,
          badge: `${loads.filter((l) => l.status === 'IN_TRANSIT' || l.status === 'DISPATCHED').length}`,
        },
        {
          key: 'COMPANY_FLEET',
          label: 'Power Units & Trailers',
          icon: <Truck className="w-4 h-4 text-blue-400" />,
        },
        {
          key: 'DRIVER',
          label: 'Drivers & Qualifications',
          icon: <Users className="w-4 h-4 text-amber-400" />,
        },
      ],
    },
    {
      name: 'Financial Command',
      items: [
        {
          key: 'INVOICES_AR',
          label: 'Invoices & A/R Aging',
          icon: <FileText className="w-4 h-4 text-emerald-400" />,
          badge: overdueInvoices.length > 0 ? `${overdueInvoices.length} Overdue` : undefined,
        },
        {
          key: 'INSURANCE_FACTORING',
          label: 'Factoring Schedules',
          icon: <FileSpreadsheet className="w-4 h-4 text-teal-400" />,
        },
        {
          key: 'INSURANCE_FACTORING',
          label: 'Insurance Management',
          icon: <ShieldCheck className="w-4 h-4 text-indigo-300" />,
        },
        {
          key: 'PER_UNIT_PROFIT',
          label: 'Per-Unit Earnings P&L',
          icon: <DollarSign className="w-4 h-4 text-[#FFAA4C]" />,
        },
        {
          key: 'ACCOUNTANT',
          label: 'Driver Pay & Settlements',
          icon: <Layers className="w-4 h-4 text-teal-500" />,
        },
        {
          key: 'QUICKBOOKS_REPORTS',
          label: 'Reports & QuickBooks GL',
          icon: <Building className="w-4 h-4 text-cyan-400" />,
        },
        {
          key: 'BILLING',
          label: 'Customer Billing & Plan',
          icon: <CreditCard className="w-4 h-4 text-emerald-400" />,
          badge: activeCarrier.planId,
        },
      ],
    },
    {
      name: 'Safety & Compliance',
      items: [
        {
          key: 'SAFETY_MANAGER',
          label: 'FMCSA Safety & DVIR',
          icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />,
        },
        {
          key: 'RENEWALS',
          label: 'Renewal Dashboard',
          icon: <Calendar className="w-4 h-4 text-rose-400" />,
          badge: urgentRenewals.length > 0 ? `${urgentRenewals.length} Due` : undefined,
        },
        {
          key: 'OWNER_OPERATOR',
          label: 'IFTA Fuel Tax & Ledger',
          icon: <Fuel className="w-4 h-4 text-amber-400" />,
        },
      ],
    },
    {
      name: 'Partners & CRM',
      items: [
        {
          key: 'BROKER_CRM',
          label: 'Broker CRM & Ratings',
          icon: <Users className="w-4 h-4 text-orange-400" />,
        },
      ],
    },
    {
      name: 'Driver & Mobile',
      items: [
        {
          key: 'MOBILE_APP',
          label: 'Driver Mobile PWA',
          icon: <Smartphone className="w-4 h-4 text-purple-400" />,
          badge: 'Weather Island',
        },
        {
          key: 'DRIVER',
          label: 'Driver In-Cab Portal',
          icon: <Truck className="w-4 h-4 text-blue-400" />,
        },
        {
          key: 'OWNER_OPERATOR',
          label: 'Owner-Operator Hub',
          icon: <Layers className="w-4 h-4 text-emerald-400" />,
        },
      ],
    },
    ...(authUser?.role === 'SUPER_ADMIN'
      ? [
          {
            name: 'Administration',
            items: [
              {
                key: 'SUPER_ADMIN' as UserRole,
                label: 'Super Admin & Brand CMS',
                icon: <Building2 className="w-4 h-4 text-rose-500" />,
              },
            ],
          },
        ]
      : []),
  ];

  const NAV_GROUPS: NavGroup[] = ALL_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessPortal(authUser?.role, item.key)),
  })).filter((group) => group.items.length > 0);

  const currentDateFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="min-h-screen bg-[#0B1420] text-slate-100 flex flex-col font-sans transition-colors">
      
      {/* EXECUTIVE TOP HEADER BAR */}
      <header className="sticky top-0 z-40 w-full backdrop-blur border-b border-slate-800 h-16 flex items-center justify-between px-4 sm:px-6 shadow-md" style={{ backgroundColor: carrierPrimaryColor }}>
        
        {/* Left: Hamburger & Carrier Identity */}
        <div className="flex items-center gap-3">
          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            className="p-2 rounded-lg text-slate-400 hover:text-white md:hidden"
          >
            {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {/* Desktop Sidebar Toggle */}
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden md:flex p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title={sidebarCollapsed ? 'Expand Navigation Sidebar' : 'Collapse Sidebar'}
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Carrier Info with Workspace Selector */}
          <div className="relative">
            <button
              onClick={() => setCarrierDropdownOpen(!carrierDropdownOpen)}
              className="flex items-center gap-2.5 text-left p-1.5 rounded-xl hover:bg-slate-800/80 transition-colors group"
            >
              <div className="w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden text-white font-black text-xs shadow-md" style={{ backgroundColor: carrierAccentColor }}>
                {activeCarrier.logoUrl ? <img src={activeCarrier.logoUrl} alt={carrierBrandName + ' logo'} className="w-full h-full object-contain" /> : carrierInitials}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-white text-sm tracking-tight group-hover:text-[#FFAA4C] transition-colors truncate max-w-[180px] sm:max-w-[240px]">
                    {carrierBrandName}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-white" />
                </div>
                <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
                  <span>DOT #{activeCarrier.dotNumber}</span>
                  <span>·</span>
                  <span>MC #{activeCarrier.mcNumber}</span>
                  <span className="hidden sm:inline">·</span>
                  <span className="hidden sm:inline text-slate-300">{activeCarrier.city}, {activeCarrier.state}</span>
                </div>
              </div>
            </button>

            {/* Carrier Workspace Dropdown */}
            {carrierDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setCarrierDropdownOpen(false)} />
                <div className="absolute left-0 mt-2 w-72 rounded-2xl bg-[#101C2C] border border-slate-700 shadow-2xl py-2 z-50 text-xs animate-fadeIn">
                  <div className="px-3 py-1.5 text-[10px] font-mono uppercase text-slate-400 font-bold border-b border-slate-800">
                    Switch Carrier Workspace
                  </div>
                  {carriers.map((car) => (
                    <button
                      key={car.id}
                      onClick={() => {
                        switchCarrier(car.id);
                        setCarrierDropdownOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-800 transition-colors ${
                        car.id === activeCarrier.id ? 'bg-[#F28C28]/10 text-[#FFAA4C] font-bold' : 'text-slate-300'
                      }`}
                    >
                      <div>
                        <span className="block font-semibold">{car.name}</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          DOT #{car.dotNumber} · {car.city}, {car.state}
                        </span>
                      </div>
                      {car.id === activeCarrier.id && (
                        <span className="w-2 h-2 rounded-full bg-[#F28C28]" />
                      )}
                    </button>
                  ))}
                  <div className="pt-1 mt-1 border-t border-slate-800 px-2">
                    <button
                      onClick={() => {
                        setCarrierDropdownOpen(false);
                        setRegistrationModalOpen(true);
                      }}
                      className="w-full py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[#FFAA4C] font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      Register New Carrier
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Center: Live Date & Time HUD (Desktop) */}
        <div className="hidden lg:flex items-center gap-4 text-xs font-mono text-slate-400">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 border border-slate-800">
            <Clock className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>{currentDateFormatted}</span>
          </div>

          <div className="flex items-center gap-1.5 text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-[11px] font-bold">
              {authUser ? `${authUser.name} (${authUser.role})` : 'CARRIER WORKSPACE'}
            </span>
          </div>
          {authUser && !authUser.emailVerified && (
            <button
              onClick={() => {
                setAuthModalMode('VERIFY');
                setAuthModalOpen(true);
              }}
              className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold"
            >
              Verify Email
            </button>
          )}
        </div>

        {/* Right: Quick Actions, Subscription, Alerts & Profile */}
        <div className="flex items-center gap-2.5">
          {/* Top Quick Actions (Section 6) */}
          <div className="hidden xl:flex items-center gap-2">
            <button
              onClick={() => setRole('DISPATCHER')}
              className="px-2.5 py-1.5 rounded-lg bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black text-xs uppercase tracking-wider flex items-center gap-1 shadow-md shadow-orange-500/10 transition-all"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Dispatch Load
            </button>

            <button
              onClick={() => setRole('COMPANY_FLEET')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1 transition-colors"
            >
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
              Fleet Radar
            </button>
          </div>

          {/* PWA Install Button (visible on mobile, tablet & desktop) */}
          <PWAInstallButton variant="compact" />

          {/* Subscription Tier Badge */}
          <button
            onClick={() => setRole('BILLING')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/10 border border-orange-500/30 text-[#FFAA4C] text-[11px] font-mono font-bold hover:bg-orange-500/20 transition-all"
            title="Open Customer Billing & Subscription Portal"
          >
            <Lock className="w-3 h-3 text-[#F28C28]" />
            <span className="hidden sm:inline">{activeCarrier.planId}</span>
            <span className="sm:hidden">TIER</span>
          </button>

          {/* Real Truck Video Intro Replay */}
          <button
            onClick={() => setShowTruckIntro(true)}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            title="Replay Real American Truck Highway Video Animation"
          >
            <Film className="w-4 h-4 text-[#F28C28]" />
          </button>

          {/* Notifications Bell */}
          <div className="relative">
            <button
              onClick={() => setNotificationsOpen(!notificationsOpen)}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white relative transition-colors"
              title="Carrier Notifications & Expiration Alerts"
            >
              <Bell className="w-4 h-4" />
              {alertCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white font-mono font-black text-[9px] flex items-center justify-center">
                  {alertCount}
                </span>
              )}
            </button>

            {/* Notifications Dropdown Drawer */}
            {notificationsOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setNotificationsOpen(false)} />
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-[#101C2C] border border-slate-700 shadow-2xl p-4 z-50 text-xs space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                    <span className="font-bold text-white uppercase font-mono tracking-wider text-[11px]">
                      Operational Alerts ({alertCount})
                    </span>
                    <button
                      onClick={() => setNotificationsOpen(false)}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {alertCount === 0 && (
                    <div className="py-4 text-center text-slate-400 text-xs">
                      All compliance renewals and invoices are current.
                    </div>
                  )}

                  {urgentRenewals.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-mono text-amber-400 uppercase font-bold">
                        Expiring Credentials (Under 30 Days)
                      </span>
                      {urgentRenewals.map((r) => (
                        <div
                          key={r.id}
                          onClick={() => {
                            setRole('RENEWALS');
                            setNotificationsOpen(false);
                          }}
                          className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-amber-500/50 cursor-pointer transition-colors"
                        >
                          <div className="font-semibold text-white truncate">{r.title}</div>
                          <div className="text-[10px] text-amber-400 font-mono mt-0.5">
                            {r.daysRemaining} days remaining · {r.entityName}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {overdueInvoices.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-800">
                      <span className="text-[10px] font-mono text-rose-400 uppercase font-bold">
                        Overdue Invoices
                      </span>
                      {overdueInvoices.map((inv) => (
                        <div
                          key={inv.id}
                          onClick={() => {
                            setRole('INVOICES_AR');
                            setNotificationsOpen(false);
                          }}
                          className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-rose-500/50 cursor-pointer transition-colors"
                        >
                          <div className="font-semibold text-white">{inv.invoiceNumber} — ${inv.amount.toLocaleString()}</div>
                          <div className="text-[10px] text-rose-400 font-mono mt-0.5">
                            {inv.brokerName} · {inv.agingDays} days overdue
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-800 flex justify-between">
                    <button
                      onClick={() => {
                        setRole('RENEWALS');
                        setNotificationsOpen(false);
                      }}
                      className="text-[11px] text-[#FFAA4C] hover:underline"
                    >
                      View All Expirations &rarr;
                    </button>
                    <button
                      onClick={() => {
                        setRole('INVOICES_AR');
                        setNotificationsOpen(false);
                      }}
                      className="text-[11px] text-slate-400 hover:underline"
                    >
                      A/R Aging &rarr;
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
            title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-300" />}
          </button>

          {/* Sign Out Button */}
          <button
            onClick={() => logout()}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-rose-900/50 text-slate-300 hover:text-rose-200 text-xs font-semibold transition-colors"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* BODY WITH COLLAPSIBLE SIDEBAR & MAIN VIEWPORT */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* COLLAPSIBLE SIDEBAR NAVIGATION (DESKTOP) */}
        <aside
          className={`hidden md:flex flex-col justify-between bg-[#101C2C] border-r border-slate-800 transition-all duration-300 ${
            sidebarCollapsed ? 'w-20' : 'w-64'
          }`}
        >
          {/* Scrollable Navigation Groups */}
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {NAV_GROUPS.map((group) => {
              const isExpanded = expandedGroups[group.name] !== false;
              return (
                <div key={group.name} className="space-y-1">
                  {!sidebarCollapsed ? (
                    <button
                      onClick={() => toggleGroup(group.name)}
                      className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 hover:text-slate-200 transition-colors"
                    >
                      <span>{group.name}</span>
                      {isExpanded ? (
                        <ChevronDown className="w-3 h-3 text-slate-500" />
                      ) : (
                        <ChevronRight className="w-3 h-3 text-slate-500" />
                      )}
                    </button>
                  ) : (
                    <div className="h-2 border-b border-slate-800 my-2" />
                  )}

                  {(sidebarCollapsed || isExpanded) && (
                    <div className="space-y-0.5">
                      {group.items.map((item, idx) => {
                        const isActive = role === item.key;
                        return (
                          <button
                            key={idx}
                            onClick={() => setRole(item.key)}
                            title={sidebarCollapsed ? item.label : undefined}
                            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                              isActive
                                ? 'bg-[#F28C28] text-black font-bold shadow-md shadow-orange-500/20'
                                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                            } ${sidebarCollapsed ? 'justify-center' : ''}`}
                          >
                            <span className="shrink-0">{item.icon}</span>
                            {!sidebarCollapsed && (
                              <span className="truncate flex-1 text-left">{item.label}</span>
                            )}
                            {!sidebarCollapsed && item.badge && (
                              <span
                                className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase ${
                                  isActive
                                    ? 'bg-black/20 text-black'
                                    : 'bg-slate-800 text-amber-400 border border-slate-700'
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Sidebar Footer: Quick Status */}
          <div className="p-3 border-t border-slate-800 bg-slate-900/60 text-xs">
            {!sidebarCollapsed ? (
              <div className="flex items-center justify-between">
                <div>
                  <span className="block font-bold text-white truncate text-[11px]">
                    {carrierBrandName}
                  </span>
                  <span className="text-[10px] font-mono text-[#FFAA4C]">
                    {activeCarrier.planId} Edition
                  </span>
                </div>
                <button
                  onClick={() => logout()}
                  className="p-1 rounded text-slate-400 hover:text-rose-300"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex justify-center">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" title="Active Carrier" />
              </div>
            )}
          </div>
        </aside>

        {/* MOBILE SIDEBAR OVERLAY */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-black/80 backdrop-blur-sm"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <div className="relative w-72 max-w-[80vw] bg-[#101C2C] border-r border-slate-800 h-full flex flex-col justify-between p-4 z-50 overflow-y-auto">
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden font-black text-white" style={{ backgroundColor: carrierAccentColor }}>
                      {activeCarrier.logoUrl ? <img src={activeCarrier.logoUrl} alt={carrierBrandName + ' logo'} className="w-full h-full object-contain" /> : carrierInitials}
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-sm">{carrierBrandName}</h3>
                      <p className="text-[10px] text-[#FFAA4C] font-mono font-bold">OPERATING SYSTEM</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setMobileSidebarOpen(false)}
                    className="p-1 text-slate-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Mobile Navigation Groups */}
                <div className="space-y-4">
                  {NAV_GROUPS.map((group) => (
                    <div key={group.name} className="space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold block px-2">
                        {group.name}
                      </span>
                      {group.items.map((item, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            setRole(item.key);
                            setMobileSidebarOpen(false);
                          }}
                          className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold ${
                            role === item.key
                              ? 'bg-[#F28C28] text-black font-bold'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {item.icon}
                          <span className="flex-1 text-left truncate">{item.label}</span>
                          {item.badge && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-slate-800 text-amber-400">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
              <div className="pt-4 mt-4 border-t border-slate-800 flex items-center justify-between gap-2">
                <PWAInstallButton variant="outline" className="flex-1 justify-center" />
                <button
                  type="button"
                  onClick={() => {
                    setMobileSidebarOpen(false);
                    logout();
                  }}
                  className="p-2 rounded-xl bg-slate-800 text-rose-400 hover:bg-rose-900/40"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MAIN APPLICATION VIEWPORT */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
