export type DutyStatus = 'OFF_DUTY' | 'SLEEPER_BERTH' | 'DRIVING' | 'ON_DUTY_NOT_DRIVING';

export type LoadStatus =
  | 'DRAFT'
  | 'AVAILABLE'
  | 'ASSIGNED'
  | 'DISPATCHED'
  | 'AT_PICKUP'
  | 'LOADED'
  | 'IN_TRANSIT'
  | 'AT_DELIVERY'
  | 'DELIVERED'
  | 'DOCS_PENDING'
  | 'COMPLETED'
  | 'CANCELLED';

export type EquipmentType =
  | 'BOX_TRUCK'
  | 'HOTSHOT'
  | '53_DRY_VAN'
  | '53_REEFER'
  | 'FLATBED'
  | 'STEP_DECK'
  | 'POWER_ONLY'
  | 'TANKER';

export type AuthRole = 'SUPER_ADMIN' | 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'STAFF';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: AuthRole;
  portalRole?: string;
  carrierId: string | null;
  emailVerified: boolean;
  isActive: boolean;
  createdAt: string;
  lastLogin?: string;
}

export interface DriverProfile {
  id: string;
  driverNumber?: string; // e.g. HP-DRV-0001
  carrierId?: string;
  name: string;
  email: string;
  phone: string;
  cdlNumber: string;
  cdlState: string;
  cdlClass: 'A' | 'B' | 'C' | 'NON_CDL';
  endorsements: string[];
  restrictions: string[];
  medCardExpiry: string;
  cdlExpiry: string;
  experienceYears: number;
  assignedTruckId?: string;
  currentDutyStatus: DutyStatus;
  statusSince: string;
  homeTerminal: string;
  preferredRegion: string;
  avatarUrl?: string;
  role: 'COMPANY_DRIVER' | 'OWNER_OPERATOR';
  emergencyContact: {
    name: string;
    relationship: string;
    phone: string;
  };
  payType: 'PER_MILE' | 'PERCENTAGE' | 'HOURLY';
  payRate: number;
}

export type GpsTrackingStatus =
  | 'OFFLINE'
  | 'REQUESTING'
  | 'ACTIVE'
  | 'POOR_SIGNAL'
  | 'STALE'
  | 'DENIED'
  | 'UNAVAILABLE'
  | 'TIMEOUT'
  | 'UNSUPPORTED';

export interface TruckLocation {
  lat: number;
  lng: number;
  city: string;
  state: string;
  speedMph: number;
  accuracyMeters?: number;
  heading?: number;
  lastUpdated: string;
}

export interface TruckAsset {
  id: string;
  carrierId?: string;
  unitNumber: string; // e.g. HP-TRK-0001
  vin: string;
  make: string;
  model: string;
  year: number;
  licensePlate: string;
  state: string;
  odometer: number;
  engineHours: number;
  status: 'ACTIVE' | 'MAINTENANCE_DUE' | 'OUT_OF_SERVICE' | 'IN_SHOP';
  equipmentType?: EquipmentType;
  boxLengthFeet?: number; // For Box Trucks: 12, 16, 20, 24, 26, or custom
  assignedDriverId?: string;
  lastInspectionDate: string;
  fuelType: 'DIESEL' | 'GASOLINE' | 'DEF';
  gpsConnected?: boolean;
  registrationExpiry?: string;
  insurancePolicyRef?: string;
  specs: {
    heightFeet: number;
    heightInches: number;
    widthInches: number;
    lengthFeet: number;
    grossWeightLbs: number;
    axles: number;
    hazmatCertified: boolean;
  };
  currentLocation: TruckLocation | null;
}

export interface TrailerAsset {
  id: string;
  carrierId?: string;
  unitNumber: string; // e.g. HP-TRL-0001
  type: EquipmentType;
  lengthFeet: number;
  boxLengthFeet?: number;
  make: string;
  year: number;
  licensePlate: string;
  state: string;
  status: 'EMPTY' | 'LOADED' | 'MAINTENANCE';
  assignedTruckId?: string;
  currentLocation: string;
}

