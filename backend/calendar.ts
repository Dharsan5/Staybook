import { fields, requireThat, stay, today } from "./stay.ts";

type Query = (
  sql: string,
  ...args: (string | number)[]
) => Promise<Record<string, unknown>[]>;
export async function calendar(
  q: Query,
  user: string,
  body: Record<string, unknown>,
  action: string,
  clock: () => number,
) {
  fields(body, action === "closures" ? "id" : "id arrival departure");
  const id = body.id;
  requireThat(typeof id === "string" && /^[a-f0-9-]{36}$/.test(id));
  const listing = await q(
    action === "closures"
      ? "SELECT id FROM listings WHERE id=? AND host=?"
      : "UPDATE listings SET state=state WHERE id=? AND host=? AND state<>'rejected' RETURNING id",
    id,
    user,
  );
  requireThat(listing.length, 404, "Room not available");
  const now = clock();
  if (action === "closures") {
    const nights = await q(
      "SELECT night FROM closed_nights WHERE listing=? AND night>=? ORDER BY night LIMIT 395",
      id,
      today(now),
    );
    return { nights: nights.map((n) => n.night) };
  }
  const { dates } = stay(body.arrival, body.departure, 1, 1, 100, now);
  const start = String(body.arrival),
    end = String(body.departure);
  if (action === "block") {
    const overlaps = await q(
      `SELECT night FROM occupied o JOIN bookings b ON o.booking=b.id
      WHERE o.listing=? AND night>=? AND night<? AND (b.status='confirmed' OR (b.status='held' AND b.expires>?)) LIMIT 1`,
      id,
      start,
      end,
      now,
    );
    requireThat(
      !overlaps.length,
      409,
      "An existing stay or hold overlaps these nights",
    );
    await q(
      "INSERT INTO closed_nights VALUES " +
        dates.map(() => "(?,?)").join(",") +
        " ON CONFLICT DO NOTHING",
      ...dates.flatMap((d) => [id, d]),
    );
  } else {
    requireThat(action === "unblock");
    await q(
      "DELETE FROM closed_nights WHERE listing=? AND night>=? AND night<?",
      id,
      start,
      end,
    );
  }
  await q(
    "INSERT INTO activity VALUES(?,?,?,?,?)",
    crypto.randomUUID(),
    user,
    action,
    id,
    now,
  );
  return { arrival: start, departure: end };
}
