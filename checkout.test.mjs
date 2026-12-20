import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
import { database } from "./backend/database.mjs";
import { nightly } from "./backend/nightly.mjs";
import { sandbox } from "./backend/checkout.mjs";

test("sandbox orders, signatures, duplicate and delayed captures, refund state and outages", async (t) => {
  const repo = await database(
    { STAYBOOK_KEY: randomBytes(32).toString("hex") },
    ":memory:",
  );
  t.after(() => repo.close());
  let now = Date.parse("2027-04-10");
  const clock = () => now;
  const call = (user, action, body) =>
    nightly(repo, user, action, body, { admin: "ops" }, clock);
  const { id } = await call("owner", "submit", {
    title: "Lake",
    city: "Pune",
    room: "Birch",
    photo: "",
    amenities: "WiFi",
    rate: 13000,
    capacity: 1,
  });
  await call("ops", "moderate", { id, state: "published" });
  const hold = () =>
    call("visitor", "hold", {
      id,
      arrival: "2027-04-13",
      departure: "2027-04-14",
      guests: 1,
      rate: 13000,
      request: randomUUID(),
    });
  const env = {
    STAYBOOK_ENV: "test",
    RAZORPAY_KEY_ID: "rzp_test_local",
    RAZORPAY_KEY_SECRET: randomUUID(),
    RAZORPAY_WEBHOOK_SECRET: randomUUID(),
  };
  let calls = 0,
    outage = false;
  const payment = {
    id: "pay_one",
    order_id: "order_1",
    amount: 13000,
    currency: "INR",
    status: "captured",
    captured: true,
  };
  const gateway = sandbox(
    repo,
    env,
    async (url, options) => {
      if (outage) throw Error("unavailable");
      if (url.endsWith("/orders"))
        return Response.json({
          ...JSON.parse(options.body),
          id: "order_" + ++calls,
        });
      if (url.endsWith("/payments")) return Response.json({ items: [payment] });
      return Response.json(payment);
    },
    clock,
  );
  assert.equal(sandbox(repo, { ...env, STAYBOOK_ENV: "production" }), null);
  assert.equal(
    sandbox(repo, { ...env, RAZORPAY_KEY_ID: "rzp_live_disabled" }),
    null,
  );
  const ref = { id: (await hold()).id };
  await assert.rejects(gateway.order("owner", ref), { status: 404 });
  await gateway.order("visitor", ref);
  await gateway.order("visitor", ref);
  assert.equal(calls, 1);
  await assert.rejects(call("visitor", "confirm", ref), { status: 409 });
  const signature = (key, data) =>
    createHmac("sha256", key).update(data).digest("hex");
  const body = {
    ...ref,
    payment: payment.id,
    signature: signature(env.RAZORPAY_KEY_SECRET, "order_1|pay_one"),
  };
  await assert.rejects(
    gateway.verify("visitor", { ...body, signature: "bad" }),
    { status: 403 },
  );
  payment.amount = 1;
  await assert.rejects(gateway.verify("visitor", body), { status: 409 });
  payment.amount = 13000;
  const event = Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: payment.id } } },
    }),
  );
  const signed = signature(env.RAZORPAY_WEBHOOK_SECRET, event);
  await assert.rejects(gateway.webhook(event, "bad"), { status: 403 });
  assert.equal((await gateway.verify("visitor", body)).state, "captured");
  for (let i = 0; i < 2; i++)
    assert.equal((await gateway.webhook(event, signed)).state, "captured");
  const revenue = (await call("owner", "mine", {})).summary;
  assert.equal(revenue.sandbox, 13000);
  assert.equal(revenue.atProperty, 0);
  await call("visitor", "cancel", ref);
  assert.equal((await gateway.webhook(event, signed)).state, "refund_due");
  const late = { id: (await hold()).id };
  await gateway.order("visitor", late);
  payment.order_id = "order_2";
  payment.id = "pay_two";
  now += 600001;
  await gateway.reconcile();
  const history = (await call("visitor", "trips", {})).items;
  assert.equal(history.find((r) => r.id === late.id).payment, "refund_due");
  assert.ok(history.every((r) => r.status !== "confirmed"));
  const review = await call("ops", "moderation", {});
  assert.equal(review.summary.refundCount, 2);
  assert.equal(review.summary.gross, 0);
  assert.equal(review.summary.refundDue, 26000);
  assert.equal(review.refunds.length, 2);
  assert.equal((await call("owner", "mine", {})).refunds, undefined);
  assert.equal((await call("visitor", "mine", {})).summary.refundDue, 0);
  payment.status = "refunded";
  payment.amount_refunded = payment.amount;
  const refund = Buffer.from(
    JSON.stringify({
      event: "refund.processed",
      payload: { refund: { entity: { payment_id: payment.id } } },
    }),
  );
  for (let i = 0; i < 2; i++)
    await gateway.webhook(
      refund,
      signature(env.RAZORPAY_WEBHOOK_SECRET, refund),
    );
  assert.equal(
    (await call("visitor", "notifications", {})).items.filter(
      (r) => r.action === "refunded",
    ).length,
    1,
  );
  assert.equal((await call("ops", "moderation", {})).summary.refundCount, 1);
  const lost = { id: (await hold()).id };
  outage = true;
  await assert.rejects(gateway.order("visitor", lost), { status: 503 });
  await assert.rejects(gateway.order("visitor", lost), { status: 409 });
});
