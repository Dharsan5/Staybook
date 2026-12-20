import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { database } from "./backend/database.mjs";
import { nightly } from "./backend/nightly.mjs";
import { sandbox } from "./backend/checkout.mjs";

const env = {
  STAYBOOK_ENV: "test",
  RAZORPAY_KEY_ID: "rzp_test_local",
  RAZORPAY_KEY_SECRET: randomUUID(),
  RAZORPAY_WEBHOOK_SECRET: randomUUID(),
};
const start = Date.parse("2027-02-01T12:00:00Z");
const all = {
  query: "",
  night: "",
  status: "all",
  payment: "all",
  cursor: null,
};
async function seed(t, count) {
  const repo = await database(
    { STAYBOOK_KEY: randomBytes(32).toString("hex") },
    ":memory:",
  );
  t.after(() => repo.close());
  const ids = Array.from({ length: count }, () => randomUUID());
  const unit = randomUUID();
  await repo.transaction(async (q) => {
    await q(
      "INSERT INTO listings VALUES(?,?,?,?,?,?,?,?,?,?)",
      unit,
      "owner",
      "House",
      "Pune",
      "Birch",
      "WiFi",
      "",
      2,
      13245,
      "published",
    );
    for (const [i, id] of ids.entries()) {
      await q(
        "INSERT INTO bookings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
        id,
        unit,
        "traveler",
        "2027-02-10",
        "2027-02-11",
        1,
        13245,
        1,
        13245,
        "cancelled",
        start + 600000,
        start,
        randomUUID(),
      );
      await q(
        "INSERT INTO checkout_orders VALUES(?,?,?,?)",
        id,
        "order_" + i,
        13245,
        start + i,
      );
    }
  });
  const list = (params = {}) =>
    nightly(
      repo,
      "ops",
      "bookings",
      { ...all, ...params },
      { admin: "ops" },
      () => start,
    );
  return { repo, ids, list };
}

test("operator pagination handles ties, filters and invalid cursors without returning account handles", async (t) => {
  const { repo, ids, list } = await seed(t, 43);
  const a = await list(),
    b = await list({ cursor: a.next }),
    c = await list({ cursor: b.next });
  assert.equal(a.items.length, 20);
  assert.equal(c.items.length, 3);
  assert.equal(c.next, null);
  assert.deepEqual(
    new Set([...a.items, ...b.items, ...c.items].map((x) => x.id)),
    new Set(ids),
  );
  for (const key of ["guest", "host", "request_id"])
    assert.ok(!(key in a.items[0]));
  for (const params of [
    { cursor: { created: 1, id: "abc" } },
    { night: "2027-02-29" },
    { payment: "bogus" },
    { query: "%" },
    { status: "ALL" },
    { guest: "traveler" },
  ])
    await assert.rejects(list(params), { status: 422 });
  assert.equal((await list({ query: "order_42" })).items[0].id, ids[42]);
  assert.equal((await list({ night: "2027-02-11" })).items.length, 0);
  assert.equal(
    (
      await list({
        night: "2027-02-10",
        query: "pune",
        payment: "pending",
        status: "cancelled",
      })
    ).items.length,
    20,
  );
  await assert.rejects(
    nightly(repo, "owner", "bookings", all, { admin: "ops" }),
    { status: 403 },
  );
});

test("two workers isolate a failing order, respect restart delays and process the next batch", async (t) => {
  const { repo, ids, list } = await seed(t, 12);
  let now = start + 1000;
  const seen = [];
  const mock = async (url, options) => {
    assert.equal(options.method, "GET");
    const order = url.split("/").at(-2);
    seen.push(order);
    if (order === "order_0") throw Error("offline");
    return Response.json({ items: [] });
  };
  const worker = () => sandbox(repo, env, mock, () => now);
  await Promise.all([worker().reconcile(), worker().reconcile()]);
  await worker().reconcile();
  assert.equal(seen.length, 12);
  assert.equal(new Set(seen).size, 12);
  assert.equal((await list({ query: ids[0] })).items[0].failures, 1);
  for (const minutes of [2, 4, 8, 16]) {
    now += minutes * 60000;
    await worker().reconcile();
    await worker().reconcile();
  }
  assert.equal((await list({ payment: "failed" })).items[0].id, ids[0]);
  now += 2 * 3600000;
  assert.deepEqual(await worker().reconcile(), { checked: 0, failed: 0 });
  const ref = { id: ids[0] };
  const recovered = sandbox(
    repo,
    env,
    async () =>
      Response.json({
        items: [
          {
            id: "pay_recovered",
            order_id: "order_0",
            amount: 13245,
            currency: "INR",
            captured: true,
            status: "captured",
          },
        ],
      }),
    () => now,
  );
  await assert.rejects(recovered.recheck("ops", { ...ref, amount: 13245 }), {
    status: 422,
  });
  await recovered.recheck("ops", ref);
  await assert.rejects(recovered.recheck("ops", ref), { status: 409 });
  const item = (await list({ query: "pay_recovered", payment: "refund_due" }))
    .items[0];
  assert.equal(item.state, "cancelled");
  assert.equal(item.failures, 0);
  const history = await nightly(repo, "ops", "bookingHistory", ref, {
    admin: "ops",
  });
  assert.equal(history.captures.length, 1);
  assert.ok(history.events.some((e) => e.action === "payment_checked"));
  assert.equal((await list({ payment: "failed" })).items.length, 0);
});
test("guest and owner lists let users reach past 100 records, with no cross-account access", async (t) => {
  const { repo, ids } = await seed(t, 107);
  for (const [user, action] of [
    ["traveler", "trips"],
    ["owner", "arrivals"],
  ]) {
    const seen = new Set();
    let cursor = null;
    do {
      const page = await nightly(repo, user, action, {
        cursor,
        filter: "cancelled",
      });
      assert.ok(page.items.length <= 20);
      for (const item of page.items) {
        assert.ok(!seen.has(item.id));
        seen.add(item.id);
        assert.ok(!("guest" in item) && !("request_id" in item));
      }
      cursor = page.next;
    } while (cursor);
    assert.deepEqual(seen, new Set(ids));
    assert.equal(
      (await nightly(repo, "other", action, { filter: "all", cursor: null }))
        .items.length,
      0,
    );
  }
});

test("same-day hold expires at IST midnight without blocking the next night", async (t) => {
  const repo = await database(
    { STAYBOOK_KEY: randomBytes(32).toString("hex") },
    ":memory:",
  );
  t.after(() => repo.close());
  let now = Date.parse("2027-02-01T18:29:00Z");
  const run = (user, action, params) =>
    nightly(repo, user, action, params, { admin: "ops" }, () => now);
  const unit = await run("owner", "submit", {
    title: "House",
    city: "Goa",
    room: "East",
    rate: 90000,
    capacity: 1,
    amenities: "WiFi",
    photo: "",
  });
  await run("ops", "moderate", { ...unit, state: "published" });
  const hold = await run("guest", "hold", {
    ...unit,
    arrival: "2027-02-01",
    departure: "2027-02-03",
    rate: 90000,
    guests: 1,
    request: randomUUID(),
  });
  assert.equal(hold.expires, now + 60000);
  now += 60000;
  await assert.rejects(run("guest", "confirm", { id: hold.id }), {
    status: 409,
  });
  assert.equal(
    (await run("guest", "trips", { filter: "expired", cursor: null })).items
      .length,
    1,
  );
  await run(null, "quote", {
    ...unit,
    arrival: "2027-02-02",
    departure: "2027-02-03",
    guests: 1,
  });
});