export interface LoadStop {
  id: string;
  type: 'PICKUP' | 'DELIVERY' | 'WAYPOINT' | 'FUEL';
  facilityName: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  lat: number;
  lng: number;
  scheduledTime: string;
  actualArrival?: string;
  actualDeparture?: string;
  contactName?: string;
  contactPhone?: string;
  notes?: string;
}

export interface Load {
  id: string;
  carrierId?: string;
  loadNumber: string; // e.g. HP-LD-0001
  dispatchNumber?: string; // e.g. HP-DSP-0001
  brokerOrShipper: string;
  brokerPhone: string;
  rate: number;
  miles: number;
  commodity: string;
  weightLbs: number;
  equipmentType: EquipmentType;
  boxLengthFeet?: number;
  status: LoadStatus;
  assignedDriverId?: string;
  assignedTruckId?: string;
  assignedTrailerId?: string;
  stops: LoadStop[];
  referenceNumbers: {
    poNumber?: string;
    bolNumber?: string;
    pickupNumber?: string;
    sealNumber?: string;
  };
  specialInstructions?: string;
  documents: {
    rateConfirmationUrl?: string;
    bolUrl?: string;
    podUrl?: string;
  };
  settlementId?: string;
  routeDistanceMeters?: number;
  routeDurationSec?: number;
  routePolyline?: string;
  dispatcherId?: string;
  dispatcherName?: string;
  commissionRatePercent?: number;
  archived?: boolean;
  updatedDate?: string;
  createdDate: string;
}

export interface HOSLogEntry {
  id: string;
  carrierId?: string;
  driverId: string;
  status: DutyStatus;
  startTime: string;
  endTime?: string;
  locationCity: string;
  locationState: string;
  odometer: number;
  engineHours: number;
  notes?: string;
  isCertified: boolean;
}

export interface HOSClocks {
  drivingTimeRemainingSec: number;
  shiftTimeRemainingSec: number;
  cycleTimeRemainingSec: number;
  breakDueInSec: number;
}

export interface DVIRDefect {
  id: string;
  category: 'BRAKES' | 'TIRES' | 'LIGHTS' | 'STEERING' | 'AIR_SYSTEM' | 'COUPLING' | 'SUSPENSION' | 'OTHER';
  component: string;
  description: string;
  severity: 'SAFETY_HAZARD' | 'ATTENTION_REQUIRED' | 'MINOR';
  resolved: boolean;
  resolvedDate?: string;
  resolvedBy?: string;
}

export interface DVIRInspection {
  id: string;
  carrierId?: string;
  type: 'PRE_TRIP' | 'POST_TRIP';
  date: string;
  driverId: string;
  truckId: string;
  trailerId?: string;
  odometer: number;
  locationCity: string;
  locationState: string;
  defects: DVIRDefect[];
  conditionSatisfactory: boolean;
  driverSignature: string;
  mechanicSignature?: string;
}

export interface FuelRecord {
  id: string;
  carrierId?: string;
  driverId: string;
  truckId: string;
  date: string;
  stationName: string;
  city: string;
  state: string;
  gallons: number;
  pricePerGallon: number;
  totalCost: number;
  odometer: number;
  fuelType: 'DIESEL' | 'GASOLINE' | 'DEF';
  paymentMethod: string;
  receiptNumber: string;
}

export interface ExpenseRecord {
  id: string;
  expenseNumber?: string; // HP-EXP-0001
  carrierId?: string;
  driverId: string;
  truckId?: string;
  date: string;
  category: 'TOLL' | 'PARKING' | 'SCALE_CAT' | 'MAINTENANCE' | 'DEF' | 'LODGING' | 'MISC';
  description: string;
  amount: number;
  state: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REIMBURSED';
  receiptNote?: string;
  settlementId?: string;
}

export interface MaintenanceWorkOrder {
  id: string;
  workOrderNumber?: string; // HP-MNT-0001
  carrierId?: string;
  truckId: string;
  serviceType: 'PM_A' | 'PM_B' | 'PM_C' | 'TIRES' | 'BRAKES' | 'ANNUAL_DOT' | 'ENGINE' | 'HVAC';
  description: string;
  createdDate: string;
  scheduledDate: string;
  completedDate?: string;
  odometerAtService: number;
  vendorName: string;
  cost: number;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
  notes: string;
}

