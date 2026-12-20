import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { transfer } from "./backend/import-sqlite.mjs";
import { migrate } from "./backend/migrate.mjs";
import { database, postgres } from "./backend/database.mjs";
import { nightly } from "./backend/nightly.mjs";
import { adminId, operator } from "./backend/gateway.mjs";

test("offline transfer preserves encrypted account, replay guard and room inventory", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "staybook-transfer-"));
  const path = join(dir, "stay.db");
  const key = randomBytes(32).toString("hex");
  const source = await database({ STAYBOOK_KEY: key }, path);
  const db = new PGlite();
  t.after(async () => {
    await db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  await source.add("alice", "salt", randomBytes(32), "secret", 41);
  const id = adminId(await source.account("alice"));
  await source.change("alice", 0, { action: "room", room: "A", count: "2" });
  const room = await nightly(
    source,
    "alice",
    "submit",
    {
      title: "House",
      city: "Pune",
      room: "Oak",
      amenities: "WiFi",
      photo: "https://img.example/a.jpg",
      gallery: ["https://img.example/b.jpg"],
      rate: 10000,
      capacity: 1,
    },
    { images: "https://img.example" },
  );
  await nightly(source, "alice", "profile", { nickname: "Traveler" });
  await nightly(source, "alice", "contact", {
    topic: "account",
    message: "Help with account",
  });
  const sample = "12345678-aaaa-bbbb-cccc-123456789012";
  await source.transaction(async (q) => {
    await q(
      "INSERT INTO bookings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
      sample,
      room.id,
      "guest",
      "2027-01-10",
      "2027-01-11",
      1,
      10000,
      1,
      10000,
      "cancelled",
      800,
      200,
      "request",
    );
    await q(
      "INSERT INTO checkout_orders VALUES(?,?,?,?)",
      sample,
      "order_example",
      10000,
      200,
    );
    await q("INSERT INTO checkout_checks VALUES(?,?,?,?)", sample, 300, 650, 5);
  });
  const before = await source.read("alice");
  await source.close();
  await migrate(db);
  await assert.rejects(transfer(path, db, "0".repeat(64)));
  assert.equal((await transfer(path, db, key)).accounts, 1);
  await assert.rejects(transfer(path, db, key), /empty/);
  const dest = postgres(
    {
      connect: async () => ({ query: (...a) => db.query(...a), release() {} }),
    },
    key,
  );
  const desc = await nightly(
    dest,
    "ops",
    "bookings",
    {
      query: sample,
      night: "",
      payment: "failed",
      status: "all",
      cursor: null,
    },
    { admin: "ops" },
  );
  assert.equal(desc.items[0].failures, 5);
  assert.equal(desc.items[0].checked, 300);
  const inbox = await nightly(dest, "alice", "inbox", {});
  assert.equal(inbox.nickname, "Traveler");
  assert.equal(inbox.items[0].message, "Help with account");
  assert.deepEqual(await dest.read("alice"), before);
  assert.equal(await operator(dest, "alice", id), "alice");
  assert.equal(await operator(dest, "alice", "wrong"), undefined);
  assert.equal(dest.seed(await dest.account("alice")), "secret");
  assert.equal(await dest.consume("alice", 41), false);
  assert.deepEqual(
    (await nightly(dest, "alice", "mine", {})).items[0].gallery,
    ["https://img.example/b.jpg"],
  );
});
