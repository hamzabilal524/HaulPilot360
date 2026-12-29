import { Pool, neonConfig } from '@neondatabase/serverless';

if (typeof WebSocket !== 'undefined') {
  neonConfig.webSocketConstructor = WebSocket;
}

let pool: Pool | undefined;

function getConnectionString(): string {
  const connectionString =
    process.env.HAULPILOT360_DATABASE_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL;

  if (!connectionString) {
    throw new Error('Neon database connection string is not configured.');
  }

  return connectionString;
}

export function getNeonPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: getConnectionString(),
      max: 5,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 10000,
    });
  }

  return pool;
}

export async function checkNeonConnection(): Promise<{
  database: string;
  username: string;
  schema: string;
}> {
  const client = await getNeonPool().connect();

  try {
    await client.query('BEGIN READ ONLY');

    const result = await client.query(
      'SELECT current_database() AS database, current_user AS username, current_schema() AS schema'
    );

    await client.query('ROLLBACK');

    return result.rows[0] as {
      database: string;
      username: string;
      schema: string;
    };
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the original connection/query error.
    }

    throw error;
  } finally {
    client.release();
  }
}

export async function closeNeonPool(): Promise<void> {
  if (pool) {
    const currentPool = pool;
    pool = undefined;
    await currentPool.end();
  }
}