export interface SettlementStatement {
  id: string;
  carrierId?: string;
  statementNumber: string; // HP-PAY-0001
  driverId: string;
  weekEndingDate: string;
  totalMiles: number;
  grossPay: number;
  loadCount: number;
  deductions: {
    description: string;
    amount: number;
  }[];
  reimbursements: {
    description: string;
    amount: number;
  }[];
  netPay: number;
  status: 'DRAFT' | 'APPROVED' | 'PAID';
  paymentDate?: string;
}

export interface TruckDocument {
  id: string;
  carrierId?: string;
  title: string;
  category: 'CDL' | 'MEDICAL_CARD' | 'INSURANCE' | 'CAB_CARD' | 'IFTA_LICENSE' | 'ANNUAL_INSPECTION' | 'PERMIT' | 'BOL' | 'POD' | 'RATE_CONFIRMATION' | 'OTHER';
  issuedDate: string;
  expirationDate: string;
  entityId: string;
  entityType: 'DRIVER' | 'TRUCK' | 'COMPANY' | 'LOAD';
  documentNumber?: string;
  fileUrl?: string;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  verified: boolean;
}

export interface TruckStopPOI {
  id: string;
  name: string;
  brand: 'PILOT_FLYING_J' | 'LOVES' | 'TA_PETRO' | 'INDEPENDENT';
  address: string;
  city: string;
  state: string;
  interstate: string;
  exitNumber: string;
  lat: number;
  lng: number;
  dieselPrice?: number;
  parkingTotalSpots?: number;
  parkingAvailableEstimate?: number;
  hasDEF: boolean;
  hasShowers: boolean;
  hasCATScale: boolean;
  hasTireShop: boolean;
  hasRestaurant: boolean;
  phone: string;
}

export interface WeighStationPOI {
  id: string;
  name: string;
  state: string;
  highway: string;
  mileMarker: string;
  direction: 'EB' | 'WB' | 'NB' | 'SB' | 'BOTH';
  lat: number;
  lng: number;
  status: 'OPEN' | 'CLOSED' | 'REPORTED_OPEN' | 'UNKNOWN';
  bypassEligible: boolean;
  scaleType: 'STATIC_PLATFORM' | 'WIM_PREPASS';
}

export interface WeatherRoadAlert {
  id: string;
  type: 'HIGH_WIND' | 'SNOW_ICE' | 'FLOOD' | 'ROAD_CLOSURE' | 'CONSTRUCTION' | 'SEVERE_STORM';
  title: string;
  corridor: string;
  severity: 'CRITICAL' | 'WARNING' | 'ADVISORY';
  description: string;
  recommendedAction: string;
  lat: number;
  lng: number;
  source?: string;
}

export interface ChatMessage {
  id: string;
  carrierId?: string;
  senderId: string;
  senderName: string;
  senderRole: 'DRIVER' | 'DISPATCHER' | 'ADMIN' | 'OWNER';
  recipientId: string;
  content: string;
  timestamp: string;
  loadId?: string;
  read: boolean;
}

export type SubscriptionLifecycleStatus =
  | 'PENDING'
  | 'TRIALING'
  | 'TRIAL'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'GRACE_PERIOD'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'LOCKED'
  | 'SUSPENDED';

export interface CarrierAccount {
  id: string;
  activeTruckCount?: number;
  name: string;
  brandName: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  subdomain: string;
  customDomain: string;
  whiteLabelEnabled: boolean;
  brandingMode: 'SHARED' | 'WHITE_LABEL';
  dotNumber: string;
  mcNumber: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  email: string;
  fleetSize: string;
  businessType: 'FOR_HIRE_CARRIER' | 'OWNER_OPERATOR_FLEET' | 'PRIVATE_FLEET' | 'FREIGHT_BROKERAGE';
  planId: 'FREE_TRIAL' | 'STARTER' | 'PROFESSIONAL' | 'BUSINESS' | 'ENTERPRISE' | (string & {});
  subscriptionStatus: SubscriptionLifecycleStatus;
  billingCycle: 'MONTHLY' | 'ANNUAL';
  trialDaysRemaining: number;
  ownerName: string;
  createdAt: string;
  subscriptionId?: string;
  stripeCustomerId?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd?: boolean;
  equipmentTypes?: string[];
  boxLengthsFeet?: number[];
  truckingOperationType?: string;
  paymentMethod?: {
    brand: string;
    last4: string;
    expMonth: number;
    expYear: number;
  } | null;
}

