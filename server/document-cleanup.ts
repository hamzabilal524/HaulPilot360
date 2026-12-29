
import { db } from "./db.ts";

export interface DocumentCleanupStorage {
  delete(key: string): Promise<void>;
}

interface CleanupOptions {
  limit?: number;
  now?: Date;
  carrierId?: string;
}

interface CleanupResult {
  processed: number;
  succeeded: number;
  failed: number;
}

const MAX_ATTEMPTS = 10;
const LEASE_MS = 60_000;
const MAX_BACKOFF_MS = 24 * 60 * 60 * 1000;

function retryDelayMs(attempts: number): number {
  return Math.min(
    60_000 * 2 ** Math.max(0, attempts - 1),
    MAX_BACKOFF_MS,
  );
}

export async function processPendingDocumentStorageCleanup(
  storageFactory: () => DocumentCleanupStorage | null,
  options: CleanupOptions = {},
): Promise<CleanupResult> {
  const limit = Math.max(1, Math.min(25, Math.floor(options.limit ?? 10)));
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const leaseUntil = new Date(now.getTime() + LEASE_MS).toISOString();
  const carrierId = options.carrierId ?? null;

  const result: CleanupResult = {
    processed: 0,
    succeeded: 0,
    failed: 0,
  };

  let storage: DocumentCleanupStorage | null = null;

  try {
    storage = storageFactory();
  } catch {
    storage = null;
  }

  for (let i = 0; i < limit; i += 1) {
    db.exec("BEGIN IMMEDIATE");

    let item: { id: string; storage_key: string } | undefined;

    try {
      item = db
        .prepare(`
          SELECT id, storage_key
          FROM document_storage_cleanup
          WHERE (
            (status = 'PENDING' AND next_attempt_at <= ?)
            OR
            (status = 'PROCESSING' AND lease_until <= ?)
          )
          AND (? IS NULL OR carrier_id = ?)
          ORDER BY next_attempt_at ASC, created_at ASC
          LIMIT 1
        `)
        .get(nowIso, nowIso, carrierId, carrierId) as
        | { id: string; storage_key: string }
        | undefined;

      if (!item) {
        db.exec("COMMIT");
        break;
      }

      db.prepare(`
        UPDATE document_storage_cleanup
        SET status = 'PROCESSING',
            lease_until = ?,
            updated_at = ?
        WHERE id = ?
      `).run(leaseUntil, nowIso, item.id);

      db.exec("COMMIT");
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // Ignore rollback errors.
      }

      throw error;
    }

    result.processed += 1;

    try {
      if (!storage) {
        throw new Error("Storage unavailable.");
      }

      await storage.delete(item.storage_key);

      db.prepare(
        "DELETE FROM document_storage_cleanup WHERE id = ?",
      ).run(item.id);

      result.succeeded += 1;
    } catch {
      const attemptsRow = db
        .prepare(
          "SELECT attempts FROM document_storage_cleanup WHERE id = ?",
        )
        .get(item.id) as { attempts: number } | undefined;

      if (!attemptsRow) continue;

      const attempts = attemptsRow.attempts + 1;
      const permanentlyFailed = attempts >= MAX_ATTEMPTS;

      const nextAttempt = new Date(
        now.getTime() + retryDelayMs(attempts),
      ).toISOString();

      db.prepare(`
        UPDATE document_storage_cleanup
        SET attempts = ?,
            status = ?,
            next_attempt_at = ?,
            lease_until = NULL,
            last_error = 'Object storage deletion failed.',
            updated_at = ?
        WHERE id = ?
      `).run(
        attempts,
        permanentlyFailed ? "FAILED" : "PENDING",
        nextAttempt,
        nowIso,
        item.id,
      );

      result.failed += 1;
    }
  }

  return result;
}
