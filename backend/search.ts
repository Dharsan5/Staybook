import { fields, integer, requireThat, stay } from "./stay.ts";

export function searchFilter(body: Record<string, unknown>, now: number) {
  const dates = "arrival" in body || "departure" in body;
  const budget = "maxRate" in body;
  fields(
    body,
    "query guests sort page" +
      (dates ? " arrival departure" : "") +
      (budget ? " maxRate" : ""),
  );
  requireThat(
    typeof body.query === "string" &&
      /^[\p{L}\p{M}\p{N} .,&'()-]{0,64}$/u.test(body.query),
  );
  requireThat(body.sort === "name" || body.sort === "price");
  const guests = integer(body.guests, 1, 12);
  const like = "%" + body.query.trim().toLowerCase() + "%";
  const args: unknown[] = [guests, like, like];
  let where =
    "state='published' AND capacity>=? AND (lower(city) LIKE ? OR lower(title) LIKE ?)";
  if (budget) {
    where += " AND rate<=?";
    args.push(integer(body.maxRate, 100, 100000000));
  }
  if (dates) {
    stay(body.arrival, body.departure, guests, 12, 100, now);
    where += ` AND NOT EXISTS (
     SELECT 1 FROM occupied o JOIN bookings b ON b.id=o.booking
     WHERE o.listing=listings.id AND night>=? AND night<? AND
      (b.status='confirmed' OR (b.status='held' AND b.expires>?))
   )`;
    where +=
      " AND NOT EXISTS(SELECT 1 FROM closed_nights c WHERE c.listing=listings.id AND night>=? AND night<?)";
    args.push(body.arrival, body.departure, now, body.arrival, body.departure);
  }
  const order = body.sort === "price" ? "rate,title,id" : "title,id";
  return { where, order, args, offset: integer(body.page, 0, 500) * 20 };
}
