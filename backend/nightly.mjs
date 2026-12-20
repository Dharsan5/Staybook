import { trips } from "./trips.ts";
import { approvedPhotos, replaceGallery } from "./gallery.ts";
import { support } from "./support.ts";
import { calendar } from "./calendar.ts";
import { reminders } from "./reminders.ts";
import { bookings, bookingHistory } from "./operations.ts";
import { report } from "./report.ts";
import { searchFilter } from "./search.ts";
import { feedback } from "./feedback.mjs";
import { randomUUID } from "node:crypto";
import {
  fields,
  integer,
  label,
  requireThat,
  stay,
  today,
  RequestError,
} from "./stay.ts";

export const columns = "id,title,city,room,amenities,photo,capacity,rate";
// Fetch images and eligibility in the same SQL snapshot, including under READ COMMITTED.
const pictures = [1, 2, 3]
  .map(
    (n) =>
      `(SELECT url FROM listing_images WHERE listing=listings.id AND position=${n}) AS image${n}`,
  )
  .join(",");
const version =
  "COALESCE((SELECT revision FROM listing_versions WHERE listing=listings.id),'')";
const unpack = ({ image1, image2, image3, ...row }) => ({
  ...row,
  gallery: [image1, image2, image3].filter(Boolean),
});
const uuid = (value) =>
  requireThat(typeof value === "string" && /^[a-f0-9-]{36}$/.test(value));
const amounts = (row) => ({
  ...row,
  payable: Number(row.payable),
  expires: Number(row.expires),
  created: Number(row.created),
});
const audit = (q, user, action, id, time) =>
  q(
    "INSERT INTO activity VALUES(?,?,?,?,?)",
    randomUUID(),
    user,
    action,
    id,
    time,
  );
async function cleanup(q, time) {
  await q(
    "UPDATE bookings SET status='expired' WHERE status='held' AND (expires<=? OR arrival<?)",
    time,
    today(time),
  );
  await q(
    "DELETE FROM occupied WHERE booking IN (SELECT id FROM bookings WHERE status='expired')",
  );
}
export const expire = (repo, time = Date.now()) =>
  repo.transaction((q) => cleanup(q, time));

export async function maintain(repo, now = Date.now()) {
  await expire(repo, now);
  await repo.transaction((q) => reminders(q, now));
}

async function inventory(q, user, action, b, now, config) {
  if (action === "submit") {
    fields(
      b,
      "title city room amenities photo rate capacity" +
        ("gallery" in b ? " gallery" : ""),
    );
    const photos = approvedPhotos(
      b.photo,
      "gallery" in b ? b.gallery : [],
      config.images,
    );
    const id = randomUUID();
    await q(
      "INSERT INTO listings VALUES(?,?,?,?,?,?,?,?,?,'pending')",
      id,
      user,
      label(b.title),
      label(b.city),
      label(b.room, 32),
      label(b.amenities, 160),
      photos[0] ?? "",
      integer(b.capacity, 1, 12),
      integer(b.rate, 100, 100000000),
    );
    if (photos.length > 1) await replaceGallery(q, id, photos);
    await audit(q, user, "submitted", id, now);
    return { id };
  }
  if (action === "mine" || action === "moderation") {
    fields(b, "");
    if (action === "mine")
      return {
        summary: await report(q, user),
        items: (
          await q(
            `SELECT *,${pictures} FROM listings WHERE host=? ORDER BY title LIMIT 100`,
            user,
          )
        ).map(unpack),
      };
    requireThat(config.admin === user, 403);
    return {
      items: (
        await q(
          `SELECT *,${pictures},${version} AS revision FROM listings ORDER BY CASE WHEN state='pending' THEN 0 ELSE 1 END,title LIMIT 100`,
        )
      ).map(unpack),
      summary: await report(q),
      refunds: (
        await q(
          "SELECT c.booking,c.payment,c.happened,b.payable,l.title,l.room FROM captures c JOIN bookings b ON b.id=c.booking JOIN listings l ON l.id=b.listing WHERE c.state='refund_due' ORDER BY c.happened ASC LIMIT 50",
        )
      ).map((r) => ({
        ...r,
        payable: Number(r.payable),
        happened: Number(r.happened),
      })),
      ratings: await q(
        "SELECT r.booking,r.stars,l.title,l.room FROM reviews r JOIN bookings b ON b.id=r.booking JOIN listings l ON l.id=b.listing WHERE r.state='pending' LIMIT 100",
      ),
      events: await q(
        "SELECT action,subject,happened FROM activity ORDER BY happened DESC LIMIT 50",
      ),
    };
  }
  uuid(b.id);
  if (action === "moderate") {
    requireThat(config.admin === user, 403);
    fields(b, "revision" in b ? "id state revision" : "id state");
    const revision = "revision" in b ? b.revision : "";
    if (revision !== "") uuid(revision);
    await q(
      "UPDATE listings SET state=state WHERE id=? AND host<>?",
      b.id,
      user,
    );
    requireThat(["published", "rejected"].includes(b.state));
    const changed = await q(
      `UPDATE listings SET state=? WHERE id=? AND host<>? AND state IN ('pending','published') AND ${version}=? RETURNING id`,
      b.state,
      b.id,
      user,
      revision,
    );
    requireThat(changed.length, 409, "Listing changed or ineligible");
    await audit(q, user, b.state, b.id, now);
    return { state: b.state };
  }
  if (action === "manage") {
    const editing = "photo" in b || "gallery" in b;
    fields(
      b,
      "id rate paused" +
        (editing ? " photo gallery" : "") +
        ("amenities" in b ? " amenities" : ""),
    );
    const photos = editing
      ? approvedPhotos(b.photo, b.gallery, config.images)
      : null;
    requireThat(typeof b.paused === "boolean");
    const state = b.paused ? "paused" : "pending";
    const changed = await q(
      "UPDATE listings SET rate=?,state=? WHERE host=? AND id=? AND state<>'rejected' RETURNING id",
      integer(b.rate, 100, 100000000),
      state,
      user,
      b.id,
    );
    requireThat(changed.length, 403);
    if ("amenities" in b)
      await q(
        "UPDATE listings SET amenities=? WHERE id=?",
        label(b.amenities, 160),
        b.id,
      );
    if (photos) {
      await q("UPDATE listings SET photo=? WHERE id=?", photos[0] ?? "", b.id);
      await replaceGallery(q, b.id, photos);
    }
    await q(
      "INSERT INTO listing_versions VALUES(?,?) ON CONFLICT(listing) DO UPDATE SET revision=excluded.revision",
      b.id,
      randomUUID(),
    );
    await audit(q, user, state, b.id, now);
    return { state };
  }
  throw new RequestError(404, "Unknown action");
}

