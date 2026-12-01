import React, { useState } from 'react';
import { useTrucking, UserRole } from '../../context/TruckingContext';
import {
  Navigation,
  Sun,
  Moon,
  Smartphone,
  ShieldCheck,
  Building2,
  Truck,
  Layers,
  ChevronDown,
  DollarSign,
  TrendingUp,
  FileText,
  Calendar,
  FileSpreadsheet,
  Users,
  Lock,
  PlusCircle,
  Building,
  CreditCard,
  LogIn,
  LogOut,
  MailCheck,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { canAccessPortal } from '../../utils/rbac';

export const Navbar: React.FC = () => {
  const {
    role,
    setRole,
    cmsConfig,
    isDark,
    toggleTheme,
    authUser,
    superAdminExists,
    logout,
    setAuthModalOpen,
    setAuthModalMode,
    openAuthModal,
    carriers,
    activeCarrier,
    switchCarrier,
    setRegistrationModalOpen,
    setSubscriptionModalOpen,
  } = useTrucking();

  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [carrierMenuOpen, setCarrierMenuOpen] = useState(false);

  const roleOptions: { key: UserRole; label: string; icon: React.ReactNode; adminOnly?: boolean }[] = [
    { key: 'PUBLIC', label: 'Public Website', icon: <Layers className="w-4 h-4 text-amber-500" /> },
    { key: 'OWNER_DASHBOARD', label: 'Carrier Owner Dashboard', icon: <TrendingUp className="w-4 h-4 text-[#F28C28]" /> },
    { key: 'DISPATCHER', label: 'Dispatch Command Center', icon: <Navigation className="w-4 h-4 text-indigo-500" /> },
    { key: 'COMPANY_FLEET', label: 'Fleet Manager & GPS Map', icon: <Building2 className="w-4 h-4 text-cyan-500" /> },
    { key: 'DRIVER', label: 'Company Driver Portal', icon: <Truck className="w-4 h-4 text-blue-500" /> },
    { key: 'OWNER_OPERATOR', label: 'Owner-Operator Portal', icon: <Truck className="w-4 h-4 text-emerald-500" /> },
    { key: 'MOBILE_APP', label: 'Driver Mobile App (PWA)', icon: <Smartphone className="w-4 h-4 text-purple-500" /> },
    { key: 'RENEWALS', label: 'Expiration & Renewals', icon: <Calendar className="w-4 h-4 text-amber-400" /> },
    { key: 'SAFETY_MANAGER', label: 'Safety & DVIR Manager', icon: <ShieldCheck className="w-4 h-4 text-amber-500" /> },
    { key: 'PER_UNIT_PROFIT', label: 'Per-Unit P&L Profitability', icon: <DollarSign className="w-4 h-4 text-emerald-400" /> },
    { key: 'INSURANCE_FACTORING', label: 'Insurance & Factoring', icon: <FileSpreadsheet className="w-4 h-4 text-teal-400" /> },
    { key: 'INVOICES_AR', label: 'Invoices & A/R Aging', icon: <FileText className="w-4 h-4 text-blue-400" /> },
    { key: 'BROKER_CRM', label: 'Broker CRM & Ratings', icon: <Users className="w-4 h-4 text-orange-400" /> },
    { key: 'ACCOUNTANT', label: 'Settlements & Payroll', icon: <Layers className="w-4 h-4 text-teal-500" /> },
    { key: 'QUICKBOOKS_REPORTS', label: 'Accounting & Reports', icon: <Building className="w-4 h-4 text-cyan-400" /> },
    { key: 'BILLING', label: 'Billing, Plan & Team RBAC', icon: <CreditCard className="w-4 h-4 text-emerald-400" /> },
    { key: 'SUPER_ADMIN', label: 'Super Admin & Brand CMS', icon: <ShieldCheck className="w-4 h-4 text-rose-500" />, adminOnly: true },
  ];

  const visibleRoleOptions = roleOptions.filter(
    (opt) => (!opt.adminOnly || authUser?.role === 'SUPER_ADMIN') && canAccessPortal(authUser?.role, opt.key)
  );
  const currentOption = visibleRoleOptions.find((r) => r.key === role) || visibleRoleOptions[0];

  return (
    <header className="sticky top-0 z-40 w-full bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-3 h-16">
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setRole('PUBLIC')}
            className="flex items-center gap-2.5 text-left group focus:outline-none"
            title="HaulPilot 360 Home"
          >
            <div className="w-9 h-9 rounded-lg bg-[#F28C28] flex items-center justify-center text-slate-950 font-black shadow-md shadow-orange-500/20 group-hover:scale-105 transition-transform">
              <Truck className="w-5 h-5 text-black" />
            </div>
            <div>
              <span className="text-base sm:text-lg font-black tracking-tight text-white whitespace-nowrap block">
                {cmsConfig.brandName}
              </span>
              <span className="text-[10px] uppercase font-mono tracking-wider text-[#FFAA4C] block -mt-1 font-bold">
                American Trucking OS
              </span>
            </div>
          </button>
        </div>

        {/* Workspace Selector (only when authenticated) */}
        {authUser && (
          <div className="relative hidden md:block">
            <button
              onClick={() => setCarrierMenuOpen(!carrierMenuOpen)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 transition-all font-sans"
            >
              <Building2 className="w-3.5 h-3.5 text-[#F28C28]" />
              <div className="text-left">
                <span className="block font-bold text-white leading-none truncate max-w-[140px]">
                  {activeCarrier.name}
                </span>
                <span className="text-[9px] font-mono text-slate-400 leading-none">
                  {activeCarrier.dotNumber && activeCarrier.dotNumber !== '—'
                    ? `DOT #${activeCarrier.dotNumber}`
                    : authUser.role}
                </span>
              </div>
              {carriers.length > 1 && <ChevronDown className="w-3 h-3 text-slate-400 ml-1" />}
            </button>

            {carrierMenuOpen && carriers.length > 0 && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setCarrierMenuOpen(false)} />
                <div className="absolute left-0 mt-2 w-64 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl py-2 z-50 text-xs">
                  <div className="px-3 py-1 text-[10px] font-mono uppercase text-slate-400 font-bold border-b border-slate-800 mb-1">
                    Carrier Workspaces
                  </div>
                  {carriers.map((car) => (
                    <button
                      key={car.id}
                      onClick={() => {
                        switchCarrier(car.id);
                        setCarrierMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-800 transition-colors ${
                        car.id === activeCarrier.id ? 'bg-[#F28C28]/10 text-[#FFAA4C] font-bold' : 'text-slate-300'
                      }`}
                    >
                      <div>
                        <span className="block font-semibold">{car.name}</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {car.dotNumber ? `DOT #${car.dotNumber}` : 'Workspace'} · {car.planId}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Quick Nav */}
        {authUser && (
          <nav className="hidden xl:flex items-center gap-4 text-xs font-semibold text-slate-300">
            {canAccessPortal(authUser.role, 'OWNER_DASHBOARD') && (
              <button
                onClick={() => setRole('OWNER_DASHBOARD')}
                className={`whitespace-nowrap transition-colors hover:text-white ${role === 'OWNER_DASHBOARD' ? 'text-[#FFAA4C] font-bold' : ''}`}
              >
                Executive P&L
              </button>
            )}
            {canAccessPortal(authUser.role, 'DISPATCHER') && (
              <button
                onClick={() => setRole('DISPATCHER')}
                className={`whitespace-nowrap transition-colors hover:text-white ${role === 'DISPATCHER' ? 'text-[#FFAA4C] font-bold' : ''}`}
              >
                Dispatch
              </button>
            )}
            {canAccessPortal(authUser.role, 'COMPANY_FLEET') && (
              <button
                onClick={() => setRole('COMPANY_FLEET')}
                className={`whitespace-nowrap transition-colors hover:text-white ${role === 'COMPANY_FLEET' ? 'text-[#FFAA4C] font-bold' : ''}`}
              >
                Fleet & Map
              </button>
            )}
            {canAccessPortal(authUser.role, 'INVOICES_AR') && (
              <button
                onClick={() => setRole('INVOICES_AR')}
                className={`whitespace-nowrap transition-colors hover:text-white ${role === 'INVOICES_AR' ? 'text-[#FFAA4C] font-bold' : ''}`}
              >
                Invoices & A/R
              </button>
            )}
            {canAccessPortal(authUser.role, 'BILLING') && (
              <button
                onClick={() => setRole('BILLING')}
                className={`whitespace-nowrap transition-colors hover:text-white ${role === 'BILLING' ? 'text-[#FFAA4C] font-bold' : ''}`}
              >
                Billing
              </button>
            )}
          </nav>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="compact" />

          {!authUser ? (
            <>
              <button
                type="button"
                onClick={() => openAuthModal(superAdminExists ? 'LOGIN' : 'ADMIN_SETUP', 'SUPER_ADMIN')}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/40 text-rose-600 dark:text-rose-300 text-xs font-bold transition-colors whitespace-nowrap"
                title={superAdminExists ? 'Super Admin Login' : 'Initialize Platform Super Admin'}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Admin</span>
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('LOGIN', 'ANY')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-[#F28C28]" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => setRegistrationModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F28C28] hover:bg-[#FFAA4C] text-black text-xs font-black transition-all whitespace-nowrap"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Register</span>
              </button>
            </>
          ) : (
            <>
              {!authUser.emailVerified && (
                <button
                  onClick={() => {
                    setAuthModalMode('VERIFY');
                    setAuthModalOpen(true);
                  }}
                  className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-bold"
                  title="Verify your email address"
                >
                  <MailCheck className="w-3.5 h-3.5" />
                  <span>Verify Email</span>
                </button>
              )}

              {activeCarrier.id && (
                <button
                  onClick={() => setSubscriptionModalOpen(true)}
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/10 border border-orange-500/30 text-[#FFAA4C] text-[11px] font-mono font-bold hover:bg-orange-500/20 transition-all"
                >
                  <Lock className="w-3 h-3 text-[#F28C28]" />
                  <span>{activeCarrier.planId}</span>
                </button>
              )}

              {/* Portal Switcher */}
              <div className="relative">
                <button
                  onClick={() => setRoleMenuOpen(!roleMenuOpen)}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700/80 transition-colors whitespace-nowrap"
                >
                  {currentOption.icon}
                  <span className="hidden sm:inline">{currentOption.label}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {roleMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setRoleMenuOpen(false)} />
                    <div className="absolute right-0 mt-2 w-72 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl py-2 z-50 text-xs max-h-[85vh] overflow-y-auto">
                      <div className="px-3 py-1.5 text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800 mb-1">
                        {authUser.name} · {authUser.role}
                      </div>
                      {visibleRoleOptions.map((opt) => (
                        <button
                          key={opt.key}
                          onClick={() => {
                            setRole(opt.key);
                            setRoleMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-800 transition-colors ${
                            role === opt.key ? 'bg-orange-500/10 text-[#FFAA4C] font-bold' : 'text-slate-300'
                          }`}
                        >
                          {opt.icon}
                          <span className="flex-1 truncate">{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {canAccessPortal(authUser.role, 'MOBILE_APP') && (
                <button
                  onClick={() => setRole('MOBILE_APP')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-lg bg-[#F28C28] text-slate-950 hover:bg-[#FFAA4C] transition-all whitespace-nowrap shrink-0"
                  title="Launch Driver Mobile PWA"
                >
                  <Smartphone className="w-3.5 h-3.5 text-black" />
                  <span className="hidden md:inline">Driver App</span>
                </button>
              )}

              <button
                onClick={logout}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-rose-300 hover:bg-slate-700/80 transition-colors"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700/80 transition-colors"
            title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700 dark:text-slate-300" />}
          </button>
        </div>
      </div>
    </header>
  );
};
