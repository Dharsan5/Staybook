import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { database, postgres } from "./backend/database.mjs";
import { migrate } from "./backend/migrate.mjs";
import { nightly, expire, maintain } from "./backend/nightly.mjs";
import { stay } from "./backend/stay.ts";
import { server } from "./server.mjs";
import { limiter } from "./backend/gateway.mjs";
const key = randomBytes(32).toString("hex");
const sql = () => database({ STAYBOOK_KEY: key }, ":memory:");
const listing = {
  title: "Hill House",
  city: "Pune",
  room: "Orchid",
  amenities: "WiFi, Parking",
  photo: "",
  capacity: 2,
  rate: 12345,
};
const search = { query: "pune", guests: 2, page: 0, sort: "price" };

async function contract(repo) {
  let time = Date.parse("2027-02-01T00:00Z");
  const call = (who, action, params = {}) =>
    nightly(
      repo,
      who,
      action,
      params,
      { admin: "ops", images: "https://img.example" },
      () => time,
    );
  await call("alice", "profile", { nickname: "Asha" });
  const msg = { topic: "payment", message: "Please review my booking" };
  const ticket = await call("alice", "contact", msg);
  await assert.rejects(call("alice", "contact", msg), { status: 409 });
  assert.equal((await call("alice", "inbox")).nickname, "Asha");
  assert.equal((await call("bob", "inbox")).items.length, 0);
  await assert.rejects(call("bob", "supportQueue"), { status: 403 });
  await assert.rejects(call("bob", "withdraw", ticket), { status: 409 });
  await assert.rejects(
    call("bob", "answer", { ...ticket, message: "Hello!" }),
    { status: 403 },
  );
  const [stored] = await repo.transaction((q) =>
    q("SELECT message FROM support_requests WHERE id=?", ticket.id),
  );
  assert.ok(!stored.message.includes(msg.message));
  assert.equal(
    (await call("ops", "supportQueue")).items[0].message,
    msg.message,
  );
  const reply = { ...ticket, message: "Please see Trips" };
  await call("ops", "answer", reply);
  await assert.rejects(call("ops", "answer", reply), { status: 409 });
  assert.equal((await call("alice", "inbox")).items[0].response, reply.message);
  const deletion = await call("alice", "contact", {
    topic: "deletion",
    message: "Request account deletion",
  });
  await call("ops", "answer", { ...deletion, message: "Review pending" });
  assert.equal((await call("ops", "supportQueue")).pending.length, 1);
  await call("alice", "withdraw", deletion);
  assert.equal((await call("ops", "supportQueue")).pending.length, 0);
  assert.equal((await call("alice", "inbox")).nickname, "Asha");
  await assert.rejects(call(null, "submit", listing), { status: 401 });
  await assert.rejects(
    call("owner", "submit", { ...listing, photo: "http://bad.invalid/a.jpg" }),
    { status: 422 },
  );
  const { id } = await call("owner", "submit", listing);
  assert.equal((await call(null, "search", search)).items.length, 0);
  await assert.rejects(call("owner", "moderate", { id, state: "published" }), {
    status: 403,
  });
  await call("ops", "moderate", { id, state: "published" });
  assert.equal((await call(null, "search", search)).items[0].host, undefined);
  await call("alice", "favorite", { id, saved: true });
  assert.equal((await call("alice", "saved")).items.length, 1);
  assert.equal((await call("bob", "saved")).items.length, 0);
  const dates = {
    id,
    arrival: "2027-02-03",
    departure: "2027-02-05",
    guests: 2,
  };
  const filter = {
    ...search,
    arrival: dates.arrival,
    departure: dates.departure,
    maxRate: 12345,
  };
  const matches = await call(null, "search", filter);
  assert.equal(matches.items.length, 1);
  assert.deepEqual(matches.suggestions, ["Pune"]);
  assert.equal(
    (await call(null, "search", { ...filter, maxRate: 12344 })).items.length,
    0,
  );
  await assert.rejects(
    call(null, "search", { ...search, arrival: dates.arrival }),
    { status: 422 },
  );
  await assert.rejects(call(null, "search", { ...filter, maxRate: 1.1 }), {
    status: 422,
  });
  const closure = { id, arrival: dates.arrival, departure: "2027-02-04" };
  await assert.rejects(call("bob", "block", closure), { status: 404 });
  await call("owner", "block", closure);
  await call("owner", "block", closure);
  assert.deepEqual((await call("owner", "closures", { id })).nights, [
    dates.arrival,
  ]);
  assert.equal((await call(null, "search", filter)).items.length, 0);
  await assert.rejects(call(null, "quote", dates), { status: 409 });
  await assert.rejects(
    call("alice", "hold", {
      ...dates,
      request: randomUUID(),
      rate: listing.rate,
    }),
    { status: 409 },
  );
  await call(null, "quote", { ...dates, arrival: closure.departure });
  await assert.rejects(call("alice", "unblock", closure), { status: 404 });
  await call("owner", "unblock", closure);
  const quote = await call(null, "quote", dates);
  assert.equal(quote.payable, 24690);
  const hold = { ...dates, request: randomUUID(), rate: quote.rate };
  await assert.rejects(call("alice", "hold", { ...hold, rate: 1 }), {
    status: 409,
  });
  const results = await Promise.allSettled(
    ["alice", "bob"].map((user) => call(user, "hold", hold)),
  );
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await call(null, "search", filter)).items.length, 0);
  await assert.rejects(call("owner", "block", closure), { status: 409 });
  const winner = results[0].status === "fulfilled" ? "alice" : "bob";
  const loser = winner === "alice" ? "bob" : "alice";
  const result = await call(winner, "hold", hold);
  assert.equal(
    result.id,
    results.find((x) => x.status === "fulfilled").value.id,
  );
  const ref = { id: result.id };
  await assert.rejects(call(loser, "confirm", ref), { status: 404 });
  await assert.rejects(call(winner, "hold", { ...hold, guests: 1 }), {
    status: 409,
  });
  await assert.rejects(
    call(loser, "quote", { ...dates, arrival: "2027-02-04" }),
    { status: 409 },
  );
  await call(null, "quote", {
    ...dates,
    arrival: "2027-02-05",
    departure: "2027-02-06",
  });
  time += 600001;
  await assert.rejects(call(winner, "confirm", ref), { status: 409 });
  assert.equal((await call(null, "search", filter)).items.length, 1);
  const getTrips = (who, filter, cursor = null) =>
    call(who, "trips", { filter, cursor });
  assert.equal((await getTrips(winner, "expired")).items[0].id, result.id);
  assert.equal((await getTrips(loser, "expired")).items.length, 0);
  await assert.rejects(getTrips(winner, "past", { id: "bad", created: 100 }), {
    status: 422,
  });
  const lookup = {
    query: "pune",
    status: "expired",
    payment: "all",
    night: dates.arrival,
    cursor: null,
  };
  const found = (await call("ops", "bookings", lookup)).items;
  assert.equal(found.length, 1);
  assert.equal(found[0].id, result.id);
  assert.equal(found[0].payable, 24690);
  assert.equal(
    (await call("ops", "bookingHistory", ref)).events[0].action,
    "held",
  );
  await assert.rejects(call(winner, "bookingHistory", ref), { status: 403 });
  await expire(repo, time);
  assert.equal((await call(winner, "trips")).items[0].status, "expired");
  const next = { id: (await call(loser, "hold", hold)).id };
  for (let i = 0; i < 2; i++)
    assert.equal((await call(loser, "confirm", next)).status, "confirmed");
  assert.equal((await call("owner", "arrivals")).items.length, 2);
  assert.deepEqual((await call("owner", "mine")).summary, {
    confirmed: 1,
    gross: 24690,
    atProperty: 24690,
    sandbox: 0,
    refundDue: 0,
    refundCount: 0,
  });
  assert.equal((await call("outsider", "mine")).summary.gross, 0);
  await assert.rejects(call(winner, "cancel", next), { status: 404 });
  time += 86400000;
  await maintain(repo, time);
  await maintain(repo, time);
  assert.equal((await getTrips(loser, "active")).items[0].id, next.id);
  const arrivalFeed = async (user) =>
    (await call(user, "notifications")).items.filter(
      (r) => r.action === "arrival_reminder",
    );
  assert.equal((await arrivalFeed(loser)).length, 1);
  assert.equal((await arrivalFeed("owner"))[0].scheduled, dates.arrival);
  assert.equal((await arrivalFeed("outside")).length, 0);
  await call(loser, "cancel", next);
  assert.equal((await getTrips(loser, "cancelled")).items[0].id, next.id);
  assert.equal((await arrivalFeed(loser)).length, 0);
  await call(winner, "quote", dates);
  const completed = {
    id: (await call(winner, "hold", { ...hold, request: randomUUID() })).id,
  };
  await call(winner, "confirm", completed);
  await assert.rejects(call("owner", "complete", completed), { status: 409 });
  time += 86400000 * 2;
  await maintain(repo, time);
  assert.equal(
    (await call(winner, "notifications")).items.find(
      (r) => r.action === "departure_reminder",
    ).scheduled,
    dates.departure,
  );
  time += 86400000 * 4;
  await assert.rejects(call(loser, "complete", completed), { status: 409 });
  await call("owner", "complete", completed);
  assert.equal((await getTrips(winner, "past")).items[0].id, completed.id);
  assert.equal(
    (await call("owner", "arrivals", { filter: "past", cursor: null })).items[0]
      .id,
    completed.id,
  );
  const rating = { ...completed, stars: 4 };
  await assert.rejects(call(loser, "rate", rating), { status: 409 });
  await call(winner, "rate", rating);
  await assert.rejects(call(winner, "rate", rating), { status: 409 });
  assert.equal((await call(null, "search", search)).items[0].votes, undefined);
  await call("ops", "review", { ...completed, state: "published" });
  assert.equal((await call(null, "search", search)).items[0].average, 4);
  assert.equal((await call("outsider", "notifications")).items.length, 0);
  assert.ok(
    (await call(winner, "notifications")).items.some(
      (x) => x.action === "rating_published",
    ),
  );
  await call("owner", "manage", { id, paused: true, rate: 23456 });
  await assert.rejects(call(winner, "quote", dates), { status: 404 });
  const photos = {
    photo: "https://img.example/a.jpg",
    gallery: ["https://img.example/b.webp", "https://img.example/c.jpg"],
  };
  const edit = { id, paused: false, rate: 23456, ...photos };
  for (const gallery of [
    null,
    [photos.photo],
    ["https://img.example.evil/a.jpg"],
    ["https://img.example/a.jpg?x=1"],
    Array(4).fill(photos.photo),
  ]) {
    await assert.rejects(call("owner", "manage", { ...edit, gallery }), {
      status: 422,
    });
  }
  await assert.rejects(call("eve", "manage", edit), { status: 403 });
  await call("owner", "manage", edit);
  const old = (await call("ops", "moderation")).items[0];
  assert.deepEqual(old.gallery, photos.gallery);
  await call("owner", "manage", { ...edit, gallery: photos.gallery.slice(1) });
  await assert.rejects(
    call("ops", "moderate", { id, state: "published", revision: old.revision }),
    { status: 409 },
  );
  assert.equal((await call(null, "search", search)).items.length, 0);
  const current = (await call("ops", "moderation")).items[0];
  await call("ops", "moderate", {
    id,
    state: "published",
    revision: current.revision,
  });
  assert.deepEqual(
    (await call(null, "search", search)).items[0].gallery,
    photos.gallery.slice(1),
  );
  assert.deepEqual(
    (await call("alice", "saved")).items[0].gallery,
    photos.gallery.slice(1),
  );
}

