import crypto from "node:crypto";

export type EmailTokenPurpose = "VERIFY_EMAIL" | "RESET_PASSWORD";

export function hashEmailToken(purpose: EmailTokenPurpose, userId: string, code: string, secret: string): string {
  const cleanSecret = secret.trim();
  if (cleanSecret.length < 32 || /^MY_[A-Z0-9_]+$/i.test(cleanSecret)) throw new Error("A valid SESSION_SECRET of at least 32 characters is required.");
  if (!userId.trim() || !/^\d{6}$/.test(code)) throw new Error("Invalid email token input.");
  const key = crypto.createHmac("sha256", cleanSecret).update("HaulPilot 360 email-token key v1").digest();
  return crypto.createHmac("sha256", key).update(`${purpose}:${userId}:${code}`).digest("hex");
}

export function createEmailTokenDigest(purpose: EmailTokenPurpose, userId: string, code: string): string {
  return hashEmailToken(purpose, userId, code, process.env.SESSION_SECRET || "");
}
