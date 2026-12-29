import dotenv from 'dotenv';
import { Pool } from '@neondatabase/serverless';

dotenv.config({ path: '.env.neon.local', override: true });

const connectionString = process.env.HAULPILOT360_DATABASE_URL;
if (!connectionString) {
  throw new Error('HAULPILOT360_DATABASE_URL is missing from .env.neon.local');
}

const pool = new Pool({
  connectionString,
  max: 1,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 10000,
});

let client;
try {
  client = await pool.connect();
  await client.query('BEGIN READ ONLY');

  const identity = (await client.query(
    'SELECT current_database() AS database, current_user AS username, current_schema() AS schema'
  )).rows[0];

  const tables = (await client.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' ORDER BY table_name"
  )).rows;

  const columns = (await client.query(
    'SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default, character_maximum_length, numeric_precision, numeric_scale FROM information_schema.columns WHERE table_schema = current_schema() ORDER BY table_name, ordinal_position'
  )).rows;

  const indexes = (await client.query(
    'SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = current_schema() ORDER BY tablename, indexname'
  )).rows;

  const constraints = (await client.query(
    "SELECT tc.table_name, tc.constraint_name, tc.constraint_type, kcu.column_name, ccu.table_name AS foreign_table_name, ccu.column_name AS foreign_column_name, rc.delete_rule FROM information_schema.table_constraints tc LEFT JOIN information_schema.referential_constraints rc ON tc.constraint_catalog = rc.constraint_catalog AND tc.constraint_schema = rc.constraint_schema AND tc.constraint_name = rc.constraint_name LEFT JOIN information_schema.key_column_usage kcu ON tc.constraint_catalog = kcu.constraint_catalog AND tc.constraint_schema = kcu.constraint_schema AND tc.constraint_name = kcu.constraint_name AND tc.table_name = kcu.table_name LEFT JOIN information_schema.constraint_column_usage ccu ON tc.constraint_catalog = ccu.constraint_catalog AND tc.constraint_schema = ccu.constraint_schema AND tc.constraint_name = ccu.constraint_name WHERE tc.constraint_schema = current_schema() ORDER BY tc.table_name, tc.constraint_name, kcu.ordinal_position"
  )).rows;

  const checkConstraints = (await client.query("SELECT conrelid::regclass::text AS table_name, conname AS constraint_name, pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE contype = 'c' AND connamespace = current_schema()::regnamespace ORDER BY 1, 2")).rows;
  const report = { identity, checkConstraintCount: checkConstraints.length, checkConstraints, tableCount: tables.length, tables, columnCount: columns.length, columns, indexCount: indexes.length, indexes, constraintCount: constraints.length, constraints };
  console.log(JSON.stringify(report, null, 2));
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
