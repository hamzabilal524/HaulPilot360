import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync, backup } from "node:sqlite";
import {
  INITIAL_CMS_CONFIG,
  SUBSCRIPTION_PLANS,
} from "../src/data/platformDefaults.ts";

const DATA_DIR =
  process.env.NODE_ENV === "test" && process.env.HAULPILOT_TEST_DATA_DIR?.trim()
    ? path.resolve(process.env.HAULPILOT_TEST_DATA_DIR)
    : process.env.VERCEL
      ? path.join("/tmp", "haulpilot-data")
      : path.resolve("data");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
export const BACKUPS_DIR = path.join(DATA_DIR, "backups");
const DB_PATH = path.join(DATA_DIR, "haulpilot.db");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(BACKUPS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH, {
  timeout: 5000,
  enableForeignKeyConstraints: true,
});

db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS carriers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      dot_number TEXT NOT NULL DEFAULT '',
      mc_number TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      zip TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL,
      fleet_size TEXT NOT NULL DEFAULT '1 Power Unit',
      business_type TEXT NOT NULL DEFAULT 'OWNER_OPERATOR_FLEET',
      plan_id TEXT NOT NULL DEFAULT 'PER_TRUCK',
subscription_status TEXT NOT NULL DEFAULT 'PENDING',
billing_cycle TEXT NOT NULL DEFAULT 'MONTHLY',
trial_days_remaining INTEGER NOT NULL DEFAULT 0,
      owner_name TEXT NOT NULL,
      subscription_id TEXT,
      stripe_customer_id TEXT,
      current_period_start TEXT,
      current_period_end TEXT,
      cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
      equipment_types_json TEXT NOT NULL DEFAULT '[]',
      box_lengths_json TEXT NOT NULL DEFAULT '[]',
      trucking_operation_type TEXT NOT NULL DEFAULT '',
      payment_method_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      carrier_id TEXT REFERENCES carriers(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      portal_role TEXT NOT NULL DEFAULT 'OWNER_DASHBOARD',
      email_verified INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      last_login TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_users_carrier ON users(carrier_id);

    CREATE TABLE IF NOT EXISTS email_tokens (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT
    );

    CREATE TABLE IF NOT EXISTS invitations (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      portal_role TEXT NOT NULL DEFAULT 'DRIVER',
      token TEXT NOT NULL UNIQUE,
      invited_by_user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_invitations_carrier ON invitations(carrier_id);

    CREATE TABLE IF NOT EXISTS carrier_sequences (
      carrier_id TEXT NOT NULL,
      seq_key TEXT NOT NULL,
      last_value INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (carrier_id, seq_key)
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      driver_number TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      cdl_number TEXT NOT NULL DEFAULT '',
      cdl_state TEXT NOT NULL DEFAULT '',
      cdl_class TEXT NOT NULL DEFAULT 'A',
      endorsements_json TEXT NOT NULL DEFAULT '[]',
      restrictions_json TEXT NOT NULL DEFAULT '[]',
      med_card_expiry TEXT NOT NULL DEFAULT '',
      cdl_expiry TEXT NOT NULL DEFAULT '',
      experience_years INTEGER NOT NULL DEFAULT 0,
      assigned_truck_id TEXT,
      current_duty_status TEXT NOT NULL DEFAULT 'OFF_DUTY',
      status_since TEXT NOT NULL,
      home_terminal TEXT NOT NULL DEFAULT '',
      preferred_region TEXT NOT NULL DEFAULT '',
      avatar_url TEXT,
      role TEXT NOT NULL DEFAULT 'COMPANY_DRIVER',
      emergency_contact_json TEXT NOT NULL DEFAULT '{}',
      pay_type TEXT NOT NULL DEFAULT 'PER_MILE',
      pay_rate REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_drivers_carrier ON drivers(carrier_id);

    CREATE TABLE IF NOT EXISTS trucks (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      unit_number TEXT NOT NULL,
      vin TEXT NOT NULL DEFAULT '',
      make TEXT NOT NULL,
      model TEXT NOT NULL,
      year INTEGER NOT NULL,
      license_plate TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      odometer REAL NOT NULL DEFAULT 0,
      engine_hours REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      equipment_type TEXT NOT NULL DEFAULT '53_DRY_VAN',
      box_length_feet INTEGER,
      assigned_driver_id TEXT,
      last_inspection_date TEXT NOT NULL DEFAULT '',
      fuel_type TEXT NOT NULL DEFAULT 'DIESEL',
      gps_connected INTEGER NOT NULL DEFAULT 0,
      specs_json TEXT NOT NULL DEFAULT '{}',
      current_location_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_trucks_carrier ON trucks(carrier_id);

    CREATE TABLE IF NOT EXISTS trailers (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      unit_number TEXT NOT NULL,
      type TEXT NOT NULL,
      length_feet INTEGER NOT NULL DEFAULT 53,
      box_length_feet INTEGER,
      make TEXT NOT NULL DEFAULT '',
      year INTEGER NOT NULL DEFAULT 2024,
      license_plate TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'EMPTY',
      assigned_truck_id TEXT,
      current_location TEXT NOT NULL DEFAULT 'Home Yard',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_trailers_carrier ON trailers(carrier_id);

    CREATE TABLE IF NOT EXISTS loads (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      load_number TEXT NOT NULL,
      dispatch_number TEXT,
      broker_or_shipper TEXT NOT NULL,
      broker_phone TEXT NOT NULL DEFAULT '',
      rate REAL NOT NULL DEFAULT 0,
      miles REAL NOT NULL DEFAULT 0,
      commodity TEXT NOT NULL DEFAULT '',
      weight_lbs REAL NOT NULL DEFAULT 0,
      equipment_type TEXT NOT NULL DEFAULT '53_DRY_VAN',
      box_length_feet INTEGER,
      status TEXT NOT NULL DEFAULT 'AVAILABLE',
      assigned_driver_id TEXT,
      assigned_truck_id TEXT,
      assigned_trailer_id TEXT,
      stops_json TEXT NOT NULL DEFAULT '[]',
      reference_numbers_json TEXT NOT NULL DEFAULT '{}',
      special_instructions TEXT NOT NULL DEFAULT '',
      documents_json TEXT NOT NULL DEFAULT '{}',
      settlement_id TEXT,
      created_date TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_loads_carrier ON loads(carrier_id);

    CREATE TABLE IF NOT EXISTS hos_logs (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      driver_id TEXT NOT NULL,
      status TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT,
      location_city TEXT NOT NULL DEFAULT '',
      location_state TEXT NOT NULL DEFAULT '',
      odometer REAL NOT NULL DEFAULT 0,
      engine_hours REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      is_certified INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_hos_carrier ON hos_logs(carrier_id);

    CREATE TABLE IF NOT EXISTS dvir_inspections (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      date TEXT NOT NULL,
      driver_id TEXT NOT NULL,
      truck_id TEXT NOT NULL,
      trailer_id TEXT,
      odometer REAL NOT NULL DEFAULT 0,
      location_city TEXT NOT NULL DEFAULT '',
      location_state TEXT NOT NULL DEFAULT '',
      defects_json TEXT NOT NULL DEFAULT '[]',
      condition_satisfactory INTEGER NOT NULL DEFAULT 1,
      driver_signature TEXT NOT NULL DEFAULT '',
      mechanic_signature TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_dvir_carrier ON dvir_inspections(carrier_id);

    CREATE TABLE IF NOT EXISTS fuel_records (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      driver_id TEXT NOT NULL,
      truck_id TEXT NOT NULL,
      date TEXT NOT NULL,
      station_name TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL,
      gallons REAL NOT NULL DEFAULT 0,
      price_per_gallon REAL NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL DEFAULT 0,
      odometer REAL NOT NULL DEFAULT 0,
      fuel_type TEXT NOT NULL DEFAULT 'DIESEL',
      payment_method TEXT NOT NULL DEFAULT 'Fleet Card',
      receipt_number TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_fuel_carrier ON fuel_records(carrier_id);

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      expense_number TEXT NOT NULL,
      driver_id TEXT NOT NULL,
      truck_id TEXT,
      date TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      state TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
      receipt_note TEXT,
      settlement_id TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_expenses_carrier ON expenses(carrier_id);

    CREATE TABLE IF NOT EXISTS maintenance_orders (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      work_order_number TEXT NOT NULL,
      truck_id TEXT NOT NULL,
      service_type TEXT NOT NULL,
      description TEXT NOT NULL,
      created_date TEXT NOT NULL,
      scheduled_date TEXT NOT NULL,
      completed_date TEXT,
      odometer_at_service REAL NOT NULL DEFAULT 0,
      vendor_name TEXT NOT NULL,
      cost REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      notes TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_maintenance_carrier ON maintenance_orders(carrier_id);

    CREATE TABLE IF NOT EXISTS settlements (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      statement_number TEXT NOT NULL,
      driver_id TEXT NOT NULL,
      week_ending_date TEXT NOT NULL,
      total_miles REAL NOT NULL DEFAULT 0,
      gross_pay REAL NOT NULL DEFAULT 0,
      load_count INTEGER NOT NULL DEFAULT 0,
      deductions_json TEXT NOT NULL DEFAULT '[]',
      reimbursements_json TEXT NOT NULL DEFAULT '[]',
      net_pay REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'DRAFT',
      payment_date TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_settlements_carrier ON settlements(carrier_id);

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      issued_date TEXT NOT NULL,
      expiration_date TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      document_number TEXT,
      file_name TEXT,
      mime_type TEXT,
      file_size_bytes INTEGER,
      storage_path TEXT,
      verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_documents_carrier ON documents(carrier_id);


    CREATE TABLE IF NOT EXISTS document_storage_cleanup (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL,
      storage_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PROCESSING','FAILED')),
      attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt_at TEXT NOT NULL,
      lease_until TEXT,
      last_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_document_cleanup_due ON document_storage_cleanup(status, next_attempt_at);
    CREATE INDEX IF NOT EXISTS idx_document_cleanup_carrier ON document_storage_cleanup(carrier_id);

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      invoice_number TEXT NOT NULL,
      load_id TEXT NOT NULL,
      load_number TEXT NOT NULL,
      broker_id TEXT NOT NULL DEFAULT '',
      broker_name TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      linehaul_amount REAL NOT NULL DEFAULT 0,
      fuel_surcharge REAL NOT NULL DEFAULT 0,
      detention_amount REAL NOT NULL DEFAULT 0,
      lumper_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'SUBMITTED',
      payment_date TEXT,
      aging_days INTEGER NOT NULL DEFAULT 0,
      factoring_schedule_id TEXT,
      notes TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_invoices_carrier ON invoices(carrier_id);

    CREATE TABLE IF NOT EXISTS factoring_schedules (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      schedule_number TEXT NOT NULL,
      factoring_company TEXT NOT NULL,
      submission_date TEXT NOT NULL,
      funded_date TEXT,
      invoice_count INTEGER NOT NULL DEFAULT 0,
      total_invoiced REAL NOT NULL DEFAULT 0,
      advance_rate_percent REAL NOT NULL DEFAULT 95,
      advance_amount REAL NOT NULL DEFAULT 0,
      reserve_escrow REAL NOT NULL DEFAULT 0,
      factoring_fee_percent REAL NOT NULL DEFAULT 2.25,
      factoring_fee_amount REAL NOT NULL DEFAULT 0,
      net_funded_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'SUBMITTED'
    );
    CREATE INDEX IF NOT EXISTS idx_factoring_carrier ON factoring_schedules(carrier_id);

    CREATE TABLE IF NOT EXISTS insurance_policies (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      policy_type TEXT NOT NULL,
      title TEXT NOT NULL,
      provider_name TEXT NOT NULL,
      policy_number TEXT NOT NULL,
      coverage_limit REAL NOT NULL DEFAULT 0,
      annual_premium REAL NOT NULL DEFAULT 0,
      monthly_payment REAL NOT NULL DEFAULT 0,
      effective_date TEXT NOT NULL,
      expiration_date TEXT NOT NULL,
      days_remaining INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      contact_phone TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_insurance_carrier ON insurance_policies(carrier_id);

    CREATE TABLE IF NOT EXISTS renewals (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      entity_name TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      expiration_date TEXT NOT NULL,
      days_remaining INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'CURRENT',
      responsible_person TEXT NOT NULL,
      document_ref TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_renewals_carrier ON renewals(carrier_id);

    CREATE TABLE IF NOT EXISTS brokers (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      broker_number TEXT NOT NULL,
      company_name TEXT NOT NULL,
      contact_person TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      mc_number TEXT NOT NULL DEFAULT '',
      credit_rating TEXT NOT NULL DEFAULT 'A',
      days_to_pay INTEGER NOT NULL DEFAULT 30,
      credit_limit REAL NOT NULL DEFAULT 50000,
      total_loads_hauled INTEGER NOT NULL DEFAULT 0,
      total_revenue REAL NOT NULL DEFAULT 0,
      internal_notes TEXT NOT NULL DEFAULT '',
      is_quick_pay_available INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'APPROVED'
    );
    CREATE INDEX IF NOT EXISTS idx_brokers_carrier ON brokers(carrier_id);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      content TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      load_id TEXT,
      read INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_messages_carrier ON messages(carrier_id);

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      monthly_price REAL NOT NULL,
      annual_price REAL NOT NULL,
      max_drivers INTEGER NOT NULL,
      max_trucks INTEGER NOT NULL,
      trailer_limit INTEGER NOT NULL DEFAULT 10,
      employee_limit INTEGER NOT NULL DEFAULT 10,
      storage_limit_gb INTEGER NOT NULL DEFAULT 25,
      gps_access INTEGER NOT NULL DEFAULT 1,
      trial_period_days INTEGER NOT NULL DEFAULT 0,
      custom_pricing INTEGER NOT NULL DEFAULT 0,
      stripe_monthly_price_id TEXT,
      stripe_annual_price_id TEXT,
      included_features_json TEXT NOT NULL DEFAULT '[]',
      description TEXT NOT NULL DEFAULT '',
      is_popular INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS discount_codes (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      percent_off REAL NOT NULL,
      max_uses INTEGER NOT NULL DEFAULT 100,
      used_count INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      transaction_id TEXT NOT NULL,
      stripe_session_id TEXT,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      billing_cycle TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      status TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      description TEXT NOT NULL,
      invoice_pdf_url TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_transactions_carrier ON payment_transactions(carrier_id);

    CREATE TABLE IF NOT EXISTS webhook_events (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'STRIPE',
      signature_verified INTEGER NOT NULL DEFAULT 0,
      hmac_signature TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      carrier_id TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL,
      received_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      carrier_id TEXT,
      user_id TEXT,
      user_email TEXT,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      details TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_carrier ON audit_logs(carrier_id);

    CREATE TABLE IF NOT EXISTS cms_config (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      hits INTEGER NOT NULL DEFAULT 0,
      reset_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quickbooks_sync_logs (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      sync_date TEXT NOT NULL,
      category TEXT NOT NULL,
      record_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      synced_ids_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE INDEX IF NOT EXISTS idx_qb_logs_carrier ON quickbooks_sync_logs(carrier_id);

    CREATE TABLE IF NOT EXISTS gps_history (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      truck_id TEXT NOT NULL REFERENCES trucks(id) ON DELETE CASCADE,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      speed_mph REAL NOT NULL DEFAULT 0,
      accuracy_meters REAL,
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      recorded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gps_history_truck ON gps_history(carrier_id, truck_id, recorded_at);

    CREATE TABLE IF NOT EXISTS invoice_payments (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      reference_number TEXT NOT NULL,
      payment_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(carrier_id, reference_number)
    );
    CREATE INDEX IF NOT EXISTS idx_invoice_payments_inv ON invoice_payments(carrier_id, invoice_id);
    CREATE TABLE IF NOT EXISTS system_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  ensureColumnExists("users", "token_version", "INTEGER NOT NULL DEFAULT 1");
  ensureColumnExists("email_tokens", "attempts", "INTEGER NOT NULL DEFAULT 0");
  ensureColumnExists("carriers", "brand_name", "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists("carriers", "logo_url", "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(
    "carriers",
    "primary_color",
    "TEXT NOT NULL DEFAULT '#101C2C'",
  );
  ensureColumnExists(
    "carriers",
    "accent_color",
    "TEXT NOT NULL DEFAULT '#2563EB'",
  );
  ensureColumnExists("carriers", "subdomain", "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists("carriers", "custom_domain", "TEXT NOT NULL DEFAULT ''");
  ensureColumnExists(
    "carriers",
    "white_label_enabled",
    "INTEGER NOT NULL DEFAULT 0",
  );
  ensureColumnExists(
    "carriers",
    "branding_mode",
    "TEXT NOT NULL DEFAULT 'SHARED'",
  );
  ensureColumnExists("loads", "settlement_id", "TEXT");
  ensureColumnExists("loads", "route_distance_meters", "INTEGER");
  ensureColumnExists("loads", "route_duration_sec", "INTEGER");
  ensureColumnExists("loads", "route_polyline", "TEXT");
  ensureColumnExists("loads", "dispatcher_id", "TEXT");
  ensureColumnExists("loads", "dispatcher_name", "TEXT");
  ensureColumnExists(
    "loads",
    "commission_rate_percent",
    "REAL NOT NULL DEFAULT 8",
  );
  ensureColumnExists("loads", "archived", "INTEGER NOT NULL DEFAULT 0");
  ensureColumnExists("loads", "updated_at", "TEXT");
  ensureColumnExists("expenses", "settlement_id", "TEXT");
  ensureColumnExists(
    "subscription_plans",
    "is_active",
    "INTEGER NOT NULL DEFAULT 1",
  );
  ensureColumnExists(
    "trucks",
    "registration_expiry",
    "TEXT NOT NULL DEFAULT ''",
  );
  ensureColumnExists(
    "trucks",
    "insurance_policy_ref",
    "TEXT NOT NULL DEFAULT ''",
  );
  ensureColumnExists("invoices", "paid_amount", "REAL NOT NULL DEFAULT 0");

  seedPlatformDefaults();
}

function ensureColumnExists(
  tableName: string,
  columnName: string,
  columnDef: string,
): void {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{
    name: string;
  }>;
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef}`);
  }
}

function seedPlatformDefaults(): void {
  const existingPlans = db
    .prepare("SELECT COUNT(*) AS count FROM subscription_plans")
    .get() as { count: number };
  if (existingPlans.count === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO subscription_plans (
        id, name, monthly_price, annual_price, max_drivers, max_trucks,
        trailer_limit, employee_limit, storage_limit_gb, gps_access,
        trial_period_days, custom_pricing, included_features_json, description, is_popular
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const plan of SUBSCRIPTION_PLANS) {
      insertPlan.run(
        plan.id,
        plan.name,
        plan.monthlyPrice,
        plan.annualPrice,
        plan.maxDrivers,
        plan.maxTrucks,
        plan.trailerLimit ?? 10,
        plan.employeeLimit ?? 10,
        plan.storageLimitGb ?? 25,
        plan.gpsAccess === false ? 0 : 1,
        plan.trialPeriodDays ?? 0,
        plan.customPricing ? 1 : 0,
        JSON.stringify(plan.includedFeatures),
        plan.description,
        plan.isPopular ? 1 : 0,
      );
    }
  }

  db.prepare("UPDATE subscription_plans SET is_active = 0 WHERE id <> ?").run(
    "PER_TRUCK",
  );
  db.prepare('UPDATE subscription_plans SET trial_period_days = 0').run();

  db.prepare(
    `
    INSERT INTO subscription_plans (
      id, name, monthly_price, annual_price, max_drivers, max_trucks,
      trailer_limit, employee_limit, storage_limit_gb, gps_access,
      trial_period_days, custom_pricing, included_features_json, description, is_popular, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name, monthly_price = excluded.monthly_price, annual_price = excluded.annual_price,
      max_drivers = excluded.max_drivers, max_trucks = excluded.max_trucks,
      trailer_limit = excluded.trailer_limit, employee_limit = excluded.employee_limit,
      storage_limit_gb = excluded.storage_limit_gb, gps_access = excluded.gps_access,
      trial_period_days = excluded.trial_period_days, custom_pricing = excluded.custom_pricing,
      included_features_json = excluded.included_features_json, description = excluded.description,
      is_popular = excluded.is_popular, is_active = 1
  `,
  ).run(
    "PER_TRUCK",
    "Per Truck",
    10,
    0,
    999999,
    999999,
    999999,
    999999,
    1000,
    1,
    0,
    0,
    JSON.stringify([
      "Unlimited Drivers",
      "Unlimited Truck Registration",
      "Dispatch, Loads & Driver Mobile App",
      "Fleet GPS, HOS, DVIR & Compliance Tools",
      "IFTA, Maintenance, Invoicing & Settlements",
      "One monthly charge per active truck",
    ]),
    "$10 per active truck per month. Drivers are included at no additional charge.",
    1,
  );
  const existingCms = db
    .prepare("SELECT value_json FROM cms_config WHERE key = ?")
    .get("platform") as { value_json: string } | undefined;
  if (!existingCms) {
    db.prepare("INSERT INTO cms_config (key, value_json) VALUES (?, ?)").run(
      "platform",
      JSON.stringify(INITIAL_CMS_CONFIG),
    );
  }

  const adminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase() || "";
  const adminPassword = process.env.SUPER_ADMIN_PASSWORD?.trim() || "";
  const isValidAdminEmail =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail) &&
    !/^MY_[A-Z0-9_]+$/i.test(adminEmail);
  const isValidAdminPass =
    adminPassword.length >= 8 && !/^MY_[A-Z0-9_]+$/i.test(adminPassword);
  if (isValidAdminEmail && isValidAdminPass) {
    const existingAdmin = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(adminEmail);
    if (!existingAdmin) {
      const salt = crypto.randomBytes(16).toString("hex");
      const hash = crypto.scryptSync(adminPassword, salt, 64).toString("hex");
      db.prepare(
        `
        INSERT INTO users (id, carrier_id, name, email, password_hash, role, portal_role, email_verified, is_active, created_at)
        VALUES (?, NULL, ?, ?, ?, 'SUPER_ADMIN', 'SUPER_ADMIN', 1, 1, ?)
      `,
      ).run(
        "usr-" + crypto.randomUUID(),
        "Platform Super Admin",
        adminEmail,
        `scrypt$${salt}$${hash}`,
        new Date().toISOString(),
      );
    }
  }
}

// Atomic transaction-locked per-carrier sequential numbering starting at 0001
export function nextSequenceId(
  carrierId: string,
  prefix:
    | "HP-DRV"
    | "HP-TRK"
    | "HP-TRL"
    | "HP-LD"
    | "HP-DSP"
    | "HP-INV"
    | "HP-PAY"
    | "HP-EXP"
    | "HP-MNT"
    | "HP-BRK",
): string {
  let nextVal = 1;
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db
      .prepare(
        "SELECT last_value FROM carrier_sequences WHERE carrier_id = ? AND seq_key = ?",
      )
      .get(carrierId, prefix) as { last_value: number } | undefined;

    if (row) {
      nextVal = row.last_value + 1;
      db.prepare(
        "UPDATE carrier_sequences SET last_value = ? WHERE carrier_id = ? AND seq_key = ?",
      ).run(nextVal, carrierId, prefix);
    } else {
      nextVal = 1;
      db.prepare(
        "INSERT INTO carrier_sequences (carrier_id, seq_key, last_value) VALUES (?, ?, ?)",
      ).run(carrierId, prefix, nextVal);
    }
    db.exec("COMMIT");
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback error
    }
    throw err;
  }

  return `${prefix}-${String(nextVal).padStart(4, "0")}`;
}

export async function createDatabaseBackup(): Promise<{
  fileName: string;
  filePath: string;
  sizeBytes: number;
}> {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `haulpilot-backup-${stamp}.db`;
  const filePath = path.join(BACKUPS_DIR, fileName);
  await backup(db, filePath);
  const stat = fs.statSync(filePath);
  return { fileName, filePath, sizeBytes: stat.size };
}

export function resetOperationalDataClean(): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    const tablesToClear = [
      "quickbooks_sync_logs",
      "messages",
      "brokers",
      "renewals",
      "insurance_policies",
      "factoring_schedules",
      "invoice_payments",
      "invoices",
      "documents",
      "settlements",
      "maintenance_orders",
      "expenses",
      "fuel_records",
      "dvir_inspections",
      "hos_logs",
      "loads",
      "trailers",
      "gps_history",
      "trucks",
      "drivers",
      "carrier_sequences",
      "payment_transactions",
      "webhook_events",
      "invitations",
      "email_tokens",
      "audit_logs",
    ];
    for (const table of tablesToClear) {
      db.exec(`DELETE FROM ${table}`);
    }
    db.exec("DELETE FROM users WHERE role != 'SUPER_ADMIN'");
    db.exec("DELETE FROM carriers");
    db.exec("COMMIT");
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore
    }
    throw err;
  }
}
