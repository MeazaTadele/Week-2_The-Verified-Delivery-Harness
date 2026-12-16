// A new order for a product id used before starts from nothing (G75).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { archiveOldProduct } from "../src/pipeline.ts";

test("an earlier run's code, checks and gate records are moved to archive/, nothing deleted", () => {
  const data = mkdtempSync(join(tmpdir(), "archive-"));
  mkdirSync(join(data, "products", "p1", "code", "product"), { recursive: true });
  writeFileSync(join(data, "products", "p1", "code", "product.ts"), "// run 4's code");
  writeFileSync(join(data, "products", "p1", "world-tools.json"), "[]");
  mkdirSync(join(data, "checks", "p1", "mold-v2", "cases"), { recursive: true });
  mkdirSync(join(data, "gate", "p1"), { recursive: true });
  mkdirSync(join(data, "releases", "p1", "1.0.0"), { recursive: true });
  const moved = archiveOldProduct({ dataDir: data, log: () => {} }, "p1", "run-5");
  assert.deepEqual(moved, ["code", "checks", "gate records", "releases"]);
  assert.equal(existsSync(join(data, "products", "p1", "code")), false);
  assert.equal(existsSync(join(data, "checks", "p1")), false);
  assert.equal(existsSync(join(data, "products", "p1", "world-tools.json")), true); // rewritten by the new order anyway
  const [stamp] = readdirSync(join(data, "archive", "p1"));
  assert.match(stamp, /before-run-5$/);
  assert.equal(readFileSync(join(data, "archive", "p1", stamp, "code", "product.ts"), "utf8"), "// run 4's code");
  assert.equal(existsSync(join(data, "archive", "p1", stamp, "checks", "mold-v2", "cases")), true);
  assert.deepEqual(archiveOldProduct({ dataDir: data, log: () => {} }, "p1", "run-6"), []); // nothing left to move
});
