import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  AuthUser,
  BillingConfigStatus,
  DriverProfile,
  TruckAsset,
  TrailerAsset,
  Load,
  LoadStatus,
  HOSLogEntry,
  HOSClocks,
  DVIRInspection,
  FuelRecord,
  ExpenseRecord,
  MaintenanceWorkOrder,
  SettlementStatement,
  TruckDocument,
  TruckStopPOI,
  WeighStationPOI,
  WeatherRoadAlert,
  ChatMessage,
  PlatformCMSConfig,
  DutyStatus,
  CarrierAccount,
  SubscriptionPlan,
  Invoice,
  FactoringSchedule,
  InsurancePolicy,
  BrokerCRMRecord,
  PerUnitProfitability,
  RenewalItem,
  DispatcherCommission,
  QuickBooksSyncLog,
  PaymentTransaction,
  WebhookEventRecord,
  CarrierMember,
  DiscountCode,
  AuditLogEntry,
  IntegrationStatusMap,
  GPSHistoryPoint,
  InvoicePaymentRecord,
  AdminUserSummary,
  DirectionsResult,
  GpsTrackingStatus,
} from '../types/trucking';
import {
  INITIAL_CMS_CONFIG,
  INITIAL_TRUCK_STOPS,
  INITIAL_WEIGH_STATIONS,
  SUBSCRIPTION_PLANS,
} from '../data/platformDefaults';
import { canAccessPortal, resolveDefaultPortalForUser } from '../utils/rbac';

const SESSION_TOKEN_STORAGE_KEY = 'hp_session_token';

function haversineDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getStoredSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_TOKEN_STORAGE_KEY) || sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function setStoredSessionToken(token: string | undefined | null): void {
  if (!token) return;
  try {
    localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
  } catch {
    try {
      sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
    } catch {
      // ignore
    }
  }
}

function clearStoredSessionToken(): void {
  try {
    localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
  try {
    sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export type UserRole =
  | 'PUBLIC'
  | 'DRIVER'
  | 'OWNER_OPERATOR'
  | 'COMPANY_FLEET'
  | 'DISPATCHER'
  | 'SAFETY_MANAGER'
  | 'ACCOUNTANT'
  | 'SUPER_ADMIN'
  | 'MOBILE_APP'
  | 'OWNER_DASHBOARD'
  | 'RENEWALS'
  | 'PER_UNIT_PROFIT'
  | 'INSURANCE_FACTORING'
  | 'INVOICES_AR'
  | 'BROKER_CRM'
  | 'QUICKBOOKS_REPORTS'
  | 'BILLING';

export interface ToastMessage {
  id: string;
  type: 'SUCCESS' | 'WARNING' | 'ERROR' | 'INFO';
  title: string;
  message: string;
}

export interface WorkspaceMetrics {
  grossRevenue: number;
  fuelExpense: number;
  maintenanceExpense: number;
  driverPayroll: number;
  otherExpenses: number;
  factoringFees: number;
  insuranceMonthly: number;
  netProfit: number;
  profitMarginPercent: number;
  totalMiles: number;
  averageRpm: number;
  fleetUtilizationPercent: number;
  outstandingAR: number;
  totalFuelGallons: number;
}

const EMPTY_METRICS: WorkspaceMetrics = {
  grossRevenue: 0,
  fuelExpense: 0,
  maintenanceExpense: 0,
  driverPayroll: 0,
  otherExpenses: 0,
  factoringFees: 0,
  insuranceMonthly: 0,
  netProfit: 0,
  profitMarginPercent: 0,
  totalMiles: 0,
  averageRpm: 0,
  fleetUtilizationPercent: 0,
  outstandingAR: 0,
  totalFuelGallons: 0,
};

const EMPTY_CARRIER: CarrierAccount = {
  id: '',
  name: 'Sign In or Register Carrier',
  brandName: 'HaulPilot 360',
  logoUrl: '',
  primaryColor: '#101C2C',
  accentColor: '#2563EB',
  subdomain: '',
  customDomain: '',
  whiteLabelEnabled: false,
  brandingMode: 'SHARED',
  dotNumber: '—',
  mcNumber: '—',
  address: '',
  city: '',
  state: '',
  zip: '',
  phone: '',
  email: '',
  fleetSize: '0 Power Units',
  businessType: 'OWNER_OPERATOR_FLEET',
  planId: 'PER_TRUCK',
  subscriptionStatus: 'PENDING',
  billingCycle: 'MONTHLY',
  trialDaysRemaining: 0,
  ownerName: '',
  createdAt: new Date().toISOString(),
  equipmentTypes: [],
};

async function apiFetch<T = any>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredSessionToken();
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
    ...options,
  });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    if (
      res.status === 401 &&
      typeof window !== 'undefined' &&
      !url.startsWith('/api/auth/login') &&
      !url.startsWith('/api/auth/change-password') &&
      !url.startsWith('/api/auth/me')
    ) {
      window.dispatchEvent(new CustomEvent('hp-session-expired'));
    }
    const err = new Error(data?.error || `HTTP ${res.status}`) as Error & { status?: number; payload?: any };
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data as T;
}

interface TruckingContextType {
  role: UserRole;
  setRole: (r: UserRole) => void;
  cmsConfig: PlatformCMSConfig;
  updateCMSConfig: (cfg: Partial<PlatformCMSConfig>) => Promise<boolean>;
  resetAllData: () => Promise<boolean>;
  isLoadingWorkspace: boolean;

  // Auth & RBAC
  authUser: AuthUser | null;
  superAdminExists: boolean;
  adminBootstrapRequiresKey: boolean;
  adminEmailLocked: boolean;
  adminEmailHint: string | null;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  authModalMode: 'LOGIN' | 'VERIFY' | 'RESET' | 'ADMIN_SETUP' | 'ACCEPT_INVITE';
  setAuthModalMode: (mode: 'LOGIN' | 'VERIFY' | 'RESET' | 'ADMIN_SETUP' | 'ACCEPT_INVITE') => void;
  authLoginPortal: 'ANY' | 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'SUPER_ADMIN';
  setAuthLoginPortal: (portal: 'ANY' | 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'SUPER_ADMIN') => void;
  authError: string | null;
  setAuthError: (msg: string | null) => void;
  openAuthModal: (
    mode?: 'LOGIN' | 'VERIFY' | 'RESET' | 'ADMIN_SETUP' | 'ACCEPT_INVITE',
    portal?: 'ANY' | 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'SUPER_ADMIN'
  ) => void;
  pendingInviteToken: string;
  setPendingInviteToken: (token: string) => void;
  acceptInvitation: (token: string, password: string) => Promise<boolean>;
  login: (email: string, password: string, portalType?: 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'SUPER_ADMIN' | 'ANY') => Promise<boolean>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  verifyEmail: (code: string) => Promise<boolean>;
  resendVerification: () => Promise<{ devVerificationCode?: string; message?: string } | null>;
  bootstrapSuperAdmin: (name: string, email: string, password: string, setupKey?: string) => Promise<boolean>;
  refreshWorkspace: (carrierOverrideId?: string) => Promise<void>;

  // Theme
  isDark: boolean;
  toggleTheme: () => void;

  // Carriers & Multi-tenant isolation
  carriers: CarrierAccount[];
  activeCarrierId: string;
  activeCarrier: CarrierAccount;
  switchCarrier: (carrierId: string) => void;
  registerAccount: (payload: Record<string, any>) => Promise<{ ok: boolean; emailDelivery?: any }>;

  // SaaS Subscriptions, Billing & Webhooks
  subscriptionPlans: SubscriptionPlan[];
  updateSubscriptionPlan: (planId: CarrierAccount['planId'], updates: Partial<SubscriptionPlan>) => Promise<boolean>;
  createSubscriptionPlan: (plan: Partial<SubscriptionPlan> & { id: string; name: string }) => Promise<boolean>;
  togglePlanActive: (planId: string, isActive: boolean) => Promise<boolean>;
  paymentTransactions: PaymentTransaction[];
  webhookLogs: WebhookEventRecord[];
  carrierMembers: CarrierMember[];
  discountCodes: DiscountCode[];
  auditLogs: AuditLogEntry[];
  adminUsers: AdminUserSummary[];
  updateAdminUser: (userId: string, updates: { isActive?: boolean; role?: string }) => Promise<boolean>;
  billingStatus: BillingConfigStatus;
  integrationsStatus: IntegrationStatusMap | null;
  adminTotals: Record<string, number> | null;
  refreshAdminOverview: (opts?: { silent?: boolean }) => Promise<void>;
  registrationModalOpen: boolean;
  setRegistrationModalOpen: (open: boolean) => void;
  preselectedPlanId: CarrierAccount['planId'] | null;
  preselectedBillingCycle: 'MONTHLY' | 'ANNUAL' | null;
  openRegistrationWithPlan: (planId?: CarrierAccount['planId'], cycle?: 'MONTHLY' | 'ANNUAL') => void;
  startStripeCheckout: (
    planId: CarrierAccount['planId'],
    cycle: 'MONTHLY' | 'ANNUAL',
    discountCode?: string
  ) => Promise<{ ok: boolean; error?: string; missingKeys?: string[] }>;
  openStripePortal: () => Promise<void>;
  cancelSubscription: () => Promise<void>;
  reactivateSubscription: () => Promise<void>;
  updateCarrierBranding: (carrierId: string, updates: { brandName: string; logoUrl: string; primaryColor: string; accentColor: string }) => Promise<boolean>;
  createCarrierAndInviteOwner: (details: { companyName: string; ownerName: string; ownerEmail: string; dotNumber?: string; mcNumber?: string; address?: string; city?: string; state?: string; zip?: string; phone?: string; fleetSize?: string; businessType?: string }) => Promise<{ ok: boolean; inviteUrl?: string; emailSent?: boolean; emailConfigured?: boolean }>;
  updateCarrierStatus: (
    carrierId: string,
    status: CarrierAccount['subscriptionStatus'],
    planId?: CarrierAccount['planId']
  ) => Promise<boolean>;

