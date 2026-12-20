import { fields, integer, requireThat, today } from "./stay.ts";
import { randomUUID } from "node:crypto";

export async function feedback(q, user, action, b, now, admin) {
  if (action === "notifications") {
    fields(b, "");
    // Only include activity for the authenticated party. Never disclose the actor handle.
    const items = await q(
      `SELECT a.action,a.happened,l.title,l.room,
      CASE WHEN a.action='arrival_reminder' THEN b.arrival WHEN a.action='departure_reminder' THEN b.departure END AS scheduled FROM activity a
   LEFT JOIN bookings b ON b.id=a.subject
   JOIN listings l ON l.id=COALESCE(b.listing,a.subject)
   WHERE (l.host=? OR b.guest=?) AND (a.action IN
   ('published','rejected','confirmed','cancelled','captured','refund_due','refunded','invited','rating_published')
   OR (b.status='confirmed' AND ((a.action='arrival_reminder' AND b.arrival>=?) OR
    (a.action='departure_reminder' AND b.departure>=? AND NOT EXISTS (SELECT 1 FROM reviews WHERE booking=b.id)))))
   ORDER BY a.happened DESC,a.id LIMIT 50`,
      user,
      user,
      today(now),
      today(now),
    );
    return { items };
  }
  fields(
    b,
    action === "rate" ? "id stars" : action === "review" ? "id state" : "id",
  );
  requireThat(typeof b.id === "string" && /^[a-f0-9-]{36}$/.test(b.id));
  let result, event;
  if (action === "complete") {
    result = await q(
      `INSERT INTO reviews(booking,state)
   SELECT b.id,'invited' FROM bookings b JOIN listings l ON l.id=b.listing
   WHERE l.host=? AND b.id=? AND b.departure<=? AND b.status='confirmed'
   ON CONFLICT DO NOTHING RETURNING booking`,
      user,
      b.id,
      today(now),
    );
    event = "invited";
  } else if (action === "rate") {
    result = await q(
      `UPDATE reviews SET stars=?,state='pending' WHERE booking=? AND state='invited'
   AND booking IN(SELECT id FROM bookings WHERE id=? AND guest=?) RETURNING booking`,
      integer(b.stars, 1, 5),
      b.id,
      b.id,
      user,
    );
    event = "rated";
  } else {
    requireThat(admin === user, 403);
    requireThat(["published", "rejected"].includes(b.state));
    result = await q(
      `UPDATE reviews SET state=? WHERE booking=? AND state='pending'
   AND booking IN(SELECT b.id FROM bookings b JOIN listings l ON l.id=b.listing
   WHERE b.id=? AND b.guest<>? AND l.host<>?) RETURNING booking`,
      b.state,
      b.id,
      b.id,
      user,
      user,
    );
    event = "rating_" + b.state;
  }
  requireThat(result.length, 409, "This stay is not eligible");
  await q(
    "INSERT INTO activity VALUES(?,?,?,?,?)",
    randomUUID(),
    user,
    event,
    b.id,
    now,
  );
  return { event };
}