export interface SubscriptionPlan {
  id: 'FREE_TRIAL' | 'STARTER' | 'PROFESSIONAL' | 'BUSINESS' | 'ENTERPRISE' | (string & {});
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  maxDrivers: number;
  maxTrucks: number;
  trailerLimit?: number;
  employeeLimit?: number;
  storageLimitGb?: number;
  gpsAccess?: boolean;
  trialPeriodDays?: number;
  customPricing?: boolean;
  stripeMonthlyPriceId?: string;
  stripeAnnualPriceId?: string;
  includedFeatures: string[];
  description: string;
  isPopular?: boolean;
  isActive?: boolean;
}

export interface DiscountCode {
  id: string;
  code: string;
  percentOff: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
  expiresAt?: string;
  createdAt: string;
}

export interface PaymentTransaction {
  id: string;
  carrierId: string;
  transactionId: string; // HP-PAY-0001
  stripeSessionId?: string;
  amount: number;
  currency: string;
  billingCycle: 'MONTHLY' | 'ANNUAL';
  planId: CarrierAccount['planId'];
  status: 'SUCCEEDED' | 'PENDING' | 'FAILED' | 'REFUNDED';
  paymentMethod: string;
  description: string;
  invoicePdfUrl?: string;
  createdAt: string;
}

export interface WebhookEventRecord {
  id: string;
  eventId: string;
  eventType: string;
  provider: 'STRIPE';
  signatureVerified: boolean;
  hmacSignature: string;
  status: 'PROCESSED' | 'IDEMPOTENT_IGNORED' | 'FAILED';
  carrierId: string;
  payload: Record<string, any>;
  receivedAt: string;
}

export interface CarrierMember {
  id: string;
  carrierId: string;
  name: string;
  email: string;
  role: AuthRole;
  portalRole?: string;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
  emailVerified?: boolean;
  lastLogin?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string; // HP-INV-0001
  carrierId: string;
  loadId: string;
  loadNumber: string;
  brokerId: string;
  brokerName: string;
  issueDate: string;
  dueDate: string;
  amount: number;
  linehaulAmount: number;
  fuelSurcharge: number;
  detentionAmount: number;
  lumperAmount: number;
  status: 'DRAFT' | 'SUBMITTED' | 'FACTORING_PENDING' | 'FACTORED' | 'PARTIAL' | 'PAID' | 'DISPUTED' | 'OVERDUE';
  paidAmount?: number;
  paymentDate?: string;
  agingDays: number;
  factoringScheduleId?: string;
  notes?: string;
}

export interface FactoringSchedule {
  id: string;
  carrierId: string;
  scheduleNumber: string;
  factoringCompany: string;
  submissionDate: string;
  fundedDate?: string;
  invoiceCount: number;
  totalInvoiced: number;
  advanceRatePercent: number;
  advanceAmount: number;
  reserveEscrow: number;
  factoringFeePercent: number;
  factoringFeeAmount: number;
  netFundedAmount: number;
  status: 'SUBMITTED' | 'FUNDED' | 'RECONCILED';
}

export interface InsurancePolicy {
  id: string;
  carrierId: string;
  policyType: 'PHYSICAL_DAMAGE' | 'MOTOR_CARGO' | 'AUTO_LIABILITY' | 'GENERAL_LIABILITY' | 'OCC_ACC';
  title: string;
  providerName: string;
  policyNumber: string;
  coverageLimit: number;
  annualPremium: number;
  monthlyPayment: number;
  effectiveDate: string;
  expirationDate: string;
  daysRemaining: number;
  status: 'ACTIVE' | 'RENEWAL_DUE' | 'EXPIRED';
  contactPhone: string;
}

export interface BrokerCRMRecord {
  id: string;
  brokerNumber?: string; // HP-BRK-0001
  carrierId: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  mcNumber: string;
  creditRating: 'A' | 'B' | 'C' | 'D';
  daysToPay: number;
  creditLimit: number;
  totalLoadsHauled: number;
  totalRevenue: number;
  internalNotes: string;
  isQuickPayAvailable: boolean;
  status: 'APPROVED' | 'PREFERRED' | 'CREDIT_HOLD' | 'PROBATION';
}

