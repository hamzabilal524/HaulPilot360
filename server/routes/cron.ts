import crypto from "node:crypto";
import express from "express";
import type { Request, Response } from "express";
import { getDocumentStorage } from "./operations.ts";
import { processPendingDocumentStorageCleanup } from "../document-cleanup.ts";

export const cronRouter = express.Router();

function getCronSecret(): string | null {
  const secret = process.env.CRON_SECRET?.trim() || "";
  if (secret.length < 32 || /^MY_[A-Z0-9_]+$/i.test(secret)) return null;
  return secret;
}

function isAuthorizedCronRequest(req: Request, secret: string): boolean {
  const authorization = req.get("authorization") || "";
  const match = /^Bearer ([^\s]+)$/.exec(authorization);
  if (!match) return false;
  const supplied = Buffer.from(match[1], "utf8");
  const expected = Buffer.from(secret, "utf8");
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
}

cronRouter.get("/document-storage-cleanup", async (req: Request, res: Response) => {
  const secret = getCronSecret();
  if (!secret) return void res.status(503).json({ error: "Scheduled cleanup is not configured." });
  if (!isAuthorizedCronRequest(req, secret)) return void res.status(401).json({ error: "Unauthorized." });

  let storage;
  try { storage = getDocumentStorage(); } catch { storage = null; }
  if (!storage) return void res.status(503).json({ error: "Document storage is unavailable." });

  try {
    const result = await processPendingDocumentStorageCleanup(
      () => ({ delete: (key: string) => storage.delete(key) }),
      { limit: 10 },
    );
    return void res.json({ ok: true, result });
  } catch {
    return void res.status(500).json({ error: "Scheduled document cleanup failed." });
  }
});
