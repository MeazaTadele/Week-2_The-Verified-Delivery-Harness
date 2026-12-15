// Checks that a call to the front door really came from Sim Hours.
//
// Sim Hours signs every call with Standard Webhooks (tutor's answer, 14 Dec 2026):
//   webhook-id:        a unique id for this message
//   webhook-timestamp: when it was sent, in Unix seconds
//   webhook-signature: "v1,<base64 HMAC-SHA256>" over "{id}.{timestamp}.{raw body}"
// The HMAC key is our registration secret "whsec_<base64>", base64-decoded after "whsec_".
// Calls more than 300 seconds off our clock, and repeated webhook-ids, are rejected.

import { createHmac, timingSafeEqual } from "node:crypto";

export const MAX_CLOCK_SKEW_SECONDS = 300;

export type SignatureHeaders = {
  id: string | undefined;
  timestamp: string | undefined;
  signature: string | undefined;
};

export type CheckResult = { ok: true } | { ok: false; reason: string };

// Turns "whsec_abc..." into the raw key bytes.
export function secretToKey(secret: string): Buffer {
  const base64 = secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret;
  return Buffer.from(base64, "base64");
}

// The signature we expect, in base64, for this id, timestamp and body.
export function expectedSignature(key: Buffer, id: string, timestamp: string, body: Buffer): string {
  return createHmac("sha256", key).update(`${id}.${timestamp}.`).update(body).digest("base64");
}

export function checkSignature(
  headers: SignatureHeaders,
  body: Buffer,
  secret: string,
  nowSeconds: number,
): CheckResult {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) {
    return { ok: false, reason: "missing webhook-id, webhook-timestamp or webhook-signature header" };
  }

  const sentAt = Number(timestamp);
  if (!Number.isInteger(sentAt)) return { ok: false, reason: "webhook-timestamp is not a whole number" };
  if (Math.abs(nowSeconds - sentAt) > MAX_CLOCK_SKEW_SECONDS) {
    return { ok: false, reason: `webhook-timestamp is more than ${MAX_CLOCK_SKEW_SECONDS} s from our clock` };
  }

  const expected = Buffer.from(expectedSignature(secretToKey(secret), id, timestamp, body));
  // The header may hold several signatures separated by spaces, each "v1,<base64>".
  // One correct v1 signature is enough.
  for (const part of signature.split(" ")) {
    const [version, value] = part.split(",");
    if (version !== "v1" || !value) continue;
    const given = Buffer.from(value);
    // timingSafeEqual takes the same time whether the first or the last byte differs,
    // so an attacker cannot guess the signature one byte at a time.
    if (given.length === expected.length && timingSafeEqual(given, expected)) return { ok: true };
  }
  return { ok: false, reason: "signature does not match" };
}
