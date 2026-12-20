import { fields, integer, requireThat, today } from "./stay.ts";
import { bookingId } from "./operations.ts";

type Query = (
  sql: string,
  ...args: (number | string)[]
) => Promise<Record<string, unknown>[]>;
export async function trips(
  q: Query,
  user: string,
  owner: boolean,
  body: Record<string, unknown>,
  now: number,
) {
  const paged = Object.keys(body).length > 0;
  fields(body, paged ? "filter cursor" : "");
  const filter = paged ? body.filter : "all";
  const limit = paged ? 20 : 100;
  const date = today(now);
  const args: (string | number)[] = [user];
  const where = [owner ? "l.host=?" : "b.guest=?"];
  switch (filter) {
    case "active":
      where.push(
        "((b.status='held' AND b.expires>? AND b.arrival>=?) OR (b.status='confirmed' AND b.departure>=? AND r.booking IS NULL))",
      );
      args.push(now, date, date);
      break;
    case "past":
      where.push(
        "b.status='confirmed' AND (b.departure<? OR r.booking IS NOT NULL)",
      );
      args.push(date);
      break;
    case "cancelled":
      where.push("b.status='cancelled'");
      break;
    case "expired":
      where.push(
        "(b.status='expired' OR (b.status='held' AND (b.expires<=? OR b.arrival<?)))",
      );
      args.push(now, date);
      break;
    default:
      requireThat(filter === "all");
  }
  if (paged && body.cursor !== null) {
    requireThat(typeof body.cursor === "object" && !Array.isArray(body.cursor));
    const c = body.cursor as Record<string, unknown>;
    fields(c, "created id");
    const created = integer(c.created, 0, Number.MAX_SAFE_INTEGER);
    where.push("(b.created<? OR (b.created=? AND b.id<?))");
    args.push(created, created, bookingId(c.id));
  }
  const rows = await q(
    `SELECT b.id,b.listing,b.arrival,b.departure,b.guests,b.rate,b.nights,b.payable,b.status,b.expires,b.created,
     l.title,l.city,l.room,r.state AS feedback,
     EXISTS(SELECT 1 FROM checkout_orders o WHERE o.booking=b.id) AS checkout,
     (SELECT c.state FROM captures c WHERE c.booking=b.id ORDER BY CASE c.state WHEN 'refund_due' THEN 0 WHEN 'captured' THEN 1 ELSE 2 END LIMIT 1) AS payment
     FROM bookings b JOIN listings l ON l.id=b.listing LEFT JOIN reviews r ON r.booking=b.id
     WHERE ${where.join(" AND ")} ORDER BY b.created DESC,b.id DESC LIMIT ?`,
    ...args,
    limit + 1,
  );
  const items = rows
    .slice(0, limit)
    .map((row) => ({
      ...row,
      id: String(row.id),
      created: Number(row.created),
      expires: Number(row.expires),
      payable: Number(row.payable),
      checkout: Boolean(row.checkout),
      status:
        row.status === "held" &&
        (Number(row.expires) <= now || String(row.arrival) < date)
          ? "expired"
          : row.status,
    }));
  const last = items.at(-1);
  return {
    items,
    serverTime: now,
    more: rows.length > limit,
    next:
      rows.length > limit && last
        ? { created: last.created, id: last.id }
        : null,
  };
}
