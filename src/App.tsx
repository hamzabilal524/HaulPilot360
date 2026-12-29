import React, { Suspense, lazy } from 'react';
import { TruckingProvider, useTrucking } from './context/TruckingContext';
import { Navbar } from './components/common/Navbar';
import { CarrierAppLayout } from './components/common/CarrierAppLayout';
import { DemoQuotaBanner } from './components/common/DemoQuotaBanner';
import { NotificationToast } from './components/common/NotificationToast';
import { TruckOpeningExperience } from './components/common/TruckOpeningExperience';
import { SubscriptionLockModal } from './components/common/SubscriptionLockModal';
import { PublicWebsite } from './components/public/PublicWebsite';
import { InstallPage } from './components/public/InstallPage';
import { CustomerRegistrationModal } from './components/auth/CustomerRegistrationModal';
import { AuthModal } from './components/auth/AuthModal';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { canAccessPortal, resolveDefaultPortalForUser } from './utils/rbac';

const DriverPortal = lazy(() => import('./components/portals/DriverPortal').then((m) => ({ default: m.DriverPortal })));
const OwnerOperatorPortal = lazy(() => import('./components/portals/OwnerOperatorPortal').then((m) => ({ default: m.OwnerOperatorPortal })));
const CompanyFleetPortal = lazy(() => import('./components/portals/CompanyFleetPortal').then((m) => ({ default: m.CompanyFleetPortal })));
const DispatchCenter = lazy(() => import('./components/portals/DispatchCenter').then((m) => ({ default: m.DispatchCenter })));
const SafetyInspectionPortal = lazy(() => import('./components/portals/SafetyInspectionPortal').then((m) => ({ default: m.SafetyInspectionPortal })));
const SettlementsPortal = lazy(() => import('./components/portals/SettlementsPortal').then((m) => ({ default: m.SettlementsPortal })));
const SuperAdminCMS = lazy(() => import('./components/portals/SuperAdminCMS').then((m) => ({ default: m.SuperAdminCMS })));
const MobileDriverApp = lazy(() => import('./components/portals/MobileDriverApp').then((m) => ({ default: m.MobileDriverApp })));
const OwnerDashboard = lazy(() => import('./components/portals/OwnerDashboard').then((m) => ({ default: m.OwnerDashboard })));
const RenewalDashboard = lazy(() => import('./components/portals/RenewalDashboard').then((m) => ({ default: m.RenewalDashboard })));
const PerUnitEarningsPortal = lazy(() => import('./components/portals/PerUnitEarningsPortal').then((m) => ({ default: m.PerUnitEarningsPortal })));
const InsuranceFactoringPortal = lazy(() => import('./components/portals/InsuranceFactoringPortal').then((m) => ({ default: m.InsuranceFactoringPortal })));
const InvoicesARAgingPortal = lazy(() => import('./components/portals/InvoicesARAgingPortal').then((m) => ({ default: m.InvoicesARAgingPortal })));
const BrokerCRMPortal = lazy(() => import('./components/portals/BrokerCRMPortal').then((m) => ({ default: m.BrokerCRMPortal })));
const QuickBooksReportsPortal = lazy(() => import('./components/portals/QuickBooksReportsPortal').then((m) => ({ default: m.QuickBooksReportsPortal })));
const CustomerBillingPortal = lazy(() => import('./components/portals/CustomerBillingPortal').then((m) => ({ default: m.CustomerBillingPortal })));

const PortalLoadingFallback: React.FC = () => (
  <div className="min-h-[50vh] flex items-center justify-center p-8">
    <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs font-mono text-slate-300">
      <span className="w-2.5 h-2.5 rounded-full bg-[#F28C28] animate-pulse" />
      <span>Loading HaulPilot 360 Workspace Module...</span>
    </div>
  </div>
);

