import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { bookingId } from "./operations.ts";
import { fields, requireThat, RequestError, today } from "./stay.ts";

function validSignature(bytes, signature, key) {
  if (typeof signature !== "string" || !/^[0-9a-f]{64}$/.test(signature))
    return false;
  const expected = createHmac("sha256", key).update(bytes).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

function verifyAmount(payment, amount) {
  requireThat(
    payment.currency === "INR" && payment.amount === Number(amount),
    409,
    "Payment amount mismatch",
  );
}

export function sandbox(repo, env, transport = fetch, clock = Date.now) {
  const {
    RAZORPAY_KEY_ID: key,
    RAZORPAY_KEY_SECRET: secret,
    RAZORPAY_WEBHOOK_SECRET: hook,
  } = env;
  if (
    env.STAYBOOK_ENV !== "test" ||
    !/^rzp_test_[A-Za-z0-9]+$/.test(key) ||
    !secret ||
    !hook
  )
    return null;
  async function gateway(path, body) {
    try {
      const response = await transport("https://api.razorpay.com/v1/" + path, {
        method: body ? "POST" : "GET",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization:
            "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (response.ok) return await response.json();
    } catch {
      throw new RequestError(503, "Payment status unknown. Check Trips.");
    }
    throw new RequestError(503, "Gateway unavailable. Check Trips.");
  }
  async function order(user, b) {
    fields(b, "id");
    requireThat(typeof b.id === "string");
    const row = await repo.transaction(async (q) => {
      const [stay] = await q(
        "UPDATE bookings SET status=status WHERE id=? AND guest=? RETURNING *",
        b.id,
        user,
      );
      requireThat(stay, 404, "Booking not found");
      requireThat(
        stay.status === "held" &&
          Number(stay.expires) > clock() &&
          stay.arrival >= today(clock()),
        409,
        "Hold expired",
      );
      const [existing] = await q(
        "SELECT * FROM checkout_orders WHERE booking=?",
        b.id,
      );
      if (existing) {
        requireThat(
          existing.provider_id,
          409,
          "Order pending reconciliation. Do not retry payment.",
        );
        return existing;
      }
      // Claim once. An ambiguous gateway timeout must never create a second order.
      await q(
        "INSERT INTO checkout_orders(booking,amount,created) VALUES(?,?,?)",
        b.id,
        stay.payable,
        clock(),
      );
      return { amount: stay.payable };
    });
    const amount = Number(row.amount);
    if (row.provider_id) return { order: row.provider_id, key, amount };
    const result = await gateway("orders", {
      receipt: b.id,
      currency: "INR",
      amount,
    });
    verifyAmount(result, amount);
    requireThat(
      /^order_[a-zA-Z0-9]+$/.test(result.id) && result.receipt === b.id,
      409,
      "Order mismatch",
    );
    await repo.transaction((q) =>
      q(
        "UPDATE checkout_orders SET provider_id=? WHERE booking=?",
        result.id,
        b.id,
      ),
    );
    return { key, amount, order: result.id };
  }
  async function record(payment) {
    requireThat(
      typeof payment?.order_id === "string" &&
        /^pay_[a-zA-Z0-9]+$/.test(payment.id),
    );
    return repo.transaction(async (q) => {
      const [order] = await q(
        "SELECT * FROM checkout_orders WHERE provider_id=?",
        payment.order_id,
      );
      requireThat(order, 409, "Order not available");
      verifyAmount(payment, order.amount);
      const [stay] = await q(
        "UPDATE bookings SET status=status WHERE id=? RETURNING *",
        order.booking,
      );
      verifyAmount(payment, stay.payable);
      const [prior] = await q(
        "SELECT * FROM captures WHERE payment=?",
        payment.id,
      );
      requireThat(
        !prior || prior.booking === stay.id,
        409,
        "Payment already used",
      );
      const now = clock();
      if (
        payment.status === "refunded" &&
        payment.amount_refunded === payment.amount
      ) {
        requireThat(prior && prior.state !== "captured", 409, "Review refund");
        const changed = await q(
          "UPDATE captures SET state='refunded' WHERE payment=? AND state='refund_due' RETURNING booking",
          payment.id,
        );
        if (changed.length)
          await q(
            "INSERT INTO activity VALUES(?,?,?,?,?)",
            randomUUID(),
            "gateway",
            "refunded",
            stay.id,
            now,
          );
        return { state: "refunded" };
      }
      requireThat(
        payment.status === "captured" && payment.captured === true,
        409,
        "Payment not yet captured",
      );
      if (prior) return { state: prior.state };
      const eligible =
        stay.status === "held" &&
        Number(stay.expires) > now &&
        stay.arrival >= today(now);
      const state = eligible ? "captured" : "refund_due";
      if (eligible)
        await q("UPDATE bookings SET status='confirmed' WHERE id=?", stay.id);
      await q(
        "INSERT INTO captures VALUES(?,?,?,?)",
        payment.id,
        stay.id,
        state,
        now,
      );
      await q(
        "INSERT INTO activity VALUES(?,?,?,?,?)",
        randomUUID(),
        "gateway",
        state,
        stay.id,
        now,
      );
      return { state };
    });
  }
  async function verify(user, b) {
    fields(b, "id payment signature");
    requireThat(
      typeof b.id === "string" &&
        typeof b.payment === "string" &&
        /^pay_[a-zA-Z0-9]+$/.test(b.payment),
    );
    const [row] = await repo.transaction((q) =>
      q(
        "SELECT provider_id FROM checkout_orders o JOIN bookings b ON b.id=o.booking WHERE b.id=? AND b.guest=?",
        b.id,
        user,
      ),
    );
    requireThat(
      row?.provider_id &&
        validSignature(row.provider_id + "|" + b.payment, b.signature, secret),
      403,
      "Invalid payment signature",
    );
    const result = await gateway("payments/" + b.payment);
    requireThat(
      result.id === b.payment && result.order_id === row.provider_id,
      409,
      "Order mismatch",
    );
    return record(result);
  }
  async function webhook(bytes, signature) {
    requireThat(validSignature(bytes, signature, hook), 403, "Invalid webhook");
    let body;
    try {
      body = JSON.parse(bytes.toString());
    } catch {
      throw new RequestError(400, "Malformed event");
    }
    if (!["payment.captured", "refund.processed"].includes(body?.event))
      return { ignored: true };
    const id =
      body.event === "payment.captured"
        ? body.payload?.payment?.entity?.id
        : body.payload?.refund?.entity?.payment_id;
    requireThat(typeof id === "string" && /^pay_[a-zA-Z0-9]+$/.test(id));
    const result = await gateway("payments/" + id);
    requireThat(result.id === id, 409, "Payment mismatch");
    return record(result);
  }
  async function inspect(id, operator) {
    const started = clock();
    const claim = await repo.transaction(async (q) => {
      const [order] = await q(
        "SELECT provider_id FROM checkout_orders WHERE booking=?",
        id,
      );
      requireThat(order, 404, "No checkout for this reservation");
      requireThat(
        /^order_[a-zA-Z0-9]+$/.test(order.provider_id),
        409,
        "Order reference missing. Review the test gateway.",
      );
      // Atomically claim the lookup. A crash leaves a bounded retry delay.
      const [check] = await q(
        `INSERT INTO checkout_checks(booking,checked,due,failures) VALUES(?,?,?,0)
        ON CONFLICT(booking) DO UPDATE SET checked=excluded.checked,due=excluded.due
        WHERE ${operator ? "checkout_checks.checked<=?" : "checkout_checks.due<=? AND checkout_checks.failures<5"}
        RETURNING failures`,
        id,
        started,
        started + 120000,
        operator ? started - 15000 : started,
      );
      if (!check) return null;
      if (operator)
        await q(
          "INSERT INTO activity VALUES(?,?,?,?,?)",
          randomUUID(),
          operator,
          "payment_checked",
          id,
          started,
        );
      return { ...order, ...check };
    });
    if (!claim) {
      if (operator)
        throw new RequestError(
          409,
          "Check already requested. Wait before retrying.",
        );
      return false;
    }
    let failures = Math.min(5, claim.failures + 1);
    try {
      const data = await gateway("orders/" + claim.provider_id + "/payments");
      requireThat(Array.isArray(data?.items), 503, "Cannot verify this order");
      const payments = data.items;
      for (const p of payments) {
        requireThat(p?.order_id === claim.provider_id, 409, "Order mismatch");
        if (p.status === "captured" || p.status === "refunded") await record(p);
      }
      failures = 0;
      return true;
    } finally {
      const wait =
        failures === 0
          ? 120000
          : Math.min(1800000, 120000 * 2 ** (failures - 1));
      await repo.transaction((q) =>
        q(
          "UPDATE checkout_checks SET failures=?,due=? WHERE booking=? AND checked=?",
          failures,
          clock() + wait,
          id,
          started,
        ),
      );
    }
  }

  async function recheck(operator, b) {
    requireThat(operator, 403);
    fields(b, "id");
    const id = bookingId(b.id);
    await inspect(id, operator);
    return { checked: true };
  }

  async function reconcile() {
    const now = clock();
    const rows = await repo.transaction((q) =>
      q(
        `SELECT o.booking FROM checkout_orders o
      LEFT JOIN checkout_checks x ON x.booking=o.booking
      WHERE o.provider_id IS NOT NULL AND (x.booking IS NULL OR (x.due<=? AND x.failures<5))
      AND ((o.created>? AND NOT EXISTS (SELECT 1 FROM captures c WHERE c.booking=o.booking))
        OR EXISTS (SELECT 1 FROM captures c WHERE c.booking=o.booking AND c.state='refund_due' AND c.happened>?))
      ORDER BY COALESCE(x.due,o.created),o.booking LIMIT 10`,
        now,
        now - 3600000,
        now - 7 * 86400000,
      ),
    );
    let failed = 0,
      checked = 0;
    for (const row of rows) {
      try {
        if (await inspect(row.booking)) checked++;
      } catch {
        failed++;
      }
    }
    return { checked, failed };
  }
  return { order, verify, webhook, reconcile, recheck };
}