test("Indian dates reject impossible ranges and excessive occupancy", () => {
  for (const d of ["2027-02-29", "2027-02-30", "2027-01-31", "2027-03-01"])
    assert.throws(() =>
      stay(d, "2027-03-01", 1, 1, 100, Date.parse("2027-01-31T20:00Z")),
    );
  assert.throws(() => stay("2027-02-02", "2027-02-03", 2, 1, 100, 0));
});
test("SQLite inventory lifecycle and racing holds", async (t) => {
  const repo = await sql();
  t.after(() => repo.close());
  await contract(repo);
});
test("PostgreSQL inventory lifecycle", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await migrate(db);
  let tail = Promise.resolve();
  const pool = {
    connect: async () => {
      const wait = tail;
      let release;
      tail = new Promise((r) => {
        release = r;
      });
      await wait;
      return { query: (...args) => db.query(...args), release };
    },
  };
  await contract(postgres(pool, key));
});
test("API readiness, strict body, session gate and IP throttle", async (t) => {
  const repo = await sql();
  const app = server(repo, "http://localhost", false, {
    STAYBOOK_LIMIT_SEARCH: "2",
  });
  await new Promise((r) => app.listen(0, "127.0.0.1", r));
  t.after(async () => {
    app.close();
    await repo.close();
  });
  const url = "http://127.0.0.1:" + app.address().port;
  const post = async (action, body) => {
    const { request } = await import("node:http");
    return new Promise((resolve, reject) => {
      const req = request(
        url + "/api/v1/" + action,
        {
          method: "POST",
          headers: {
            host: "localhost",
            origin: "http://localhost",
            "content-type": "application/json",
          },
        },
        (res) => {
          res.resume();
          resolve(res);
        },
      );
      req.on("error", reject);
      req.end(JSON.stringify(body));
    });
  };
  assert.equal((await fetch(url + "/ready")).status, 200);
  assert.equal((await post("hold", {})).statusCode, 401);
  assert.equal((await post("search", {})).statusCode, 422);
  assert.equal((await post("search", search)).statusCode, 200);
  const limited = await post("search", search);
  assert.equal(limited.statusCode, 429);
  assert.ok(limited.headers["retry-after"]);
  const throttle = limiter({ STAYBOOK_LIMIT_HOLD: "1" });
  assert.equal(throttle("one", "/api/v1/hold", "alice", 1), 0);
  assert.equal(throttle("two", "/api/v1/hold", "alice", 2), 60);
  assert.equal(throttle("two", "/api/v1/hold", "alice", 60002), 0);
});
