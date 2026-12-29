
$ErrorActionPreference = 'Stop'

$path = 'server\postgres-schema.draft.sql'
if (-not (Test-Path -LiteralPath $path)) {
    throw 'PostgreSQL draft file not found.'
}

$content = [System.IO.File]::ReadAllText((Resolve-Path $path))
$content = $content.Replace("`r`n", "`n")

# 1. Add attempts to email_tokens base schema.
# 1. Add attempts to email_tokens base schema.
$patternEmail = '(?m)(^      expires_at TEXT NOT NULL,\n      used_at TEXT)(\n    \);)'
$emailRegex = [regex]::new($patternEmail)
$matchesEmail = $emailRegex.Matches($content)

if ($matchesEmail.Count -ne 1) {
    throw "Expected one email_tokens column block; found $($matchesEmail.Count)."
}

$replacementEmail = '$1,' + "`n" + '      attempts INTEGER NOT NULL DEFAULT 0' + "`n" + '$2'
$content = $emailRegex.Replace($content, $replacementEmail, 1)
      
# 2. Add document storage cleanup table and indexes.
$invoiceAnchor = '    CREATE TABLE IF NOT EXISTS invoices ('
$cleanup = @'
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

'@
if (-not $content.Contains($invoiceAnchor)) { throw 'Invoice table anchor not found.' }
$content = $content.Replace($invoiceAnchor, $cleanup + $invoiceAnchor)

# 3. Change the trial default to zero.
$oldTrial = 'trial_period_days INTEGER NOT NULL DEFAULT 14'
$trialMatches = [regex]::Matches($content, [regex]::Escape($oldTrial))

if ($trialMatches.Count -ne 1) {
    throw "Expected exactly one trial default of 14; found $($trialMatches.Count)."
}

$content = $content.Replace($oldTrial, 'trial_period_days INTEGER NOT NULL DEFAULT 0')
# 4. Add compatibility ALTER and no-trial policy.
$alterAnchor = 'ALTER TABLE carriers ADD COLUMN IF NOT EXISTS brand_name'
if (-not $content.Contains($alterAnchor)) { throw 'ALTER section anchor not found.' }
$content = $content.Replace(
    $alterAnchor,
    "ALTER TABLE email_tokens ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;`n" +
    $alterAnchor
)

$seed = @'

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
'@

$content = $content.TrimEnd() + "`n" + $seed + "`n"

# Verify expected objects before writing.
foreach ($required in @(
    'CREATE TABLE IF NOT EXISTS document_storage_cleanup',
    'idx_document_cleanup_due',
    'idx_document_cleanup_carrier',
    'attempts INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE email_tokens ADD COLUMN IF NOT EXISTS attempts',
    'trial_period_days INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE subscription_plans ALTER COLUMN trial_period_days SET DEFAULT 0',
    'INSERT INTO subscription_plans',
    "'PER_TRUCK', 'Per Truck', 10, 0"
)) {
    if (-not $content.Contains($required)) {
        throw "Verification failed: $required"
    }
}

# Create an additional timestamped backup before modifying the draft.
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = "$path.backup-before-script-$stamp"
Copy-Item -LiteralPath $path -Destination $backup

$fullPath = (Resolve-Path $path).Path
[System.IO.File]::WriteAllText(
    $fullPath,
    $content.Replace("`n", "`r`n"),
    [System.Text.UTF8Encoding]::new($false)
)

Write-Output '--- SCHEMA DRAFT UPDATED ---'
Write-Output "Backup: $backup"
Write-Output '--- REQUIRED OBJECTS ---'
Select-String -Path $path -Pattern 'document_storage_cleanup|idx_document_cleanup_|email_tokens ADD COLUMN|trial_period_days|PER_TRUCK'