  // Subscription Feature Gate
  subscriptionModalOpen: boolean;
  setSubscriptionModalOpen: (open: boolean) => void;
  lockedFeatureTitle: string;
  triggerFeatureGate: (featureTitle: string) => boolean;

  // Truck Intro
  showTruckIntro: boolean;
  setShowTruckIntro: (show: boolean) => void;

  // Drivers
  drivers: DriverProfile[];
  currentDriver: DriverProfile | null;
  setDutyStatus: (driverId: string, status: DutyStatus, notes?: string) => Promise<boolean>;
  updateDriver: (driver: DriverProfile) => Promise<boolean>;
  addDriver: (driver: Omit<DriverProfile, 'id'>) => Promise<boolean>;

  // Clocks & Metrics
  driverClocks: HOSClocks;
  metrics: WorkspaceMetrics;

  // Assets
  trucks: TruckAsset[];
  trailers: TrailerAsset[];
  addTruck: (truck: Omit<TruckAsset, 'id'>) => Promise<boolean>;
  updateTruck: (truck: TruckAsset) => Promise<boolean>;
  deleteTruck: (id: string) => Promise<boolean>;
  addTrailer: (trailer: Omit<TrailerAsset, 'id'>) => Promise<boolean>;
  updateTrailer: (trailer: TrailerAsset) => Promise<boolean>;
  deleteTrailer: (id: string) => Promise<boolean>;

  // Loads & Dispatch
  loads: Load[];
  addLoad: (load: Omit<Load, 'id' | 'createdDate' | 'loadNumber'> & { loadNumber?: string }) => Promise<boolean>;
  updateLoad: (load: Partial<Load> & { id: string }) => Promise<boolean>;
  updateLoadStatus: (loadId: string, status: LoadStatus) => Promise<boolean>;
  assignLoad: (loadId: string, driverId?: string, truckId?: string, trailerId?: string) => Promise<boolean>;
  deleteLoad: (id: string) => Promise<boolean>;

  // HOS & DVIR
  hosLogs: HOSLogEntry[];
  certifyHOSLog: (logId: string) => Promise<boolean>;
  inspections: DVIRInspection[];
  addInspection: (inspection: Omit<DVIRInspection, 'id'>) => Promise<boolean>;
  resolveDefect: (inspectionId: string, defectId: string, resolutionNote: string) => Promise<boolean>;

  // Fuel & Expenses
  fuelRecords: FuelRecord[];
  addFuelRecord: (rec: Omit<FuelRecord, 'id'>) => Promise<boolean>;
  deleteFuelRecord: (id: string) => Promise<boolean>;
  expenses: ExpenseRecord[];
  addExpense: (exp: Omit<ExpenseRecord, 'id'>) => Promise<boolean>;
  approveExpense: (id: string) => Promise<boolean>;

  // Maintenance & Settlements
  maintenanceOrders: MaintenanceWorkOrder[];
  addMaintenanceOrder: (order: Omit<MaintenanceWorkOrder, 'id' | 'createdDate'>) => Promise<boolean>;
  updateMaintenanceStatus: (orderId: string, status: MaintenanceWorkOrder['status']) => Promise<boolean>;
  settlements: SettlementStatement[];
  generateSettlement: (driverId: string) => Promise<boolean>;
  updateSettlementStatus: (id: string, status: SettlementStatement['status']) => Promise<boolean>;

  // Documents
  documents: TruckDocument[];
  addDocument: (doc: Omit<TruckDocument, 'id' | 'verified'> & { fileBase64?: string }) => Promise<boolean>;
  deleteDocument: (id: string) => Promise<boolean>;

  // Invoices & A/R Aging
  invoices: Invoice[];
  invoicePayments: InvoicePaymentRecord[];
  addInvoice: (inv: Omit<Invoice, 'id' | 'invoiceNumber'> & { invoiceNumber?: string }) => Promise<boolean>;
  updateInvoiceStatus: (id: string, status: Invoice['status']) => Promise<boolean>;
  recordInvoicePayment: (
    invoiceId: string,
    payload: { amount: number; paymentMethod: string; referenceNumber: string; paymentDate: string; notes?: string }
  ) => Promise<boolean>;

  // Factoring & Insurance & Renewals & Brokers
  factoringSchedules: FactoringSchedule[];
  addFactoringSchedule: (fct: Omit<FactoringSchedule, 'id'> & { invoiceIds?: string[] }) => Promise<boolean>;
  updateFactoringStatus: (id: string, status: FactoringSchedule['status']) => Promise<boolean>;
  insurancePolicies: InsurancePolicy[];
  addInsurancePolicy: (pol: Omit<InsurancePolicy, 'id'>) => Promise<boolean>;
  renewals: RenewalItem[];
  addRenewal: (rnw: Omit<RenewalItem, 'id'>) => Promise<boolean>;
  updateRenewalStatus: (id: string, status: RenewalItem['status']) => Promise<boolean>;
  brokers: BrokerCRMRecord[];
  addBroker: (brk: Omit<BrokerCRMRecord, 'id'>) => Promise<boolean>;
  updateBroker: (brk: BrokerCRMRecord) => Promise<boolean>;

  // Derived & Integration data
  perUnitProfitability: PerUnitProfitability[];
  dispatcherCommissions: DispatcherCommission[];
  quickbooksLogs: QuickBooksSyncLog[];
  connectQuickBooks: () => Promise<void>;
  syncQuickBooksInvoices: () => Promise<boolean>;
  syncQuickBooksExpenses: () => Promise<boolean>;

  // Reference POIs, Live Weather & Real GPS / Routing
  truckStops: TruckStopPOI[];
  weighStations: WeighStationPOI[];
  weatherAlerts: WeatherRoadAlert[];
  weatherStatusMessage: string;
  isTrackingGPS: boolean;
  gpsStatus: GpsTrackingStatus;
  gpsError: string | null;
  gpsLastUpdated: string | null;
  gpsAccuracyMeters: number | null;
  selectedGpsTruckId: string;
  setSelectedGpsTruckId: (truckId: string) => void;
  liveCoordinates: {
    lat: number;
    lng: number;
    speedMph: number;
    accuracyMeters?: number;
    heading?: number;
    updatedAt: string;
  } | null;
  startGPSTracking: () => void;
  stopGPSTracking: (opts?: { notifyServer?: boolean; nextStatus?: GpsTrackingStatus; errorMsg?: string | null }) => void;
  toggleGPSTracking: () => void;
  refreshFleetLocations: () => Promise<void>;
  refreshLiveWeather: (lat: number, lng: number) => Promise<void>;
  fetchGpsHistory: (truckId: string) => Promise<GPSHistoryPoint[]>;
  calculateDirections: (payload: {
    origin: any;
    destination: any;
    intermediates?: any[];
    avoidTolls?: boolean;
    avoidHighways?: boolean;
  }) => Promise<DirectionsResult>;

  // Chat
  messages: ChatMessage[];
  sendMessage: (content: string, recipientId: string, loadId?: string) => Promise<boolean>;

  // Toasts
  toasts: ToastMessage[];
  showToast: (type: ToastMessage['type'], title: string, message: string) => void;
  dismissToast: (id: string) => void;
}

const TruckingContext = createContext<TruckingContextType | undefined>(undefined);

