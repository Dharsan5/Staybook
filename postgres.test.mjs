import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { sandbox } from "./backend/checkout.mjs";
import { Pool } from "pg";
import { migrate } from "./backend/migrate.mjs";
import { postgres } from "./backend/postgres.mjs";
import { nightly } from "./backend/nightly.mjs";
test("independent PostgreSQL connections race for one room", async (t) => {
  if (process.env.CI !== "true")
    throw Error("Requires the disposable CI PostgreSQL service");
  const pool = new Pool({
    host: "127.0.0.1",
    user: "postgres",
    database: "staybook_test",
    password: process.env.PGPASSWORD,
    max: 6,
  });
  t.after(() => pool.end());
  const client = await pool.connect();
  try {
    await migrate(client);
    assert.deepEqual(await migrate(client), []);
  } finally {
    client.release();
  }
  const repo = postgres(pool, randomBytes(32).toString("hex"));
  const { id } = await nightly(repo, "owner", "submit", {
    title: "Test",
    room: "Sky",
    city: "Delhi",
    rate: 15000,
    capacity: 1,
    amenities: "Wifi",
    photo: "",
  });
  await nightly(
    repo,
    "ops",
    "moderate",
    { id, state: "published" },
    { admin: "ops" },
  );
  const day = (n) =>
    new Date(Date.now() + 86400000 * n).toISOString().slice(0, 10);
  const results = await Promise.allSettled(
    Array.from({ length: 6 }, (_, i) =>
      nightly(repo, "guest" + i, "hold", {
        id,
        arrival: day(3),
        departure: day(5),
        guests: 1,
        rate: 15000,
        request: randomUUID(),
      }),
    ),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  for (const result of results)
    if (result.status === "rejected") assert.equal(result.reason.status, 409);
  const winner = results.find((r) => r.status === "fulfilled").value;
  await repo.transaction((q) =>
    q(
      "INSERT INTO checkout_orders VALUES(?,?,?,?)",
      winner.id,
      "order_local",
      winner.payable,
      Date.now(),
    ),
  );
  let calls = 0;
  const worker = () =>
    sandbox(
      repo,
      {
        STAYBOOK_ENV: "test",
        RAZORPAY_KEY_ID: "rzp_test_isolated",
        RAZORPAY_KEY_SECRET: randomUUID(),
        RAZORPAY_WEBHOOK_SECRET: randomUUID(),
      },
      async () => {
        calls++;
        return Response.json({
          items: [
            {
              id: "pay_local",
              order_id: "order_local",
              amount: winner.payable,
              currency: "INR",
              status: "captured",
              captured: true,
            },
          ],
        });
      },
    );
  const jobs = await Promise.all(
    Array.from({ length: 6 }, () => worker().reconcile()),
  );
  assert.equal(calls, 1);
  assert.equal(
    jobs.reduce((sum, r) => sum + r.failed, 0),
    0,
  );
  const lookup = await nightly(
    repo,
    "ops",
    "bookings",
    {
      query: "pay_local",
      status: "confirmed",
      payment: "captured",
      night: day(4),
      cursor: null,
    },
    { admin: "ops" },
  );
  assert.equal(lookup.items[0].id, winner.id);
  const rooms = await Promise.all(
    Array.from({ length: 6 }, async (_, i) => {
      const listing = await nightly(repo, "owner", "submit", {
        title: "Test",
        room: "Suite " + i,
        city: "Delhi",
        rate: 15000,
        capacity: 1,
        amenities: "Wifi",
        photo: "",
      });
      await nightly(
        repo,
        "ops",
        "moderate",
        { ...listing, state: "published" },
        { admin: "ops" },
      );
      return listing;
    }),
  );
  const maintenance = await Promise.allSettled([
    nightly(repo, "owner", "block", {
      id,
      arrival: day(8),
      departure: day(10),
    }),
    nightly(repo, "thirdGuest", "hold", {
      id,
      arrival: day(8),
      departure: day(10),
      guests: 1,
      rate: 15000,
      request: randomUUID(),
    }),
  ]);
  assert.equal(maintenance.filter((r) => r.status === "fulfilled").length, 1);
  for (const r of maintenance)
    if (r.status === "rejected") assert.equal(r.reason.status, 409);
  const attempts = await Promise.allSettled(
    rooms.map((room) =>
      nightly(repo, "singleGuest", "hold", {
        ...room,
        arrival: day(3),
        departure: day(5),
        guests: 1,
        rate: 15000,
        request: randomUUID(),
      }),
    ),
  );
  assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 3);
  for (const r of attempts)
    if (r.status === "rejected") assert.equal(r.reason.status, 409);
});
