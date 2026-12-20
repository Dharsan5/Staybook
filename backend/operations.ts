import { fields, integer, requireThat, today } from "./stay.ts";

type Query = (
  sql: string,
  ...args: (string | number)[]
) => Promise<Record<string, unknown>[]>;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const statuses = ["all", "held", "confirmed", "cancelled", "expired"];
const payments = [
  "all",
  "property",
  "pending",
  "unknown",
  "captured",
  "refund_due",
  "refunded",
  "failed",
];

export function bookingId(input: unknown): string {
  requireThat(typeof input === "string" && uuid.test(input));
  return input;
}

export async function bookings(
  q: Query,
  user: string,
  admin: string | undefined,
  b: Record<string, unknown>,
  now: number,
) {
  requireThat(user === admin, 403);
  fields(b, "query status payment night cursor");
  const { query, status, payment, night, cursor } = b;
  requireThat(
    typeof query === "string" &&
      /^[\p{L}\p{N}\p{M} .,&'()_-]{0,80}$/u.test(query),
  );
  requireThat(typeof status === "string" && statuses.includes(status));
  requireThat(typeof payment === "string" && payments.includes(payment));
  const where: string[] = [],
    args: (number | string)[] = [now, today(now)];
  if (night !== "") {
    requireThat(typeof night === "string" && /^\d{4}-\d{2}-\d{2}$/.test(night));
    const time = Date.parse(night + "T00:00:00Z");
    requireThat(Number.isFinite(time) && today(time) === night);
    where.push("b.arrival<=? AND b.departure>?");
    args.push(night, night);
  }
  if (query.trim()) {
    const value = query.trim();
    if (uuid.test(value.toLowerCase())) {
      where.push("b.id=?");
      args.push(value.toLowerCase());
    } else if (/^(pay|order)_[a-zA-Z0-9]+$/.test(value)) {
      where.push(
        "(o.provider_id=? OR EXISTS(SELECT 1 FROM captures c WHERE c.booking=b.id AND c.payment=?))",
      );
      args.push(value, value);
    } else {
      const like = "%" + value.toLowerCase().replaceAll("_", "!_") + "%";
      where.push(
        "(lower(l.title) LIKE ? ESCAPE '!' OR lower(l.room) LIKE ? ESCAPE '!' OR lower(l.city) LIKE ? ESCAPE '!')",
      );
      args.push(like, like, like);
    }
  }
  if (cursor !== null) {
    requireThat(typeof cursor === "object" && !Array.isArray(cursor));
    const c = cursor as Record<string, unknown>;
    fields(c, "created id");
    const created = integer(c.created, 0, Number.MAX_SAFE_INTEGER);
    where.push("(b.created<? OR (b.created=? AND b.id<?))");
    args.push(created, created, bookingId(c.id));
  }
  const filters = [];
  if (status !== "all") {
    filters.push("state=?");
    args.push(status);
  }
  if (payment === "failed")
    filters.push("failures>=5 AND settlement IN ('pending','refund_due')");
  else if (payment !== "all") {
    filters.push("settlement=?");
    args.push(payment);
  }
  // Keep one row per booking even when there are surplus captures.
  const rows = await q(
    `WITH records AS (
    SELECT b.id,b.created,b.arrival,b.departure,b.guests,b.nights,b.rate,b.payable,b.expires,
      CASE WHEN b.status='held' AND (b.expires<=? OR b.arrival<?) THEN 'expired' ELSE b.status END AS state,
      l.title,l.room,l.city,o.provider_id,x.checked,COALESCE(x.failures,0) AS failures,
      CASE WHEN o.booking IS NULL THEN 'property'
           WHEN o.provider_id IS NULL THEN 'unknown'
           WHEN EXISTS(SELECT 1 FROM captures c WHERE c.booking=b.id AND c.state='refund_due') THEN 'refund_due'
           WHEN EXISTS(SELECT 1 FROM captures c WHERE c.booking=b.id AND c.state='captured') THEN 'captured'
           WHEN EXISTS(SELECT 1 FROM captures c WHERE c.booking=b.id AND c.state='refunded') THEN 'refunded'
           ELSE 'pending' END AS settlement
    FROM bookings b JOIN listings l ON l.id=b.listing
    LEFT JOIN checkout_orders o ON o.booking=b.id LEFT JOIN checkout_checks x ON x.booking=b.id
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
  ) SELECT * FROM records ${filters.length ? "WHERE " + filters.join(" AND ") : ""}
  ORDER BY created DESC,id DESC LIMIT 21`,
    ...args,
  );
  const items = rows.slice(0, 20).map((r) => ({
    ...r,
    id: String(r.id),
    created: Number(r.created),
    payable: Number(r.payable),
    expires: Number(r.expires),
    checked: r.checked == null ? null : Number(r.checked),
  }));
  const last = items.at(-1);
  return {
    items,
    next:
      rows.length > 20 && last ? { created: last.created, id: last.id } : null,
  };
}

export async function bookingHistory(
  q: Query,
  user: string,
  admin: string | undefined,
  b: Record<string, unknown>,
) {
  requireThat(user === admin, 403);
  fields(b, "id");
  const id = bookingId(b.id);
  const [row] = await q("SELECT id FROM bookings WHERE id=?", id);
  requireThat(row, 404, "Booking not found");
  const events = await q(
    "SELECT action,happened FROM activity WHERE subject=? ORDER BY happened DESC,id DESC LIMIT 50",
    id,
  );
  const captures = await q(
    "SELECT payment,state,happened FROM captures WHERE booking=? ORDER BY happened DESC,payment LIMIT 50",
    id,
  );
  const format = (entry: Record<string, unknown>) => ({
    ...entry,
    happened: Number(entry.happened),
  });
  return { events: events.map(format), captures: captures.map(format) };
}