export interface PerUnitProfitability {
  truckId: string;
  unitNumber: string;
  makeModel: string;
  assignedDriver: string;
  grossRevenue: number;
  loadedMiles: number;
  emptyMiles: number;
  totalMiles: number;
  rpm: number;
  fuelCost: number;
  maintenanceCost: number;
  driverPay: number;
  insuranceAllocation: number;
  factoringFee: number;
  netProfit: number;
  profitMarginPercent: number;
}

export interface RenewalItem {
  id: string;
  carrierId?: string;
  category: 'INSURANCE' | 'CDL' | 'MEDICAL' | 'REGISTRATION' | 'DOT_INSPECTION' | 'IFTA_DECAL' | 'PERMIT';
  title: string;
  entityName: string;
  entityType: 'TRUCK' | 'TRAILER' | 'DRIVER' | 'COMPANY';
  expirationDate: string;
  daysRemaining: number;
  status: 'CURRENT' | 'WARNING_30' | 'OVERDUE';
  responsiblePerson: string;
  documentRef?: string;
}

export interface DispatcherCommission {
  id: string;
  dispatcherId: string;
  dispatcherName: string;
  periodEnding: string;
  loadCount: number;
  grossRevenue: number;
  commissionRatePercent: number;
  totalCommission: number;
  status: 'PENDING' | 'APPROVED' | 'PAID';
}

export interface QuickBooksSyncLog {
  id: string;
  syncDate: string;
  category: 'REVENUE' | 'EXPENSES' | 'PAYROLL' | 'FACTORING';
  recordCount: number;
  status: 'SUCCESS' | 'SYNCING' | 'ERROR';
  details: string;
}

export interface AuditLogEntry {
  id: string;
  carrierId: string | null;
  userId: string | null;
  userEmail: string | null;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: string;
  createdAt: string;
}

export interface BillingConfigStatus {
  stripeConfigured: boolean;
  webhookSecretConfigured: boolean;
  publishableKeyConfigured: boolean;
  stripeMode?: 'live' | 'test' | 'unconfigured';
  missingKeys: string[];
}

export interface IntegrationStatusMap {
  sqliteDatabase: boolean;
  stripeBilling: boolean;
  stripeWebhooks: boolean;
  smtpEmail: boolean;
  googleMaps: boolean;
  quickBooks: boolean;
}

export interface PlatformCMSConfig {
  brandName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  contactEmail: string;
  contactPhone: string;
  heroHeadline: string;
  heroSubheadline: string;
  navigationBannerText: string;
  emergencyHotline: string;
  googleMapsApiKey: string;
  useLiveMaps: boolean;
  currencySymbol: string;
  distanceUnit: 'MILES' | 'KILOMETERS';
  fuelUnit: 'GALLONS' | 'LITERS';
  truckOpeningVideoUrl: string;
  enableTruckOpeningAnimation: boolean;
  subscriptionGateEnabled: boolean;
}

export interface GPSHistoryPoint {
  id: string;
  truckId: string;
  lat: number;
  lng: number;
  speedMph: number;
  accuracyMeters?: number;
  city: string;
  state: string;
  recordedAt: string;
}

export interface InvoicePaymentRecord {
  id: string;
  carrierId: string;
  invoiceId: string;
  amount: number;
  paymentMethod: string;
  referenceNumber: string;
  paymentDate: string;
  notes?: string;
  recordedBy?: string;
  createdAt: string;
}

export interface AdminUserSummary {
  id: string;
  carrierId: string | null;
  carrierName: string;
  name: string;
  email: string;
  role: AuthRole;
  portalRole?: string;
  emailVerified: boolean;
  isActive: boolean;
  createdAt: string;
  lastLogin?: string;
}

export interface DirectionsResult {
  available: boolean;
  distanceMeters: number;
  distanceMiles: number;
  durationSeconds: number;
  durationText: string;
  encodedPolyline: string;
  path: Array<{ lat: number; lng: number }>;
  legs: Array<{
    legIndex: number;
    distanceMeters: number;
    distanceMiles: number;
    durationSeconds: number;
    durationText: string;
  }>;
  commercialTruckNotice: string;
}
