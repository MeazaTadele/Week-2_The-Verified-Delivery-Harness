// Our signature checker must accept exactly what the official Standard Webhooks library signs,
// and refuse anything changed, too old, or signed with another secret.

import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { Webhook } from "standardwebhooks";
import { checkSignature } from "../src/signature.ts";

// Fresh random secrets on every run: no secret is ever stored in the repository.
const newSecret = () => `whsec_${randomBytes(24).toString("base64")}`;
const SECRET = newSecret();
const OTHER_SECRET = newSecret();
const BODY = '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"describe"}}';
const NOW = 1_765_000_000; // a fixed moment, in Unix seconds

function signed(secret: string, body: string, sentAt: number, id = "msg_1") {
  const signature = new Webhook(secret).sign(id, new Date(sentAt * 1000), body);
  return { id, timestamp: String(sentAt), signature };
}

test("accepts a call signed by the official library", () => {
  assert.deepEqual(checkSignature(signed(SECRET, BODY, NOW), Buffer.from(BODY), SECRET, NOW), { ok: true });
});

test("refuses a body changed after signing", () => {
  const headers = signed(SECRET, BODY, NOW);
  const changed = Buffer.from(BODY.replace("describe", "deliver"));
  assert.equal(checkSignature(headers, changed, SECRET, NOW).ok, false);
});

test("refuses a call signed with another secret", () => {
  assert.equal(checkSignature(signed(OTHER_SECRET, BODY, NOW), Buffer.from(BODY), SECRET, NOW).ok, false);
});

test("accepts 300 s off the clock, refuses 301 s", () => {
  assert.equal(checkSignature(signed(SECRET, BODY, NOW - 300), Buffer.from(BODY), SECRET, NOW).ok, true);
  assert.equal(checkSignature(signed(SECRET, BODY, NOW - 301), Buffer.from(BODY), SECRET, NOW).ok, false);
  assert.equal(checkSignature(signed(SECRET, BODY, NOW + 301), Buffer.from(BODY), SECRET, NOW).ok, false);
});

test("refuses missing headers", () => {
  const headers = { ...signed(SECRET, BODY, NOW), signature: undefined };
  assert.equal(checkSignature(headers, Buffer.from(BODY), SECRET, NOW).ok, false);
});

test("accepts when one of several signatures matches", () => {
  const good = signed(SECRET, BODY, NOW);
  const headers = { ...good, signature: `v1,bm90LXRoZS1yaWdodC1zaWduYXR1cmU= ${good.signature}` };
  assert.equal(checkSignature(headers, Buffer.from(BODY), SECRET, NOW).ok, true);
});
