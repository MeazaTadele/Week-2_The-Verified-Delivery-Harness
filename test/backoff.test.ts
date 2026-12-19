// P128: Sim Hours' advice of 19 Dec 2026: back off on errors, respect Retry-After, readable errors.
import { test } from "node:test";
import assert from "node:assert/strict";
import { backoffMs, retryAfterMs, shortError } from "../src/relay.ts";

test("the wait after failures grows 1, 2, 4, 8, 16 s and stops at 30 s, plus under 1 s of randomness", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 9].map((n) => backoffMs(n, () => 0)), [1000, 2000, 4000, 8000, 16000, 30000, 30000]);
  assert.equal(backoffMs(1, () => 0.999), 1999);
});

test("a Retry-After in the error is respected, at most 2 minutes", () => {
  assert.equal(retryAfterMs("503 Service Unavailable; Retry-After: 12"), 12000);
  assert.equal(retryAfterMs("retry-after=999"), 120000);
  assert.equal(retryAfterMs("fetch failed"), null);
});

test("an nginx error page becomes one line (Larkspur run 2 printed whole HTML pages)", () => {
  const page = "Streamable HTTP error: Error POSTing to endpoint: <html>\r\n<head><title>502 Bad Gateway</title></head>\r\n<body>\r\n<center><h1>502 Bad Gateway</h1></center>\r\n</body>\r\n</html>\r\n";
  assert.equal(shortError(page), "Streamable HTTP error: 502 Bad Gateway");
  assert.equal(shortError("fetch failed"), "fetch failed");
});
