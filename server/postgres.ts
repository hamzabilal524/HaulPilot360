import type { PoolClient } from '@neondatabase/serverless';
import { getNeonPool } from './neon.ts';

export async function queryNeon<T extends Record<string, unknown> = Record<string, unknown>>(sql: string, values: (string | number | boolean | null)[] = []): Promise<T[]> {
  const result = await getNeonPool().query<T>(sql, values);
  return result.rows;
}

export async function withNeonTransaction<T>(
  work: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getNeonPool().connect();

  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the original transaction error.
    }
    throw error;
  } finally {
    client.release();
  }
}
