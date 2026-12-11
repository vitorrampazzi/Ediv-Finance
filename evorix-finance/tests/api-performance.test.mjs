import test from "node:test";
import assert from "node:assert/strict";

// Provider usage reservation (server/provider-cache.js) with the database pool
// answered in memory: the daily row is created once per process, later calls
// run a single conditional UPDATE, and the budget answers stay the same.
// Nothing opens a connection, and nothing leaves the process.

Object.assign(process.env, {
  NODE_ENV: "development",
  MYSQL_HOST: "db.invalid",
  MYSQL_PORT: "3306",
  MYSQL_USER: "ediv_unit_only",
  MYSQL_PASSWORD: "unit-only-not-a-secret",
  MYSQL_DATABASE: "ediv_unit_only",
  MYSQL_SSL: "false",
});

const { pool } = await import("../server/database.js");
const { reserveProviderCall } = await import("../server/provider-cache.js");

// In-memory provider_cache usage rows: { perTicker, catalog } by key.
const rows = new Map();
const statements = [];
pool.execute = async (sql, params = []) => {
  if (sql.startsWith("INSERT INTO provider_cache")) {
    statements.push("insert");
    const [key] = params;
    if (!rows.has(key)) rows.set(key, { perTicker: 0, catalog: 0 });
    return [{ affectedRows: 1 }];
  }
  if (sql.startsWith("UPDATE provider_cache")) {
    statements.push("update");
    const [key, budget] = params;
    const row = rows.get(key);
    const field = sql.includes("$.perTicker") ? "perTicker" : "catalog";
    if (!row || (field === "perTicker" && !(row[field] < budget)))
      return [{ affectedRows: 0 }];
    row[field]++;
    return [{ affectedRows: 1 }];
  }
  throw new Error(`Unexpected SQL in unit test: ${sql.slice(0, 40)}`);
};

function reset() {
  statements.length = 0;
}

test("the daily usage row is created once, then one UPDATE per call", async () => {
  reset();
  const key = "brapi:usage:unit-once";
  assert.equal(await reserveProviderCall(key, "perTicker", 3), true);
  assert.deepEqual(statements, ["insert", "update"]);
  reset();
  assert.equal(await reserveProviderCall(key, "catalog", 3), true);
  assert.equal(await reserveProviderCall(key, "perTicker", 3), true);
  assert.deepEqual(statements, ["update", "update"]);
  assert.deepEqual(rows.get(key), { perTicker: 2, catalog: 1 });
});

test("per-ticker calls still stop exactly at the budget", async () => {
  const key = "brapi:usage:unit-budget";
  const results = [];
  for (let call = 0; call < 7; call++)
    results.push(await reserveProviderCall(key, "perTicker", 5));
  assert.deepEqual(results, [true, true, true, true, true, false, false]);
  assert.equal(rows.get(key).perTicker, 5);
  // A larger budget lets the same day continue.
  assert.equal(await reserveProviderCall(key, "perTicker", 6), true);
  assert.equal(rows.get(key).perTicker, 6);
});

test("budget 0 refuses per-ticker calls and creates the row once", async () => {
  reset();
  const key = "brapi:usage:unit-zero";
  assert.equal(await reserveProviderCall(key, "perTicker", 0), false);
  assert.deepEqual(statements, ["insert", "update"]);
  assert.deepEqual(rows.get(key), { perTicker: 0, catalog: 0 });
});

test("a row removed after it was seen is created again before one retry", async () => {
  const key = "brapi:usage:unit-removed";
  assert.equal(await reserveProviderCall(key, "catalog", 3), true);
  rows.delete(key);
  reset();
  assert.equal(await reserveProviderCall(key, "perTicker", 3), true);
  assert.deepEqual(statements, ["update", "insert", "update"]);
  assert.deepEqual(rows.get(key), { perTicker: 1, catalog: 0 });
});

test("parallel first calls on a new day never pass the budget", async () => {
  const key = "brapi:usage:unit-parallel";
  const results = await Promise.all(
    Array.from({ length: 8 }, () => reserveProviderCall(key, "perTicker", 4)),
  );
  assert.equal(results.filter(Boolean).length, 4);
  assert.equal(rows.get(key).perTicker, 4);
});