async function ratings(q, items) {
  if (!items.length) return items;
  const rows = await q(
    `SELECT b.listing,AVG(r.stars) AS average,COUNT(*) AS votes FROM reviews r JOIN bookings b ON b.id=r.booking WHERE r.state='published' AND b.listing IN (${items.map(() => "?").join(",")}) GROUP BY b.listing`,
    ...items.map((l) => l.id),
  );
  const scores = new Map(
    rows.map((r) => [
      r.listing,
      { average: Number(r.average), votes: Number(r.votes) },
    ]),
  );
  return items.map((l) => ({ ...l, ...scores.get(l.id) }));
}
async function browse(q, action, b, user, time) {
  if (action === "search") {
    const { where, order, args, offset } = searchFilter(b, time);
    const items = await q(
      `SELECT ${columns},${pictures} FROM listings WHERE ${where} ORDER BY ${order} LIMIT 21 OFFSET ?`,
      ...args,
      offset,
    );
    const suggestions =
      offset === 0 && b.query.trim()
        ? await q(
            `SELECT DISTINCT city FROM listings WHERE ${where} ORDER BY city LIMIT 4`,
            ...args,
          )
        : [];
    return {
      suggestions: suggestions.map((x) => x.city),
      items: await ratings(q, items.slice(0, 20).map(unpack)),
      more: items.length > 20,
    };
  }
  if (action === "saved") {
    fields(b, "");
    return {
      items: (
        await q(
          `SELECT ${columns},${pictures} FROM listings WHERE state='published' AND id IN (SELECT listing FROM favorites WHERE guest=?) ORDER BY title LIMIT 100`,
          user,
        )
      ).map(unpack),
    };
  }
  if (action === "favorite") {
    fields(b, "id saved");
    uuid(b.id);
    requireThat(typeof b.saved === "boolean");
    if (b.saved)
      await q(
        "INSERT INTO favorites SELECT ?,id FROM listings WHERE id=? AND state='published' ON CONFLICT DO NOTHING",
        user,
        b.id,
      );
    else
      await q("DELETE FROM favorites WHERE guest=? AND listing=?", user, b.id);
    return {};
  }
  return trips(q, user, action === "arrivals", b, time);
}

