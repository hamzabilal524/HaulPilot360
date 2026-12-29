-- REVIEW ONLY: DO NOT EXECUTE AGAINST NEON.
-- Transaction-wrapped review copy; original draft remains unchanged.
BEGIN;

-- REVIEW ONLY: Do not execute against Neon yet.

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
      used_at TEXT,
      attempts INTEGER NOT NULL DEFAULT 0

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
      pay_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      odometer DOUBLE PRECISION NOT NULL DEFAULT 0,
      engine_hours DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      rate DOUBLE PRECISION NOT NULL DEFAULT 0,
      miles DOUBLE PRECISION NOT NULL DEFAULT 0,
      commodity TEXT NOT NULL DEFAULT '',
      weight_lbs DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      odometer DOUBLE PRECISION NOT NULL DEFAULT 0,
      engine_hours DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      odometer DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      gallons DOUBLE PRECISION NOT NULL DEFAULT 0,
      price_per_gallon DOUBLE PRECISION NOT NULL DEFAULT 0,
      total_cost DOUBLE PRECISION NOT NULL DEFAULT 0,
      odometer DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      amount DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      odometer_at_service DOUBLE PRECISION NOT NULL DEFAULT 0,
      vendor_name TEXT NOT NULL,
      cost DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      total_miles DOUBLE PRECISION NOT NULL DEFAULT 0,
      gross_pay DOUBLE PRECISION NOT NULL DEFAULT 0,
      load_count INTEGER NOT NULL DEFAULT 0,
      deductions_json TEXT NOT NULL DEFAULT '[]',
      reimbursements_json TEXT NOT NULL DEFAULT '[]',
      net_pay DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      amount DOUBLE PRECISION NOT NULL DEFAULT 0,
      linehaul_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
      fuel_surcharge DOUBLE PRECISION NOT NULL DEFAULT 0,
      detention_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
      lumper_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      total_invoiced DOUBLE PRECISION NOT NULL DEFAULT 0,
      advance_rate_percent DOUBLE PRECISION NOT NULL DEFAULT 95,
      advance_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
      reserve_escrow DOUBLE PRECISION NOT NULL DEFAULT 0,
      factoring_fee_percent DOUBLE PRECISION NOT NULL DEFAULT 2.25,
      factoring_fee_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
      net_funded_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      coverage_limit DOUBLE PRECISION NOT NULL DEFAULT 0,
      annual_premium DOUBLE PRECISION NOT NULL DEFAULT 0,
      monthly_payment DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      credit_limit DOUBLE PRECISION NOT NULL DEFAULT 50000,
      total_loads_hauled INTEGER NOT NULL DEFAULT 0,
      total_revenue DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      monthly_price DOUBLE PRECISION NOT NULL,
      annual_price DOUBLE PRECISION NOT NULL,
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
      percent_off DOUBLE PRECISION NOT NULL,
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
      amount DOUBLE PRECISION NOT NULL,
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
      lat DOUBLE PRECISION NOT NULL,
      lng DOUBLE PRECISION NOT NULL,
      speed_mph DOUBLE PRECISION NOT NULL DEFAULT 0,
      accuracy_meters DOUBLE PRECISION,
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      recorded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gps_history_truck ON gps_history(carrier_id, truck_id, recorded_at);

    CREATE TABLE IF NOT EXISTS invoice_payments (
      id TEXT PRIMARY KEY,
      carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      amount DOUBLE PRECISION NOT NULL,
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
  

-- Additional columns maintained by SQLite ensureColumnExists.
ALTER TABLE email_tokens ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE carriers ADD COLUMN IF NOT EXISTS brand_name TEXT NOT NULL DEFAULT '';
ALTER TABLE carriers ADD COLUMN IF NOT EXISTS logo_url TEXT NOT NULL DEFAULT '';
ALTER TABLE carriers ADD COLUMN IF NOT EXISTS primary_color TEXT NOT NULL DEFAULT '#101C2C';
ALTER TABLE carriers ADD COLUMN IF NOT EXISTS accent_color TEXT NOT NULL DEFAULT '#2563EB';
ALTER TABLE carriers ADD COLUMN IF NOT EXISTS subdomain TEXT NOT NULL DEFAULT '';
ALTER TABLE carriers ADD COLUMN IF NOT EXISTS custom_domain TEXT NOT NULL DEFAULT '';
ALTER TABLE carriers ADD COLUMN IF NOT EXISTS white_label_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE carriers ADD COLUMN IF NOT EXISTS branding_mode TEXT NOT NULL DEFAULT 'SHARED';
ALTER TABLE loads ADD COLUMN IF NOT EXISTS route_distance_meters INTEGER;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS route_duration_sec INTEGER;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS route_polyline TEXT;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS dispatcher_id TEXT;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS dispatcher_name TEXT;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS commission_rate_percent DOUBLE PRECISION NOT NULL DEFAULT 8;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS archived INTEGER NOT NULL DEFAULT 0;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS updated_at TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS settlement_id TEXT;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS is_active INTEGER NOT NULL DEFAULT 1;
ALTER TABLE trucks ADD COLUMN IF NOT EXISTS registration_expiry TEXT NOT NULL DEFAULT '';
ALTER TABLE trucks ADD COLUMN IF NOT EXISTS insurance_policy_ref TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS paid_amount DOUBLE PRECISION NOT NULL DEFAULT 0;

-- HaulPilot billing policy: no free trials; one active plan only.
ALTER TABLE subscription_plans ALTER COLUMN trial_period_days SET DEFAULT 0;
UPDATE subscription_plans SET trial_period_days = 0;
UPDATE subscription_plans SET is_active = 0 WHERE id <> 'PER_TRUCK';

-- Canonical monthly per-active-truck plan.
INSERT INTO subscription_plans (
  id, name, monthly_price, annual_price, max_drivers, max_trucks,
  trailer_limit, employee_limit, storage_limit_gb, gps_access,
  trial_period_days, custom_pricing, included_features_json,
  description, is_popular, is_active
) VALUES (
  'PER_TRUCK', 'Per Truck', 10, 0, 999999, 999999,
  999999, 999999, 1000, 1, 0, 0,
  '["Unlimited Drivers","Unlimited Truck Registration","Dispatch, Loads & Driver Mobile App","Fleet GPS, HOS, DVIR & Compliance Tools","IFTA, Maintenance, Invoicing & Settlements","One monthly charge per active truck"]',
  '$10 per active truck per month. Drivers are included at no additional charge.',
  1, 1
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  monthly_price = EXCLUDED.monthly_price,
  annual_price = EXCLUDED.annual_price,
  max_drivers = EXCLUDED.max_drivers,
  max_trucks = EXCLUDED.max_trucks,
  trailer_limit = EXCLUDED.trailer_limit,
  employee_limit = EXCLUDED.employee_limit,
  storage_limit_gb = EXCLUDED.storage_limit_gb,
  gps_access = EXCLUDED.gps_access,
  trial_period_days = EXCLUDED.trial_period_days,
  custom_pricing = EXCLUDED.custom_pricing,
  included_features_json = EXCLUDED.included_features_json,
  description = EXCLUDED.description,
  is_popular = EXCLUDED.is_popular,
  is_active = 1;

COMMIT;