const AppContent: React.FC = () => {
  const { role, authUser, isLoadingWorkspace, openAuthModal, setRegistrationModalOpen, setRole } = useTrucking();

  if (role === 'PUBLIC') {
  if (window.location.pathname.replace(/\/+$/, '') === '/install') {
    return <InstallPage />;
  }
  return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans transition-colors">
        <DemoQuotaBanner />
        <Navbar />
        <main className="flex-1 w-full">
          <PublicWebsite />
        </main>
        <TruckOpeningExperience />
        <SubscriptionLockModal />
        <CustomerRegistrationModal />
        <AuthModal />
        <NotificationToast />
        <OfflineIndicator />
      </div>
    );
  }

  if (isLoadingWorkspace && !authUser) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-6">
          <PortalLoadingFallback />
        </main>
      </div>
    );
  }

  // Require authenticated user for private operational portals
  if (!authUser) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
        <DemoQuotaBanner />
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#101C2C] border border-slate-800 p-8 text-center space-y-4 shadow-2xl">
            <h2 className="text-xl font-black text-white">Workspace Authentication Required</h2>
            <p className="text-xs text-slate-400">
              Sign in to access your private multi-tenant carrier workspace, or register a new carrier account to start with a clean 0001 sequence workspace.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={() => openAuthModal('LOGIN', 'ANY')}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black text-xs uppercase tracking-wider"
              >
                Sign In
              </button>
              <button
                onClick={() => setRegistrationModalOpen(true)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700"
              >
                Register Workspace
              </button>
            </div>
            <button
              onClick={() => setRole('PUBLIC')}
              className="text-xs text-slate-400 hover:text-white underline pt-1"
            >
              Return to Public Website
            </button>
          </div>
        </main>
        <AuthModal />
        <CustomerRegistrationModal />
        <NotificationToast />
        <OfflineIndicator />
      </div>
    );
  }

  const effectivePortal = canAccessPortal(authUser.role, role)
    ? role
    : resolveDefaultPortalForUser(authUser);

  return (
    <CarrierAppLayout>
      <DemoQuotaBanner />
      <ErrorBoundary>
        <Suspense fallback={<PortalLoadingFallback />}>
          {effectivePortal === 'OWNER_DASHBOARD' && <OwnerDashboard />}
          {effectivePortal === 'DRIVER' && <DriverPortal />}
          {effectivePortal === 'OWNER_OPERATOR' && <OwnerOperatorPortal />}
          {effectivePortal === 'COMPANY_FLEET' && <CompanyFleetPortal />}
          {effectivePortal === 'DISPATCHER' && <DispatchCenter />}
          {effectivePortal === 'SAFETY_MANAGER' && <SafetyInspectionPortal />}
          {effectivePortal === 'ACCOUNTANT' && <SettlementsPortal />}
          {effectivePortal === 'SUPER_ADMIN' && authUser.role === 'SUPER_ADMIN' && <SuperAdminCMS />}
          {effectivePortal === 'MOBILE_APP' && <MobileDriverApp />}
          {effectivePortal === 'RENEWALS' && <RenewalDashboard />}
          {effectivePortal === 'PER_UNIT_PROFIT' && <PerUnitEarningsPortal />}
          {effectivePortal === 'INSURANCE_FACTORING' && <InsuranceFactoringPortal />}
          {effectivePortal === 'INVOICES_AR' && <InvoicesARAgingPortal />}
          {effectivePortal === 'BROKER_CRM' && <BrokerCRMPortal />}
          {effectivePortal === 'QUICKBOOKS_REPORTS' && <QuickBooksReportsPortal />}
          {effectivePortal === 'BILLING' && <CustomerBillingPortal />}
        </Suspense>
      </ErrorBoundary>

      <TruckOpeningExperience />
      <SubscriptionLockModal />
      <CustomerRegistrationModal />
      <AuthModal />
      <NotificationToast />
      <OfflineIndicator />
    </CarrierAppLayout>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <TruckingProvider>
        <AppContent />
      </TruckingProvider>
    </ErrorBoundary>
  );
}