async function reserve(q, user, action, b, clock) {
  const hold = action === "hold";
  fields(
    b,
    hold
      ? "id arrival departure guests request rate"
      : "id arrival departure guests",
  );
  uuid(b.id);
  if (hold) {
    uuid(b.request);
    await q.lockGuest?.(user);
    // Serialize writers for this unit before rechecking the price and calendar.
    await q("UPDATE listings SET state=state WHERE id=?", b.id);
  }
  const now = clock();
  if (hold) {
    await cleanup(q, now);
    const [prior] = await q(
      "SELECT * FROM bookings WHERE guest=? AND request_id=?",
      user,
      b.request,
    );
    if (prior) {
      requireThat(
        prior.listing === b.id &&
          prior.arrival === b.arrival &&
          prior.departure === b.departure &&
          prior.guests === b.guests &&
          prior.rate === b.rate,
        409,
        "Request already used",
      );
      return amounts(prior);
    }
  }
  const [unit] = await q(
    "SELECT * FROM listings WHERE id=? AND state='published'",
    b.id,
  );
  requireThat(unit, 404, "Room no longer listed");
  const { dates, ...quote } = stay(
    b.arrival,
    b.departure,
    b.guests,
    unit.capacity,
    unit.rate,
    now,
  );
  const taken = await q(
    `SELECT night FROM occupied o JOIN bookings b ON b.id=o.booking
  WHERE o.listing=? AND night>=? AND night<? AND (b.status='confirmed' OR b.expires>?) LIMIT 1`,
    b.id,
    b.arrival,
    b.departure,
    now,
  );
  const closed = await q(
    "SELECT night FROM closed_nights WHERE listing=? AND night>=? AND night<? LIMIT 1",
    b.id,
    b.arrival,
    b.departure,
  );
  requireThat(
    !taken.length && !closed.length,
    409,
    "Those dates are unavailable",
  );
  if (!hold) return quote;
  requireThat(unit.host !== user, 403, "Choose a different property");
  requireThat(
    b.rate === unit.rate,
    409,
    "Price changed. Review the new price.",
  );
  const active = await q(
    "SELECT id FROM bookings WHERE guest=? AND status='held' LIMIT 3",
    user,
  );
  requireThat(
    active.length < 3,
    409,
    "Finish or cancel your open reservations",
  );
  const id = randomUUID();
  const [row] = await q(
    "INSERT INTO bookings VALUES(?,?,?,?,?,?,?,?,?,'held',?,?,?) RETURNING *",
    id,
    b.id,
    user,
    b.arrival,
    b.departure,
    b.guests,
    quote.rate,
    quote.nights,
    quote.payable,
    // A same-day booking cannot be confirmed after Indian midnight.
    Math.min(
      now + 600000,
      Date.parse(b.arrival + "T00:00:00+05:30") + 86400000,
    ),
    now,
    b.request,
  );
  await q(
    "INSERT INTO occupied VALUES " + dates.map(() => "(?,?,?)").join(","),
    ...dates.flatMap((day) => [b.id, day, id]),
  );
  await audit(q, user, "held", id, now);
  return amounts(row);
}

async function transition(q, user, action, b, clock) {
  fields(b, "id");
  uuid(b.id);
  const [row] = await q(
    "UPDATE bookings SET status=status WHERE id=? AND guest=? RETURNING *",
    b.id,
    user,
  );
  requireThat(row, 404, "Booking not found");
  const now = clock(),
    target = action === "confirm" ? "confirmed" : "cancelled";
  if (row.status === target) return amounts(row);
  const held =
    row.status === "held" &&
    Number(row.expires) > now &&
    row.arrival >= today(now);
  requireThat(
    held ||
      (target === "cancelled" &&
        row.status === "confirmed" &&
        row.arrival > today(now)),
    409,
    "Booking can no longer be changed",
  );
  if (target === "confirmed") {
    const orders = await q(
      "SELECT booking FROM checkout_orders WHERE booking=?",
      b.id,
    );
    requireThat(!orders.length, 409, "Check your payment in Trips");
  } else {
    await q(
      "UPDATE captures SET state='refund_due' WHERE booking=? AND state='captured'",
      b.id,
    );
  }
  await q("UPDATE bookings SET status=? WHERE id=?", target, b.id);
  if (target === "cancelled")
    await q("DELETE FROM occupied WHERE booking=?", b.id);
  await audit(q, user, target, b.id, now);
  return amounts({ ...row, status: target });
}

export async function nightly(
  repo,
  user,
  action,
  b,
  config = {},
  clock = Date.now,
) {
  requireThat(
    user || ["search", "quote"].includes(action),
    401,
    "Sign in again",
  );
  try {
    return await repo.transaction((q) => {
      if (action === "bookings")
        return bookings(q, user, config.admin, b, clock());
      if (action === "bookingHistory")
        return bookingHistory(q, user, config.admin, b);
      if (["search", "favorite", "saved", "trips", "arrivals"].includes(action))
        return browse(q, action, b, user, clock());
      if (["hold", "quote"].includes(action))
        return reserve(q, user, action, b, clock);
      if (["cancel", "confirm"].includes(action))
        return transition(q, user, action, b, clock);
      if (["complete", "rate", "review", "notifications"].includes(action))
        return feedback(q, user, action, b, clock(), config.admin);
      if (
        [
          "inbox",
          "contact",
          "profile",
          "withdraw",
          "supportQueue",
          "answer",
        ].includes(action)
      )
        return support(
          q,
          repo.privateText,
          user,
          config.admin,
          action,
          b,
          clock(),
        );
      if (["closures", "block", "unblock"].includes(action))
        return calendar(q, user, b, action, clock);
      return inventory(q, user, action, b, clock(), config);
    });
  } catch (error) {
    if (
      error.code === "23505" ||
      error.errcode === 1555 ||
      error.errcode === 2067
    )
      throw new RequestError(409, "Already reserved or submitted");
    throw error;
  }
}