export const TruckingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [role, setRoleState] = useState<UserRole>('PUBLIC');
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hp_theme') !== 'light';
    } catch {
      return true;
    }
  });
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState<boolean>(true);

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [superAdminExists, setSuperAdminExists] = useState<boolean>(true);
  const [adminBootstrapRequiresKey, setAdminBootstrapRequiresKey] = useState<boolean>(false);
  const [adminEmailLocked, setAdminEmailLocked] = useState<boolean>(false);
  const [adminEmailHint, setAdminEmailHint] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'LOGIN' | 'VERIFY' | 'RESET' | 'ADMIN_SETUP' | 'ACCEPT_INVITE'>('LOGIN');
  const [authLoginPortal, setAuthLoginPortal] = useState<'ANY' | 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'SUPER_ADMIN'>('ANY');
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingInviteToken, setPendingInviteToken] = useState<string>('');

  const [cmsConfig, setCmsConfig] = useState<PlatformCMSConfig>(INITIAL_CMS_CONFIG);
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>(SUBSCRIPTION_PLANS);
  const [billingStatus, setBillingStatus] = useState<BillingConfigStatus>({
    stripeConfigured: false,
    webhookSecretConfigured: false,
    publishableKeyConfigured: false,
    missingKeys: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PUBLISHABLE_KEY'],
  });

  // Tenant operational state (starts 100% empty / zero)
  const [carriers, setCarriers] = useState<CarrierAccount[]>([]);
  const [activeCarrierId, setActiveCarrierId] = useState<string>('');
  const [activeCarrier, setActiveCarrier] = useState<CarrierAccount>(EMPTY_CARRIER);

  const [drivers, setDrivers] = useState<DriverProfile[]>([]);
  const [trucks, setTrucks] = useState<TruckAsset[]>([]);
  const [trailers, setTrailers] = useState<TrailerAsset[]>([]);
  const [loads, setLoads] = useState<Load[]>([]);
  const [hosLogs, setHosLogs] = useState<HOSLogEntry[]>([]);
  const [driverClocks, setDriverClocks] = useState<HOSClocks>({
    drivingTimeRemainingSec: 11 * 3600,
    shiftTimeRemainingSec: 14 * 3600,
    cycleTimeRemainingSec: 70 * 3600,
    breakDueInSec: 8 * 3600,
  });
  const [inspections, setInspections] = useState<DVIRInspection[]>([]);
  const [fuelRecords, setFuelRecords] = useState<FuelRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [maintenanceOrders, setMaintenanceOrders] = useState<MaintenanceWorkOrder[]>([]);
  const [settlements, setSettlements] = useState<SettlementStatement[]>([]);
  const [documents, setDocuments] = useState<TruckDocument[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoicePayments, setInvoicePayments] = useState<InvoicePaymentRecord[]>([]);
  const [factoringSchedules, setFactoringSchedules] = useState<FactoringSchedule[]>([]);
  const [insurancePolicies, setInsurancePolicies] = useState<InsurancePolicy[]>([]);
  const [renewals, setRenewals] = useState<RenewalItem[]>([]);
  const [brokers, setBrokers] = useState<BrokerCRMRecord[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>([]);
  const [carrierMembers, setCarrierMembers] = useState<CarrierMember[]>([]);
  const [quickbooksLogs, setQuickbooksLogs] = useState<QuickBooksSyncLog[]>([]);
  const [perUnitProfitability, setPerUnitProfitability] = useState<PerUnitProfitability[]>([]);
  const [dispatcherCommissions, setDispatcherCommissions] = useState<DispatcherCommission[]>([]);
  const [metrics, setMetrics] = useState<WorkspaceMetrics>(EMPTY_METRICS);

  // Super Admin state
  const [webhookLogs, setWebhookLogs] = useState<WebhookEventRecord[]>([]);
  const [discountCodes, setDiscountCodes] = useState<DiscountCode[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserSummary[]>([]);
  const [integrationsStatus, setIntegrationsStatus] = useState<IntegrationStatusMap | null>(null);
  const [adminTotals, setAdminTotals] = useState<Record<string, number> | null>(null);

  // Modals & UI
  const [registrationModalOpen, setRegistrationModalOpen] = useState<boolean>(false);
  const [preselectedPlanId, setPreselectedPlanId] = useState<CarrierAccount['planId'] | null>(null);
  const [preselectedBillingCycle, setPreselectedBillingCycle] = useState<'MONTHLY' | 'ANNUAL' | null>(null);
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState<boolean>(false);
  const [lockedFeatureTitle, setLockedFeatureTitle] = useState<string>('Subscription Plan');
  const [showTruckIntro, setShowTruckIntro] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const openRegistrationWithPlan = useCallback(
    (planId?: CarrierAccount['planId'], cycle?: 'MONTHLY' | 'ANNUAL') => {
      setPreselectedPlanId(planId ?? null);
      setPreselectedBillingCycle(cycle ?? null);
      setRegistrationModalOpen(true);
    },
    []
  );

  // Reference POIs & Real GPS / Live NOAA Weather
  const [truckStops] = useState<TruckStopPOI[]>(INITIAL_TRUCK_STOPS);
  const [weighStations] = useState<WeighStationPOI[]>(INITIAL_WEIGH_STATIONS);
  const [weatherAlerts, setWeatherAlerts] = useState<WeatherRoadAlert[]>([]);
  const [weatherStatusMessage, setWeatherStatusMessage] = useState<string>(
    'Connect GPS to fetch live NOAA weather alerts for your corridor.'
  );
  const [isTrackingGPS, setIsTrackingGPS] = useState<boolean>(false);
  const [gpsStatus, setGpsStatus] = useState<GpsTrackingStatus>('OFFLINE');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsLastUpdated, setGpsLastUpdated] = useState<string | null>(null);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [selectedGpsTruckId, setSelectedGpsTruckId] = useState<string>('');
  const [liveCoordinates, setLiveCoordinates] = useState<{
    lat: number;
    lng: number;
    speedMph: number;
    accuracyMeters?: number;
    heading?: number;
    updatedAt: string;
  } | null>(null);

  const gpsWatchIdRef = useRef<number | null>(null);
  const isTrackingGpsRef = useRef<boolean>(false);
  const lastPingSentRef = useRef<{ lat: number; lng: number; sentAt: number } | null>(null);
  const lastWeatherFetchRef = useRef<{ lat: number; lng: number; fetchedAt: number } | null>(null);
  const lastFixTimestampRef = useRef<number | null>(null);
  const authUserRef = useRef<AuthUser | null>(null);
  const activeCarrierIdRef = useRef<string>('');
  const selectedGpsTruckIdRef = useRef<string>('');

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (type: ToastMessage['type'], title: string, message: string) => {
      const id = 'toast-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      setToasts((prev) => [...prev.slice(-4), { id, type, title, message }]);
      setTimeout(() => dismissToast(id), 5500);
    },
    [dismissToast]
  );

  useEffect(() => {
    if (isDark) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    try {
      localStorage.setItem('hp_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#101C2C' : '#f8fafc');
    }
  }, [isDark]);

  const toggleTheme = useCallback(() => setIsDark((prev) => !prev), []);

  const setRole = useCallback(
    (nextRole: UserRole) => {
      if (nextRole === 'PUBLIC') {
        setRoleState('PUBLIC');
        return;
      }
      if (!authUser) {
        setRoleState(nextRole);
        return;
      }
      if (!canAccessPortal(authUser.role, nextRole)) {
        const fallback = resolveDefaultPortalForUser(authUser);
        setRoleState(fallback);
        showToast('WARNING', 'Access Restricted', `Your ${authUser.role} role cannot open that portal.`);
        return;
      }
      setRoleState(nextRole);
    },
    [authUser, showToast]
  );

  const openAuthModal = useCallback(
    (
      mode: 'LOGIN' | 'VERIFY' | 'RESET' | 'ADMIN_SETUP' | 'ACCEPT_INVITE' = 'LOGIN',
      portal?: 'ANY' | 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'SUPER_ADMIN'
    ) => {
      if (portal) setAuthLoginPortal(portal);
      setAuthError(null);
      setAuthModalMode(mode);
      setAuthModalOpen(true);
    },
    []
  );

  const clearOperationalState = useCallback(() => {
    setActiveCarrierId('');
    setActiveCarrier(EMPTY_CARRIER);
    setDrivers([]);
    setTrucks([]);
    setTrailers([]);
    setLoads([]);
    setHosLogs([]);
    setInspections([]);
    setFuelRecords([]);
    setExpenses([]);
    setMaintenanceOrders([]);
    setSettlements([]);
    setDocuments([]);
    setInvoices([]);
    setInvoicePayments([]);
    setFactoringSchedules([]);
    setInsurancePolicies([]);
    setRenewals([]);
    setBrokers([]);
    setMessages([]);
    setPaymentTransactions([]);
    setCarrierMembers([]);
    setQuickbooksLogs([]);
    setPerUnitProfitability([]);
    setDispatcherCommissions([]);
    setMetrics(EMPTY_METRICS);
  }, []);

  const refreshWorkspace = useCallback(
    async (carrierOverrideId?: string) => {
      try {
        const headers: Record<string, string> = {};
        const cid = carrierOverrideId || activeCarrierId;
        if (cid) headers['x-carrier-id'] = cid;

        const data = await apiFetch<any>('/api/workspace/bootstrap', { headers });
        if (data.empty || !data.activeCarrier) {
          clearOperationalState();
          return;
        }
        setActiveCarrier(data.activeCarrier);
        setActiveCarrierId(data.activeCarrier.id);
        setDrivers(data.drivers || []);
        setTrucks(data.trucks || []);
        setTrailers(data.trailers || []);
        setLoads(data.loads || []);
        setHosLogs(data.hosLogs || []);
        if (data.driverClocks) setDriverClocks(data.driverClocks);
        setInspections(data.inspections || []);
        setFuelRecords(data.fuelRecords || []);
        setExpenses(data.expenses || []);
        setMaintenanceOrders(data.maintenanceOrders || []);
        setSettlements(data.settlements || []);
        setDocuments(data.documents || []);
        setInvoices(data.invoices || []);
        setInvoicePayments(data.invoicePayments || []);
        setFactoringSchedules(data.factoringSchedules || []);
        setInsurancePolicies(data.insurancePolicies || []);
        setRenewals(data.renewals || []);
        setBrokers(data.brokers || []);
        setMessages(data.messages || []);
        setPaymentTransactions(data.paymentTransactions || []);
        setCarrierMembers(data.carrierMembers || []);
        setQuickbooksLogs(data.quickbooksLogs || []);
        setPerUnitProfitability(data.perUnitProfitability || []);
        setDispatcherCommissions(data.dispatcherCommissions || []);
        setMetrics(data.metrics || EMPTY_METRICS);
        if (data.subscriptionPlans) setSubscriptionPlans(data.subscriptionPlans);
        if (data.cmsConfig?.brandName) setCmsConfig(data.cmsConfig);
        if (data.billingStatus) setBillingStatus(data.billingStatus);
      } catch {
        // Ignore when unauthenticated
      }
    },
    [activeCarrierId, clearOperationalState]
  );

  const refreshAdminOverview = useCallback(
    async (opts?: { silent?: boolean }) => {
      try {
        const data = await apiFetch<any>('/api/admin/overview');
        setCarriers(data.carriers || []);
        if (data.plans) setSubscriptionPlans(data.plans);
        if (data.users) setAdminUsers(data.users);
        setDiscountCodes(data.discounts || []);
        setPaymentTransactions(data.transactions || []);
        setWebhookLogs(data.webhooks || []);
        setAuditLogs(data.auditLogs || []);
        if (data.cmsConfig?.brandName) setCmsConfig(data.cmsConfig);
        setIntegrationsStatus(data.integrationsStatus || null);
        setAdminTotals(data.totals || null);
      } catch (err) {
        if (!opts?.silent) {
          showToast(
            'ERROR',
            'Super Admin Access Denied',
            err instanceof Error ? err.message : 'Unable to load Super Admin overview.'
          );
        }
      }
    },
    [showToast]
  );

  // Initial App Boot
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const pub = await apiFetch<any>('/api/public/config');
        if (mounted) {
          if (pub.cmsConfig?.brandName) setCmsConfig(pub.cmsConfig);
          if (pub.subscriptionPlans?.length) setSubscriptionPlans(pub.subscriptionPlans);
          if (pub.billingStatus) setBillingStatus(pub.billingStatus);
        }

        const me = await apiFetch<any>('/api/auth/me');
        if (!mounted) return;
        setSuperAdminExists(Boolean(me.superAdminExists));
        setAdminBootstrapRequiresKey(Boolean(me.adminBootstrapRequiresKey));
        setAdminEmailLocked(Boolean(me.adminEmailLocked));
        setAdminEmailHint(me.adminEmailHint || null);
        if (me.user) {
          setAuthUser(me.user);
          if (me.user.role === 'SUPER_ADMIN') {
            await refreshAdminOverview({ silent: true });
          }
          if (me.carrier) {
            setCarriers((prev) => (prev.length ? prev : [me.carrier]));
            await refreshWorkspace(me.carrier.id);
          }
          setRoleState(resolveDefaultPortalForUser(me.user));
        } else {
          clearStoredSessionToken();
        }
      } catch {
        // Public mode
      } finally {
        if (mounted) setIsLoadingWorkspace(false);
      }
    })();

    const params = new URLSearchParams(window.location.search);
    const inviteParam = params.get('invite');
    if (inviteParam) {
      setPendingInviteToken(inviteParam);
      setAuthError(null);
      setAuthModalMode('ACCEPT_INVITE');
      setAuthModalOpen(true);
      window.history.replaceState({}, '', '/');
    } else if (params.get('checkout') === 'success') {
      showToast('INFO', 'Checkout Returned', 'Waiting for verified Stripe webhook confirmation to update plan status.');
      window.history.replaceState({}, '', '/');
    } else if (params.get('checkout') === 'cancelled') {
      showToast('WARNING', 'Checkout Cancelled', 'Stripe checkout was cancelled before payment completion.');
      window.history.replaceState({}, '', '/');
    }

    const handleSessionExpired = () => {
      if (gpsWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
      isTrackingGpsRef.current = false;
      setIsTrackingGPS(false);
      setGpsStatus('OFFLINE');
      setGpsError(null);
      setLiveCoordinates(null);
      lastFixTimestampRef.current = null;
      lastPingSentRef.current = null;
      clearStoredSessionToken();
      setAuthUser((prev) => {
        if (prev) {
          setCarriers([]);
          clearOperationalState();
          setRoleState('PUBLIC');
          setAuthError('Your session expired or was revoked. Please sign in again.');
          setAuthModalMode('LOGIN');
          setAuthModalOpen(true);
          showToast('WARNING', 'Session Expired', 'Please sign in again to continue.');
        }
        return null;
      });
    };

    window.addEventListener('hp-session-expired', handleSessionExpired);
    return () => {
      mounted = false;
      window.removeEventListener('hp-session-expired', handleSessionExpired);
      if (gpsWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live NOAA weather fetch
  const refreshLiveWeather = useCallback(async (lat: number, lng: number) => {
    try {
      const data = await apiFetch<{ available: boolean; alerts: WeatherRoadAlert[]; reason?: string }>(
        `/api/weather?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
      );
      if (data.available) {
        setWeatherAlerts(data.alerts || []);
        setWeatherStatusMessage(
          data.alerts.length > 0
            ? `${data.alerts.length} active NOAA advisory(s) near your coordinates.`
            : 'No active NOAA severe weather warnings at your current coordinates.'
        );
      } else {
        setWeatherAlerts([]);
        setWeatherStatusMessage(data.reason || 'Live NOAA weather unavailable for these coordinates.');
      }
    } catch {
      setWeatherAlerts([]);
      setWeatherStatusMessage('Unable to reach NOAA weather alert service.');
    }
  }, []);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  useEffect(() => {
    activeCarrierIdRef.current = activeCarrierId;
  }, [activeCarrierId]);

  useEffect(() => {
    selectedGpsTruckIdRef.current = selectedGpsTruckId;
  }, [selectedGpsTruckId]);

  const refreshFleetLocations = useCallback(async () => {
    const user = authUserRef.current;
    const cid = activeCarrierIdRef.current || user?.carrierId;
    if (!user || !cid) return;
    try {
      const headers: Record<string, string> = { 'x-carrier-id': cid };
      const data = await apiFetch<{
        trucks?: Array<{
          id: string;
          gpsConnected: boolean;
          currentLocation: TruckAsset['currentLocation'];
        }>;
      }>('/api/gps/fleet', { headers });
      if (!Array.isArray(data.trucks)) return;
      const byId: Record<string, { gpsConnected: boolean; currentLocation: TruckAsset['currentLocation'] }> = {};
      for (const item of data.trucks) {
        byId[item.id] = { gpsConnected: item.gpsConnected, currentLocation: item.currentLocation };
      }
      setTrucks((prev) =>
        prev.map((trk) => {
          const live = byId[trk.id];
          if (!live) return trk;
          return {
            ...trk,
            gpsConnected: live.gpsConnected,
            currentLocation: live.currentLocation,
          };
        })
      );
    } catch {
      // Ignore background telemetry polling errors
    }
  }, []);

  useEffect(() => {
    if (!authUser || !activeCarrierId || role === 'PUBLIC') return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshFleetLocations();
      }
    }, 12_000);
    return () => clearInterval(interval);
  }, [authUser, activeCarrierId, role, refreshFleetLocations]);

  // Stale GPS fix watchdog (marks active fix STALE if > 90s without update)
  useEffect(() => {
    if (!isTrackingGPS) return;
    const timer = setInterval(() => {
      if (!lastFixTimestampRef.current) return;
      if (Date.now() - lastFixTimestampRef.current > 90_000) {
        setGpsStatus((prev) => (prev === 'ACTIVE' || prev === 'POOR_SIGNAL' ? 'STALE' : prev));
        setGpsError('No fresh GPS update received in the last 90 seconds. Signal may be obstructed.');
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [isTrackingGPS]);

  const stopGPSTracking = useCallback(
    (opts?: { notifyServer?: boolean; nextStatus?: GpsTrackingStatus; errorMsg?: string | null }) => {
      if (gpsWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
      isTrackingGpsRef.current = false;
      setIsTrackingGPS(false);
      setGpsStatus(opts?.nextStatus ?? 'OFFLINE');
      setGpsError(opts?.errorMsg ?? null);
      setLiveCoordinates(null);
      setGpsAccuracyMeters(null);
      lastFixTimestampRef.current = null;
      lastPingSentRef.current = null;

      const user = authUserRef.current;
      const cid = activeCarrierIdRef.current || user?.carrierId;
      if (opts?.notifyServer !== false && user && cid) {
        const truckIdToDisconnect = selectedGpsTruckIdRef.current || undefined;
        apiFetch<{ truckId?: string | null }>('/api/gps/ping', {
          method: 'POST',
          headers: { 'x-carrier-id': cid },
          body: JSON.stringify({ disconnected: true, truckId: truckIdToDisconnect }),
        })
          .then((res) => {
            if (res?.truckId) {
              setTrucks((prev) =>
                prev.map((t) => (t.id === res.truckId ? { ...t, gpsConnected: false } : t))
              );
            }
          })
          .catch(() => {});
      }
    },
    []
  );

  const startGPSTracking = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('UNSUPPORTED');
      setGpsError('Geolocation is not supported by this browser or device.');
      setIsTrackingGPS(false);
      setLiveCoordinates(null);
      showToast('ERROR', 'GPS Unavailable', 'This browser or device does not support geolocation.');
      return;
    }

    if (
      typeof window !== 'undefined' &&
      window.isSecureContext === false &&
      !['localhost', '127.0.0.1'].includes(window.location.hostname)
    ) {
      setGpsStatus('DENIED');
      setGpsError('Browser geolocation requires HTTPS. Open HaulPilot 360 over a secure HTTPS URL.');
      setIsTrackingGPS(false);
      showToast('ERROR', 'HTTPS Required for GPS', 'Browser geolocation requires a secure HTTPS connection.');
      return;
    }

    if (gpsWatchIdRef.current !== null) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }

    isTrackingGpsRef.current = true;
    setIsTrackingGPS(true);
    setGpsStatus('REQUESTING');
    setGpsError(null);
    lastPingSentRef.current = null;

    let announcedFirstFix = false;

    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        if (!isTrackingGpsRef.current) return;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const speedMph =
          typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0
            ? Math.round(pos.coords.speed * 2.23694)
            : 0;
        const accuracyMeters =
          typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
            ? Math.max(0, Math.round(pos.coords.accuracy))
            : undefined;
        const heading =
          typeof pos.coords.heading === 'number' &&
          Number.isFinite(pos.coords.heading) &&
          pos.coords.heading >= 0 &&
          pos.coords.heading <= 360
            ? Math.round(pos.coords.heading)
            : undefined;
        const nowMs = Date.now();
        const updatedAt = new Date(nowMs).toISOString();

        lastFixTimestampRef.current = nowMs;
        const nextStatus: GpsTrackingStatus =
          accuracyMeters !== undefined && accuracyMeters > 250 ? 'POOR_SIGNAL' : 'ACTIVE';

        setLiveCoordinates({
          lat,
          lng,
          speedMph,
          accuracyMeters,
          heading,
          updatedAt,
        });
        setGpsStatus(nextStatus);
        setGpsAccuracyMeters(accuracyMeters ?? null);
        setGpsLastUpdated(updatedAt);
        setGpsError(
          nextStatus === 'POOR_SIGNAL'
            ? `Low GPS accuracy (±${accuracyMeters}m). Network/cell tower estimate active.`
            : null
        );

        if (!announcedFirstFix) {
          announcedFirstFix = true;
          showToast(
            nextStatus === 'POOR_SIGNAL' ? 'WARNING' : 'SUCCESS',
            nextStatus === 'POOR_SIGNAL' ? 'Weak GPS Signal' : 'Live GPS Connected',
            `Fix acquired (${lat.toFixed(4)}, ${lng.toFixed(4)}${accuracyMeters !== undefined ? `, ±${accuracyMeters}m` : ''}).`
          );
        }

        // Throttle backend /api/gps/ping calls for battery efficiency
        const user = authUserRef.current;
        const cid = activeCarrierIdRef.current || user?.carrierId;
        const prevPing = lastPingSentRef.current;
        const hiddenTab = typeof document !== 'undefined' && document.visibilityState === 'hidden';
        const minIntervalMs = hiddenTab ? 45_000 : 20_000;
        const movedMeters = prevPing ? haversineDistanceMeters(prevPing.lat, prevPing.lng, lat, lng) : Infinity;

        if (user && cid && (!prevPing || movedMeters >= 50 || nowMs - prevPing.sentAt >= minIntervalMs)) {
          lastPingSentRef.current = { lat, lng, sentAt: nowMs };
          try {
            const pingRes = await apiFetch<{
              ok: boolean;
              recorded?: boolean;
              truckId?: string;
              message?: string;
              location?: TruckAsset['currentLocation'];
            }>('/api/gps/ping', {
              method: 'POST',
              headers: { 'x-carrier-id': cid },
              body: JSON.stringify({
                truckId: selectedGpsTruckIdRef.current || undefined,
                lat,
                lng,
                speedMph,
                accuracyMeters,
                heading,
              }),
            });
            if (pingRes.recorded && pingRes.truckId && pingRes.location) {
              setTrucks((prev) =>
                prev.map((t) =>
                  t.id === pingRes.truckId ? { ...t, gpsConnected: true, currentLocation: pingRes.location! } : t
                )
              );
            }
          } catch {
            // Keep live local coordinates visible even if temporary network error occurs
          }
        }

        // Throttle NOAA live weather updates
        const prevWx = lastWeatherFetchRef.current;
        const wxMovedMeters = prevWx ? haversineDistanceMeters(prevWx.lat, prevWx.lng, lat, lng) : Infinity;
        if (!prevWx || wxMovedMeters >= 15_000 || nowMs - prevWx.fetchedAt >= 10 * 60_000) {
          lastWeatherFetchRef.current = { lat, lng, fetchedAt: nowMs };
          await refreshLiveWeather(lat, lng);
        }
      },
      (geoErr) => {
        if (!isTrackingGpsRef.current) return;
        if (geoErr.code === 1) {
          // PERMISSION_DENIED
          stopGPSTracking({
            notifyServer: true,
            nextStatus: 'DENIED',
            errorMsg:
              'Location permission was denied. Enable Location Access for this site in your browser settings and try again.',
          });
          showToast('ERROR', 'GPS Permission Denied', 'Allow browser location access in site settings to track live GPS.');
        } else if (geoErr.code === 2) {
          // POSITION_UNAVAILABLE
          setGpsStatus('UNAVAILABLE');
          setGpsError('Device GPS position is currently unavailable. Check device location services or GPS signal.');
          showToast('WARNING', 'GPS Position Unavailable', 'Unable to determine device coordinates right now.');
        } else {
          // TIMEOUT (3)
          setGpsStatus('TIMEOUT');
          setGpsError('Timed out waiting for a GPS satellite/network fix. Still listening for signal...');
          showToast('WARNING', 'GPS Signal Timeout', 'Waiting for a stronger GPS lock...');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );
  }, [refreshLiveWeather, showToast, stopGPSTracking]);

  // Real Browser Geolocation Tracking Toggle (NEVER simulated coordinates)
  const toggleGPSTracking = useCallback(() => {
    if (isTrackingGPS || gpsWatchIdRef.current !== null) {
      stopGPSTracking({ notifyServer: true, nextStatus: 'OFFLINE', errorMsg: null });
      showToast('INFO', 'GPS Disconnected', 'Live geolocation tracking stopped.');
      return;
    }
    startGPSTracking();
  }, [isTrackingGPS, startGPSTracking, stopGPSTracking, showToast]);

  // Auth Methods
  const login = async (
    email: string,
    password: string,
    portalType?: 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'SUPER_ADMIN' | 'ANY'
  ): Promise<boolean> => {
    setAuthError(null);
    try {
      const res = await apiFetch<any>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, portalType }),
      });
      if (res.sessionToken) setStoredSessionToken(res.sessionToken);
      setAuthUser(res.user);
      if (res.user.role === 'SUPER_ADMIN') {
        await refreshAdminOverview();
      } else if (res.carrier) {
        setCarriers([res.carrier]);
        await refreshWorkspace(res.carrier.id);
      } else {
        setCarriers([]);
        clearOperationalState();
      }
      const nextPortal = resolveDefaultPortalForUser(res.user, portalType);
      setRoleState(nextPortal);
      setAuthModalOpen(false);
      showToast('SUCCESS', 'Signed In', `Welcome back, ${res.user.name}.`);
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid email or password.';
      setAuthError(message);
      showToast('ERROR', 'Sign In Failed', message);
      return false;
    }
  };

  const logout = async () => {
    // Disconnect active GPS watch & truck live flag BEFORE clearing session token
    stopGPSTracking({ notifyServer: true, nextStatus: 'OFFLINE', errorMsg: null });
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    clearStoredSessionToken();
    setSelectedGpsTruckId('');
    setAuthUser(null);
    setAuthError(null);
    setCarriers([]);
    clearOperationalState();
    setRoleState('PUBLIC');
    showToast('INFO', 'Signed Out', 'Your session has ended cleanly.');
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<boolean> => {
    try {
      const res = await apiFetch<any>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.sessionToken) setStoredSessionToken(res.sessionToken);
      showToast('SUCCESS', 'Password Updated', 'Your account password has been changed.');
      return true;
    } catch (err) {
      showToast('ERROR', 'Password Change Failed', err instanceof Error ? err.message : 'Could not update password.');
      return false;
    }
  };

  const registerAccount = async (payload: Record<string, any>) => {
    const res = await apiFetch<any>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.sessionToken) setStoredSessionToken(res.sessionToken);
    setAuthError(null);
    setAuthUser(res.user);
    if (res.carrier) {
      setCarriers([res.carrier]);
      await refreshWorkspace(res.carrier.id);
    }
    return { ok: true, emailDelivery: res.emailDelivery };
  };

  const verifyEmail = async (code: string): Promise<boolean> => {
    setAuthError(null);
    try {
      await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      setAuthUser((prev) => (prev ? { ...prev, emailVerified: true } : prev));
      showToast('SUCCESS', 'Email Verified', 'Your account email is now verified.');
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid code.';
      setAuthError(message);
      showToast('ERROR', 'Verification Failed', message);
      return false;
    }
  };

  const resendVerification = async () => {
    try {
      return await apiFetch<any>('/api/auth/resend-verification', { method: 'POST' });
    } catch (err) {
      showToast('ERROR', 'Resend Failed', err instanceof Error ? err.message : 'Unable to send code.');
      return null;
    }
  };

  const acceptInvitation = async (token: string, password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const acceptRes = await apiFetch<any>('/api/auth/accept-invite', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim(), password }),
      });
      if (acceptRes.sessionToken) setStoredSessionToken(acceptRes.sessionToken);
      const me = await apiFetch<any>('/api/auth/me');
      if (me.user) {
        setAuthUser(me.user);
        if (me.carrier) {
          setCarriers([me.carrier]);
          await refreshWorkspace(me.carrier.id);
        }
        setRoleState(resolveDefaultPortalForUser(me.user));
      }
      setPendingInviteToken('');
      setAuthModalOpen(false);
      showToast('SUCCESS', 'Invitation Accepted', 'Welcome to your carrier team workspace.');
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to accept invitation.';
      setAuthError(message);
      showToast('ERROR', 'Invite Failed', message);
      return false;
    }
  };

  const bootstrapSuperAdmin = async (name: string, email: string, password: string, setupKey?: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const res = await apiFetch<any>('/api/auth/bootstrap-admin', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, setupKey }),
      });
      if (res.sessionToken) setStoredSessionToken(res.sessionToken);
      setAuthUser(res.user);
      setSuperAdminExists(true);
      await refreshAdminOverview();
      setRoleState('SUPER_ADMIN');
      setAuthModalOpen(false);
      showToast('SUCCESS', 'Super Admin Created', 'Platform administration portal unlocked.');
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create admin.';
      setAuthError(message);
      showToast('ERROR', 'Setup Failed', message);
      return false;
    }
  };

  const switchCarrier = (carrierId: string) => {
    setActiveCarrierId(carrierId);
    refreshWorkspace(carrierId);
  };

  // Billing
  const startStripeCheckout = async (
    planId: CarrierAccount['planId'],
    cycle: 'MONTHLY' | 'ANNUAL',
    discountCode?: string
  ) => {
    try {
      const res = await apiFetch<{ checkoutUrl: string }>('/api/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({ planId, billingCycle: cycle, discountCode }),
      });
      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
        return { ok: true };
      }
      return { ok: false, error: 'Stripe did not return a checkout URL.' };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Unable to launch Stripe Checkout.',
        missingKeys: err?.payload?.missingKeys,
      };
    }
  };

  const openStripePortal = async () => {
    try {
      const res = await apiFetch<{ portalUrl: string }>('/api/billing/portal', { method: 'POST' });
      if (res.portalUrl) window.location.href = res.portalUrl;
    } catch (err) {
      showToast('WARNING', 'Stripe Billing Portal', err instanceof Error ? err.message : 'Portal unavailable.');
    }
  };

  const cancelSubscription = async () => {
    try {
      await apiFetch('/api/billing/cancel', { method: 'POST' });
      await refreshWorkspace();
      showToast('INFO', 'Cancellation Scheduled', 'Subscription remains active until period end.');
    } catch (err) {
      showToast('ERROR', 'Cancel Failed', err instanceof Error ? err.message : 'Unable to cancel.');
    }
  };

  const reactivateSubscription = async () => {
    try {
      await apiFetch('/api/billing/reactivate', { method: 'POST' });
      await refreshWorkspace();
      showToast('SUCCESS', 'Subscription Reactivated', 'Auto-renewal has been restored.');
    } catch (err) {
      showToast('ERROR', 'Reactivate Failed', err instanceof Error ? err.message : 'Unable to reactivate.');
    }
  };

  const triggerFeatureGate = (featureTitle: string): boolean => {
    if (!authUser) {
      setAuthModalMode('LOGIN');
      setAuthModalOpen(true);
      return false;
    }
    if (!cmsConfig.subscriptionGateEnabled || authUser.role === 'SUPER_ADMIN') return true;
    if (
      activeCarrier.subscriptionStatus === 'ACTIVE' ||
      activeCarrier.subscriptionStatus === 'TRIALING' ||
      activeCarrier.subscriptionStatus === 'TRIAL' ||
      activeCarrier.subscriptionStatus === 'GRACE_PERIOD'
    ) {
      return true;
    }
    setLockedFeatureTitle(featureTitle);
    setSubscriptionModalOpen(true);
    return false;
  };

  const handleApiError = useCallback(
    (err: unknown, fallbackTitle: string) => {
      const status = (err as { status?: number } | null)?.status;
      if (status === 401) {
        setAuthUser(null);
        setCarriers([]);
        clearOperationalState();
        setRole('PUBLIC');
        setAuthModalMode('LOGIN');
        setAuthModalOpen(true);
        showToast('ERROR', 'Authentication Required', 'Your session expired or you are signed out. Please sign in.');
        return;
      }
      showToast('ERROR', fallbackTitle, err instanceof Error ? err.message : 'Request failed.');
    },
    [clearOperationalState, showToast]
  );

  // Admin Mutations
  const updateCMSConfig = async (cfg: Partial<PlatformCMSConfig>): Promise<boolean> => {
    if (!authUser || authUser.role !== 'SUPER_ADMIN') {
      if (!authUser) {
        setAuthModalMode('LOGIN');
        setAuthModalOpen(true);
      }
      showToast('ERROR', 'Super Admin Required', 'Sign in as Super Admin to update platform CMS settings.');
      return false;
    }
    try {
      const res = await apiFetch<{ cmsConfig: PlatformCMSConfig }>('/api/admin/cms', {
        method: 'PUT',
        body: JSON.stringify(cfg),
      });
      setCmsConfig(res.cmsConfig);
      showToast('SUCCESS', 'Platform CMS Saved', 'Configuration persisted to SQLite.');
      return true;
    } catch (err) {
      handleApiError(err, 'CMS Update Failed');
      return false;
    }
  };

  const updateSubscriptionPlan = async (
    planId: CarrierAccount['planId'],
    updates: Partial<SubscriptionPlan>
  ): Promise<boolean> => {
    if (!authUser || authUser.role !== 'SUPER_ADMIN') {
      if (!authUser) {
        setAuthModalMode('LOGIN');
        setAuthModalOpen(true);
      }
      showToast('ERROR', 'Super Admin Required', 'Sign in as Super Admin to edit subscription plans.');
      return false;
    }
    try {
      await apiFetch(`/api/admin/plans/${planId}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      await refreshAdminOverview();
      showToast('SUCCESS', 'Plan Updated', `${planId} pricing and limits saved.`);
      return true;
    } catch (err) {
      handleApiError(err, 'Plan Update Failed');
      return false;
    }
  };

  const createSubscriptionPlan = async (
    plan: Partial<SubscriptionPlan> & { id: string; name: string }
  ): Promise<boolean> => {
    if (!authUser || authUser.role !== 'SUPER_ADMIN') {
      showToast('ERROR', 'Super Admin Required', 'Sign in as Super Admin to create custom subscription plans.');
      return false;
    }
    try {
      await apiFetch('/api/admin/plans', {
        method: 'POST',
        body: JSON.stringify(plan),
      });
      await refreshAdminOverview();
      showToast('SUCCESS', 'Subscription Plan Created', `${plan.name} is now live.`);
      return true;
    } catch (err) {
      handleApiError(err, 'Plan Creation Failed');
      return false;
    }
  };

  const togglePlanActive = async (planId: string, isActive: boolean): Promise<boolean> => {
    if (!authUser || authUser.role !== 'SUPER_ADMIN') {
      showToast('ERROR', 'Super Admin Required', 'Sign in as Super Admin to toggle plan visibility.');
      return false;
    }
    try {
      await apiFetch(`/api/admin/plans/${planId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      });
      await refreshAdminOverview();
      showToast('INFO', 'Plan Status Updated', `${planId} marked ${isActive ? 'ACTIVE' : 'INACTIVE'}.`);
      return true;
    } catch (err) {
      handleApiError(err, 'Plan Status Failed');
      return false;
    }
  };

  const updateAdminUser = async (userId: string, updates: { isActive?: boolean; role?: string }): Promise<boolean> => {
    if (!authUser || authUser.role !== 'SUPER_ADMIN') {
      showToast('ERROR', 'Super Admin Required', 'Sign in as Super Admin to modify platform users.');
      return false;
    }
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      await refreshAdminOverview();
      showToast('SUCCESS', 'User Account Updated', 'Platform user permissions persisted.');
      return true;
    } catch (err) {
      handleApiError(err, 'User Update Failed');
      return false;
    }
  };

  const updateCarrierBranding = async (
    carrierId: string,
    updates: { brandName: string; logoUrl: string; primaryColor: string; accentColor: string }
  ): Promise<boolean> => {
    if (!authUser || authUser.role !== 'SUPER_ADMIN') {
      if (!authUser) {
        setAuthModalMode('LOGIN');
        setAuthModalOpen(true);
      }
      showToast('ERROR', 'Super Admin Required', 'Sign in as Super Admin to update carrier branding.');
      return false;
    }
    try {
      await apiFetch(`/api/admin/carriers/${carrierId}/branding`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      await refreshAdminOverview();
      if (carrierId === activeCarrierId) await refreshWorkspace(carrierId);
      showToast('SUCCESS', 'Carrier Branding Saved', 'Carrier branding settings have been updated.');
      return true;
    } catch (err) {
      handleApiError(err, 'Carrier Branding Update Failed');
      return false;
    }
  };
  const createCarrierAndInviteOwner = async (
    details: {
      companyName: string;
      ownerName: string;
      ownerEmail: string;
      dotNumber?: string;
      mcNumber?: string;
      address?: string;
      city?: string;
      state?: string;
      zip?: string;
      phone?: string;
      fleetSize?: string;
      businessType?: string;
    }
  ): Promise<{ ok: boolean; inviteUrl?: string; emailSent?: boolean; emailConfigured?: boolean }> => {
    if (!authUser || authUser.role !== 'SUPER_ADMIN') {
      if (!authUser) {
        setAuthModalMode('LOGIN');
        setAuthModalOpen(true);
      }
      showToast('ERROR', 'Super Admin Required', 'Sign in as Super Admin to create carrier accounts.');
      return { ok: false };
    }

    try {
      const result = await apiFetch('/api/admin/carriers', {
        method: 'POST',
        body: JSON.stringify(details),
      });

      await refreshAdminOverview();

      const emailSent = Boolean(result?.emailDelivery?.sent);
      const emailConfigured = Boolean(result?.emailDelivery?.smtpConfigured);

      showToast(
        'SUCCESS',
        'Carrier Created',
        emailSent
          ? 'Carrier workspace created and owner invitation email sent.'
          : 'Carrier workspace created. Copy the invitation link and share it with the owner.'
      );

      return {
        ok: true,
        inviteUrl: result?.inviteUrl,
        emailSent,
        emailConfigured,
      };
    } catch (err) {
      handleApiError(err, 'Carrier Creation Failed');
      return { ok: false };
    }
  };
  const updateCarrierStatus = async (
    carrierId: string,
    status: CarrierAccount['subscriptionStatus'],
    planId?: CarrierAccount['planId']
  ): Promise<boolean> => {
    if (!authUser || authUser.role !== 'SUPER_ADMIN') {
      if (!authUser) {
        setAuthModalMode('LOGIN');
        setAuthModalOpen(true);
      }
      showToast('ERROR', 'Super Admin Required', 'Sign in as Super Admin to modify carrier accounts.');
      return false;
    }
    try {
      await apiFetch(`/api/admin/carriers/${carrierId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ subscriptionStatus: status, planId }),
      });
      await refreshAdminOverview();
      if (carrierId === activeCarrierId) await refreshWorkspace(carrierId);
      showToast('INFO', 'Carrier Updated', `Carrier status set to ${status}.`);
      return true;
    } catch (err) {
      handleApiError(err, 'Carrier Update Failed');
      return false;
    }
  };

  const resetAllData = async (): Promise<boolean> => {
    if (!authUser || authUser.role !== 'SUPER_ADMIN') {
      if (!authUser) {
        setAuthModalMode('LOGIN');
        setAuthModalOpen(true);
      }
      showToast('ERROR', 'Super Admin Required', 'Sign in as Super Admin to perform a clean database reset.');
      return false;
    }
    try {
      await apiFetch('/api/admin/reset-clean', { method: 'POST' });
      clearOperationalState();
      await refreshAdminOverview();
      showToast('INFO', 'Clean Reset Complete', 'All operational records cleared and sequences reset to 0001.');
      return true;
    } catch (err) {
      handleApiError(err, 'Clean Reset Failed');
      return false;
    }
  };

  // Operations Mutations (require authenticated workspace)
  const mutateAndRefresh = async (
    promise: Promise<any>,
    successTitle: string,
    successMsg: string
  ): Promise<boolean> => {
    try {
      await promise;
      await refreshWorkspace();
      showToast('SUCCESS', successTitle, successMsg);
      return true;
    } catch (err) {
      handleApiError(err, 'Action Failed');
      return false;
    }
  };

  const addDriver = async (driver: Omit<DriverProfile, 'id'>) => {
    return await mutateAndRefresh(
      apiFetch('/api/drivers', { method: 'POST', body: JSON.stringify(driver) }),
      'Driver Enrolled',
      `${driver.name} added to carrier roster.`
    );
  };

  const updateDriver = async (driver: DriverProfile) => {
    return await mutateAndRefresh(
      apiFetch(`/api/drivers/${driver.id}`, { method: 'PUT', body: JSON.stringify(driver) }),
      'Driver Updated',
      `${driver.name} profile saved.`
    );
  };

  // Offline Telematics Queue (HOS & DVIR) with Safe Sync on Reconnect
  const OFFLINE_QUEUE_KEY = 'hp_offline_queue';

  const enqueueOfflineAction = useCallback((action: { type: 'HOS_DUTY' | 'DVIR'; url: string; payload: any }) => {
    try {
      const existing = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]') as any[];
      const next = [...existing, { ...action, queuedAt: new Date().toISOString() }];
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('hp-offline-queue-updated', { detail: next.length }));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const flushOfflineQueue = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (!authUser?.carrierId) return;
    let items: Array<{ type: string; url: string; payload: any }> = [];
    try {
      items = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
    } catch {
      items = [];
    }
    if (!items.length) return;

    const remaining: typeof items = [];
    let syncedCount = 0;
    for (const item of items) {
      try {
        await apiFetch(item.url, { method: 'POST', body: JSON.stringify(item.payload) });
        syncedCount += 1;
      } catch (err: any) {
        if (!err?.status) {
          remaining.push(item);
        }
      }
    }
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    window.dispatchEvent(new CustomEvent('hp-offline-queue-updated', { detail: remaining.length }));
    if (syncedCount > 0) {
      await refreshWorkspace();
      showToast('SUCCESS', 'Offline Telematics Synced', `Synchronized ${syncedCount} queued HOS/DVIR record(s) to SQLite.`);
    }
  }, [authUser?.carrierId, refreshWorkspace, showToast]);

  useEffect(() => {
    window.addEventListener('online', flushOfflineQueue);
    return () => window.removeEventListener('online', flushOfflineQueue);
  }, [flushOfflineQueue]);

  useEffect(() => {
    if (authUser?.carrierId && (typeof navigator === 'undefined' || navigator.onLine)) {
      flushOfflineQueue();
    }
  }, [authUser?.carrierId, flushOfflineQueue]);

  const setDutyStatus = async (driverId: string, status: DutyStatus, notes?: string) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueOfflineAction({ type: 'HOS_DUTY', url: '/api/hos/duty', payload: { driverId, status, notes } });
      setDrivers((prev) =>
        prev.map((d) => (d.id === driverId ? { ...d, currentDutyStatus: status, statusSince: new Date().toISOString() } : d))
      );
      showToast('INFO', 'Queued Offline (HOS)', `Duty status ${status.replace(/_/g, ' ')} saved locally for auto-sync.`);
      return true;
    }
    return await mutateAndRefresh(
      apiFetch('/api/hos/duty', {
        method: 'POST',
        body: JSON.stringify({ driverId, status, notes }),
      }),
      'HOS Duty Status Logged',
      `Status changed to ${status.replace(/_/g, ' ')}.`
    );
  };

  const addTruck = async (truck: Omit<TruckAsset, 'id'>) => {
    return await mutateAndRefresh(
      apiFetch('/api/trucks', { method: 'POST', body: JSON.stringify(truck) }),
      'Power Unit Enrolled',
      `${truck.make} ${truck.model} saved to fleet.`
    );
  };

  const updateTruck = async (truck: TruckAsset) => {
    return await mutateAndRefresh(
      apiFetch(`/api/trucks/${truck.id}`, { method: 'PUT', body: JSON.stringify(truck) }),
      'Power Unit Updated',
      `${truck.unitNumber} saved.`
    );
  };

  const deleteTruck = async (id: string) => {
    return await mutateAndRefresh(
      apiFetch(`/api/trucks/${id}`, { method: 'DELETE' }),
      'Power Unit Removed',
      'Unit removed from fleet.'
    );
  };

  const addTrailer = async (trailer: Omit<TrailerAsset, 'id'>) => {
    return await mutateAndRefresh(
      apiFetch('/api/trailers', { method: 'POST', body: JSON.stringify(trailer) }),
      'Trailer Registered',
      `${trailer.type.replace(/_/g, ' ')} added to trailer pool.`
    );
  };

  const updateTrailer = async (trailer: TrailerAsset) => {
    return await mutateAndRefresh(
      apiFetch(`/api/trailers/${trailer.id}`, { method: 'PUT', body: JSON.stringify(trailer) }),
      'Trailer Updated',
      `${trailer.unitNumber} saved.`
    );
  };

  const deleteTrailer = async (id: string) => {
    return await mutateAndRefresh(
      apiFetch(`/api/trailers/${id}`, { method: 'DELETE' }),
      'Trailer Removed',
      'Trailer retired.'
    );
  };

  const addLoad = async (load: Omit<Load, 'id' | 'createdDate' | 'loadNumber'> & { loadNumber?: string }) => {
    return await mutateAndRefresh(
      apiFetch('/api/loads', { method: 'POST', body: JSON.stringify(load) }),
      'Load Created',
      `Load registered for ${load.brokerOrShipper}.`
    );
  };

  const updateLoad = async (load: Partial<Load> & { id: string }) => {
    return await mutateAndRefresh(
      apiFetch(`/api/loads/${load.id}`, { method: 'PUT', body: JSON.stringify(load) }),
      'Load Updated',
      `Load ${load.loadNumber || ''} changes saved.`
    );
  };

  const updateLoadStatus = async (loadId: string, status: LoadStatus) => {
    return await mutateAndRefresh(
      apiFetch(`/api/loads/${loadId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
      'Load Status Updated',
      `Marked ${status.replace(/_/g, ' ')}.`
    );
  };

  const assignLoad = async (loadId: string, driverId?: string, truckId?: string, trailerId?: string) => {
    return await mutateAndRefresh(
      apiFetch(`/api/loads/${loadId}/assign`, {
        method: 'POST',
        body: JSON.stringify({ driverId, truckId, trailerId }),
      }),
      'Dispatch Confirmed',
      'Driver and power unit dispatched.'
    );
  };

  const deleteLoad = async (id: string) => {
    return await mutateAndRefresh(
      apiFetch(`/api/loads/${id}`, { method: 'DELETE' }),
      'Load Deleted',
      'Load removed.'
    );
  };

  const certifyHOSLog = async (logId: string) => {
    return await mutateAndRefresh(
      apiFetch(`/api/hos/${logId}/certify`, { method: 'PATCH' }),
      'HOS Log Certified',
      'FMCSA driver certification recorded.'
    );
  };

  const addInspection = async (inspection: Omit<DVIRInspection, 'id'>) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueOfflineAction({ type: 'DVIR', url: '/api/dvir', payload: inspection });
      setInspections((prev) => [{ ...inspection, id: 'offline-dvir-' + Date.now() }, ...prev]);
      showToast('INFO', 'Queued Offline (DVIR)', `${inspection.type.replace(/_/g, '-')} DVIR saved locally for auto-sync.`);
      return true;
    }
    return await mutateAndRefresh(
      apiFetch('/api/dvir', { method: 'POST', body: JSON.stringify(inspection) }),
      'DVIR Filed',
      `${inspection.type.replace(/_/g, '-')} inspection recorded.`
    );
  };

  const resolveDefect = async (inspectionId: string, defectId: string, resolutionNote: string) => {
    return await mutateAndRefresh(
      apiFetch(`/api/dvir/${inspectionId}/defects/${defectId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ resolvedBy: resolutionNote }),
      }),
      'Defect Resolved',
      'Mechanic sign-off saved.'
    );
  };

  const addFuelRecord = async (rec: Omit<FuelRecord, 'id'>) => {
    return await mutateAndRefresh(
      apiFetch('/api/fuel', { method: 'POST', body: JSON.stringify(rec) }),
      'Fuel Logged',
      `${rec.gallons} gal recorded in ${rec.state} for IFTA.`
    );
  };

  const deleteFuelRecord = async (id: string) => {
    return await mutateAndRefresh(
      apiFetch(`/api/fuel/${id}`, { method: 'DELETE' }),
      'Fuel Record Deleted',
      'Fuel receipt removed.'
    );
  };

  const addExpense = async (exp: Omit<ExpenseRecord, 'id'>) => {
    return await mutateAndRefresh(
      apiFetch('/api/expenses', { method: 'POST', body: JSON.stringify(exp) }),
      'Expense Logged',
      `$${exp.amount.toFixed(2)} ${exp.category} saved.`
    );
  };

  const approveExpense = async (id: string) => {
    return await mutateAndRefresh(
      apiFetch(`/api/expenses/${id}/approve`, { method: 'PATCH' }),
      'Expense Approved',
      'Ready for driver settlement reimbursement.'
    );
  };

  const addMaintenanceOrder = async (order: Omit<MaintenanceWorkOrder, 'id' | 'createdDate'>) => {
    return await mutateAndRefresh(
      apiFetch('/api/maintenance', { method: 'POST', body: JSON.stringify(order) }),
      'Work Order Created',
      `Scheduled ${order.serviceType} maintenance.`
    );
  };

  const updateMaintenanceStatus = async (orderId: string, status: MaintenanceWorkOrder['status']) => {
    return await mutateAndRefresh(
      apiFetch(`/api/maintenance/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
      'Maintenance Updated',
      `Work order marked ${status}.`
    );
  };

  const generateSettlement = async (driverId: string) => {
    return await mutateAndRefresh(
      apiFetch('/api/settlements/generate', { method: 'POST', body: JSON.stringify({ driverId }) }),
      'Settlement Generated',
      'Statement calculated from delivered loads & approved expenses.'
    );
  };

  const updateSettlementStatus = async (id: string, status: SettlementStatement['status']) => {
    return await mutateAndRefresh(
      apiFetch(`/api/settlements/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
      'Settlement Updated',
      `Settlement marked ${status}.`
    );
  };

  const addDocument = async (doc: Omit<TruckDocument, 'id' | 'verified'> & { fileBase64?: string }) => {
    return await mutateAndRefresh(
      apiFetch('/api/documents', { method: 'POST', body: JSON.stringify(doc) }),
      'Document Saved',
      `${doc.title} stored in Safety Vault.`
    );
  };

  const deleteDocument = async (id: string) => {
    return await mutateAndRefresh(
      apiFetch(`/api/documents/${id}`, { method: 'DELETE' }),
      'Document Deleted',
      'Document removed from vault.'
    );
  };

  const addInvoice = async (inv: Omit<Invoice, 'id' | 'invoiceNumber'> & { invoiceNumber?: string }) => {
    return await mutateAndRefresh(
      apiFetch('/api/invoices', { method: 'POST', body: JSON.stringify(inv) }),
      'Invoice Issued',
      `Invoice submitted for ${inv.brokerName}.`
    );
  };

  const updateInvoiceStatus = async (id: string, status: Invoice['status']) => {
    return await mutateAndRefresh(
      apiFetch(`/api/invoices/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
      'Invoice Updated',
      `Invoice marked ${status}.`
    );
  };

  const recordInvoicePayment = async (
    invoiceId: string,
    payload: { amount: number; paymentMethod: string; referenceNumber: string; paymentDate: string; notes?: string }
  ) => {
    return await mutateAndRefresh(
      apiFetch(`/api/invoices/${invoiceId}/payments`, { method: 'POST', body: JSON.stringify(payload) }),
      'Payment Recorded',
      `$${payload.amount.toFixed(2)} applied to invoice (${payload.referenceNumber}).`
    );
  };

  const addFactoringSchedule = async (fct: Omit<FactoringSchedule, 'id'> & { invoiceIds?: string[] }) => {
    return await mutateAndRefresh(
      apiFetch('/api/factoring', { method: 'POST', body: JSON.stringify(fct) }),
      'Factoring Schedule Created',
      `Submitted to ${fct.factoringCompany}.`
    );
  };

  const updateFactoringStatus = async (id: string, status: FactoringSchedule['status']) => {
    return await mutateAndRefresh(
      apiFetch(`/api/factoring/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
      'Factoring Schedule Updated',
      status === 'FUNDED'
        ? 'Wire funding recorded and linked invoices marked PAID.'
        : `Schedule status updated to ${status}.`
    );
  };

  const addInsurancePolicy = async (pol: Omit<InsurancePolicy, 'id'>) => {
    return await mutateAndRefresh(
      apiFetch('/api/insurance', { method: 'POST', body: JSON.stringify(pol) }),
      'Policy Added',
      `${pol.title} saved.`
    );
  };

  const addRenewal = async (rnw: Omit<RenewalItem, 'id'>) => {
    return await mutateAndRefresh(
      apiFetch('/api/renewals', { method: 'POST', body: JSON.stringify(rnw) }),
      'Renewal Added',
      `${rnw.title} tracking started.`
    );
  };

  const updateRenewalStatus = async (id: string, status: RenewalItem['status']) => {
    return await mutateAndRefresh(
      apiFetch(`/api/renewals/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
      'Renewal Updated',
      `Status set to ${status}.`
    );
  };

  const addBroker = async (brk: Omit<BrokerCRMRecord, 'id'>) => {
    return await mutateAndRefresh(
      apiFetch('/api/brokers', { method: 'POST', body: JSON.stringify(brk) }),
      'Broker Added',
      `${brk.companyName} added to CRM.`
    );
  };

  const updateBroker = async (brk: BrokerCRMRecord) => {
    return await mutateAndRefresh(
      apiFetch(`/api/brokers/${brk.id}`, { method: 'PUT', body: JSON.stringify(brk) }),
      'Broker Updated',
      `${brk.companyName} terms saved.`
    );
  };

  const sendMessage = async (content: string, recipientId: string, loadId?: string) => {
    return await mutateAndRefresh(
      apiFetch('/api/messages', {
        method: 'POST',
        body: JSON.stringify({ content, recipientId, loadId }),
      }),
      'Message Sent',
      'Dispatch message recorded.'
    );
  };

  const connectQuickBooks = async () => {
    try {
      const res = await apiFetch<{ authUrl?: string }>('/api/quickbooks/connect', { method: 'POST' });
      if (res.authUrl) window.location.href = res.authUrl;
    } catch (err) {
      handleApiError(err, 'QuickBooks Online');
    }
  };

  const syncQuickBooksInvoices = async (): Promise<boolean> => {
    try {
      const res = await apiFetch<{ syncedCount?: number; message?: string }>('/api/quickbooks/sync-invoices', {
        method: 'POST',
      });
      await refreshWorkspace();
      showToast('SUCCESS', 'QuickBooks Invoices', res.message || `Synced ${res.syncedCount ?? 0} invoice(s).`);
      return true;
    } catch (err) {
      await refreshWorkspace();
      handleApiError(err, 'QuickBooks Invoice Sync');
      return false;
    }
  };

  const fetchGpsHistory = async (truckId: string): Promise<GPSHistoryPoint[]> => {
    try {
      const headers: Record<string, string> = {};
      if (activeCarrierId) headers['x-carrier-id'] = activeCarrierId;
      const res = await apiFetch<{ points?: GPSHistoryPoint[] }>(`/api/gps/history/${truckId}`, { headers });
      return res.points || [];
    } catch (err) {
      handleApiError(err, 'GPS History Lookup');
      return [];
    }
  };

  const calculateDirections = async (payload: {
    origin: any;
    destination: any;
    intermediates?: any[];
    avoidTolls?: boolean;
    avoidHighways?: boolean;
  }): Promise<DirectionsResult> => {
    return await apiFetch<DirectionsResult>('/api/maps/directions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  };

  const syncQuickBooksExpenses = async (): Promise<boolean> => {
    try {
      const res = await apiFetch<{ syncedCount?: number; message?: string }>('/api/quickbooks/sync-expenses', {
        method: 'POST',
      });
      await refreshWorkspace();
      showToast('SUCCESS', 'QuickBooks Expenses', res.message || `Synced ${res.syncedCount ?? 0} record(s).`);
      return true;
    } catch (err) {
      await refreshWorkspace();
      handleApiError(err, 'QuickBooks Expense Sync');
      return false;
    }
  };

  const currentDriver =
    authUser?.role === 'DRIVER'
      ? drivers.find((d) => d.email?.toLowerCase() === authUser.email.toLowerCase()) ?? null
      : (authUser?.email ? drivers.find((d) => d.email?.toLowerCase() === authUser.email.toLowerCase()) : undefined) ??
        drivers[0] ??
        null;

  return (
    <TruckingContext.Provider
      value={{
        role,
        setRole,
        cmsConfig,
        updateCMSConfig,
        resetAllData,
        isLoadingWorkspace,
        authUser,
        superAdminExists,
        adminBootstrapRequiresKey,
        adminEmailLocked,
        adminEmailHint,
        authModalOpen,
        setAuthModalOpen,
        authModalMode,
        setAuthModalMode,
        authLoginPortal,
        setAuthLoginPortal,
        authError,
        setAuthError,
        openAuthModal,
        pendingInviteToken,
        setPendingInviteToken,
        acceptInvitation,
        login,
        logout,
        changePassword,
        verifyEmail,
        resendVerification,
        bootstrapSuperAdmin,
        refreshWorkspace,
        isDark,
        toggleTheme,
        carriers,
        activeCarrierId,
        activeCarrier,
        switchCarrier,
        registerAccount,
        subscriptionPlans,
        updateSubscriptionPlan,
        createSubscriptionPlan,
        togglePlanActive,
        paymentTransactions,
        webhookLogs,
        carrierMembers,
        discountCodes,
        auditLogs,
        adminUsers,
        updateAdminUser,
        billingStatus,
        integrationsStatus,
        adminTotals,
        refreshAdminOverview,
        registrationModalOpen,
        setRegistrationModalOpen,
        preselectedPlanId,
        preselectedBillingCycle,
        openRegistrationWithPlan,
        startStripeCheckout,
        openStripePortal,
        cancelSubscription,
        reactivateSubscription,
        updateCarrierBranding,
        createCarrierAndInviteOwner,
        updateCarrierStatus,
        subscriptionModalOpen,
        setSubscriptionModalOpen,
        lockedFeatureTitle,
        triggerFeatureGate,
        showTruckIntro,
        setShowTruckIntro,
        drivers,
        currentDriver,
        setDutyStatus,
        updateDriver,
        addDriver,
        driverClocks,
        metrics,
        trucks,
        trailers,
        addTruck,
        updateTruck,
        deleteTruck,
        addTrailer,
        updateTrailer,
        deleteTrailer,
        loads,
        addLoad,
        updateLoad,
        updateLoadStatus,
        assignLoad,
        deleteLoad,
        hosLogs,
        certifyHOSLog,
        inspections,
        addInspection,
        resolveDefect,
        fuelRecords,
        addFuelRecord,
        deleteFuelRecord,
        expenses,
        addExpense,
        approveExpense,
        maintenanceOrders,
        addMaintenanceOrder,
        updateMaintenanceStatus,
        settlements,
        generateSettlement,
        updateSettlementStatus,
        documents,
        addDocument,
        deleteDocument,
        invoices,
        invoicePayments,
        addInvoice,
        updateInvoiceStatus,
        recordInvoicePayment,
        factoringSchedules,
        addFactoringSchedule,
        updateFactoringStatus,
        insurancePolicies,
        addInsurancePolicy,
        renewals,
        addRenewal,
        updateRenewalStatus,
        brokers,
        addBroker,
        updateBroker,
        perUnitProfitability,
        dispatcherCommissions,
        quickbooksLogs,
        connectQuickBooks,
        syncQuickBooksInvoices,
        syncQuickBooksExpenses,
        truckStops,
        weighStations,
        weatherAlerts,
        weatherStatusMessage,
        isTrackingGPS,
        gpsStatus,
        gpsError,
        gpsLastUpdated,
        gpsAccuracyMeters,
        selectedGpsTruckId,
        setSelectedGpsTruckId,
        liveCoordinates,
        startGPSTracking,
        stopGPSTracking,
        toggleGPSTracking,
        refreshFleetLocations,
        refreshLiveWeather,
        fetchGpsHistory,
        calculateDirections,
        messages,
        sendMessage,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </TruckingContext.Provider>
  );
};

export const useTrucking = (): TruckingContextType => {
  const ctx = useContext(TruckingContext);
  if (!ctx) throw new Error('useTrucking must be used within a TruckingProvider');
  return ctx;
};
