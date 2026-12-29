import dotenv from 'dotenv';
import { Pool } from '@neondatabase/serverless';

dotenv.config({ path: '.env.neon.local', override: true });

const connectionString = process.env.HAULPILOT360_DATABASE_URL;
if (!connectionString) {
  throw new Error('HAULPILOT360_DATABASE_URL is not configured.');
}

const pool = new Pool({ connectionString, max: 1 });
let client;

try {
  client = await pool.connect();
  await client.query('BEGIN READ ONLY');

  const criticalColumns = await client.query(
    "SELECT table_name, column_name, data_type, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND ((table_name = 'email_tokens' AND column_name = 'attempts') OR (table_name = 'users' AND column_name = 'token_version') OR (table_name = 'subscription_plans' AND column_name IN ('trial_period_days', 'is_active')) OR (table_name = 'loads' AND column_name IN ('settlement_id', 'route_distance_meters', 'route_duration_sec', 'route_polyline', 'dispatcher_id', 'dispatcher_name', 'commission_rate_percent', 'archived', 'updated_at')) OR (table_name = 'expenses' AND column_name = 'settlement_id')) ORDER BY table_name, column_name"
  );

  const cleanupTable = await client.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' AND table_name = 'document_storage_cleanup'"
  );

  const constraintTypes = await client.query(
    'SELECT constraint_type, count(*)::int AS count FROM information_schema.table_constraints WHERE constraint_schema = current_schema() GROUP BY constraint_type ORDER BY constraint_type'
  );

  console.log(JSON.stringify({
    criticalColumns: criticalColumns.rows,
    documentStorageCleanupTableExists: cleanupTable.rows.length > 0,
    constraintTypes: constraintTypes.rows
  }, null, 2));

  await client.query('ROLLBACK');
} catch (error) {
  if (client) {
    try { await client.query('ROLLBACK'); } catch {}
  }
  console.error('READ-ONLY AUDIT FAILED:', error.message);
  process.exitCode = 1;
} finally {
  if (client) client.release();
  await pool.end();
}
