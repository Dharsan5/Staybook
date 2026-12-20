import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { database } from "./backend/database.mjs";
import { provision, code, random } from "./backend/auth.mjs";
import { adminId } from "./backend/gateway.mjs";
import { server } from "./server.mjs";
import { request } from "node:http";

test("HTTP guest and operator journey with real MFA, private responses and logout", async (t) => {
  const repo = await database(
    { STAYBOOK_KEY: randomBytes(32).toString("hex") },
    ":memory:",
  );
  const env = {};
  const serverApp = server(repo, "http://localhost", false, env);
  await new Promise((r) => serverApp.listen(0, "127.0.0.1", r));
  t.after(async () => {
    serverApp.close();
    await repo.close();
  });
  const post = (path, body = {}, token = "", expected = 200) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: "127.0.0.1",
          port: serverApp.address().port,
          path: "/api/" + path,
          method: "POST",
          headers: {
            host: "localhost",
            origin: "http://localhost",
            "content-type": "application/json",
            authorization: "Bearer " + token,
          },
        },
        (res) => {
          let s = "";
          res.on("data", (chunk) => (s += chunk));
          res.on("end", () => {
            if (res.statusCode !== expected)
              return reject(Error(path + " status " + res.statusCode));
            resolve(s ? JSON.parse(s) : {});
          });
        },
      );
      req.on("error", reject);
      req.end(JSON.stringify(body));
    });
  async function login(user) {
    const password = random();
    await provision(repo, user, password);
    const row = await repo.account(user);
    assert.match(row.salt, /^a2id1:/);
    const otp = code(repo.seed(row), Math.floor(Date.now() / 30000));
    return (await post("login", { user, password, otp })).token;
  }
  const ops = await login("operator"),
    host = await login("owner"),
    guest = await login("traveler");
  env.STAYBOOK_ADMIN_ID = adminId(await repo.account("operator"));
  await post("v1/moderation", {}, host, 403);
  const { id } = await post(
    "v1/submit",
    {
      title: "House",
      room: "Hill",
      city: "Delhi",
      rate: 12300,
      capacity: 2,
      amenities: "Wifi",
      photo: "",
    },
    host,
  );
  assert.equal((await post("v1/moderation", {}, ops)).items[0].id, id);
  await post("v1/moderate", { id, state: "published" }, ops);
  const day = (n) =>
    new Date(Date.now() + 86400000 * n).toISOString().slice(0, 10);
  const dates = { id, arrival: day(3), departure: day(5), guests: 2 };
  const { rate } = await post("v1/quote", dates);
  const hold = await post(
    "v1/hold",
    { ...dates, rate, request: randomUUID() },
    guest,
  );
  assert.equal(hold.payable, 24600);
  await post("v1/confirm", { id: hold.id }, host, 404);
  await post("v1/confirm", { id: hold.id }, guest);
  assert.equal(
    (await post("v1/arrivals", {}, host)).items[0].status,
    "confirmed",
  );
  const lookup = {
    query: hold.id,
    status: "confirmed",
    payment: "all",
    night: dates.arrival,
    cursor: null,
  };
  await post("v1/bookings", lookup, "", 401);
  await post("v1/bookings", lookup, host, 403);
  const desk = await post("v1/bookings", lookup, ops);
  assert.equal(desk.items[0].id, hold.id);
  assert.equal(desk.sandbox, false);
  await post("v1/bookingHistory", { id: hold.id }, guest, 403);
  await post("v1/recheck", { id: hold.id }, guest, 403);
  await post("v1/recheck", { id: hold.id }, ops, 404);
  await post("v1/inbox", {}, "", 401);
  await post("v1/supportQueue", {}, host, 403);
  const ticket = await post(
    "v1/contact",
    { topic: "booking", message: "Please check my room" },
    guest,
  );
  assert.equal((await post("v1/supportQueue", {}, ops)).items[0].id, ticket.id);
  await post("v1/answer", { ...ticket, message: "See your Trips page" }, ops);
  assert.equal(
    (await post("v1/inbox", {}, guest)).items[0].response,
    "See your Trips page",
  );
  await post("v1/revoke", {}, host, 204);
  await post("v1/mine", {}, host, 401);
  await post("logout", {}, guest, 204);
  await post("v1/trips", {}, guest, 401);
  const page = await fetch(
    "http://127.0.0.1:" + serverApp.address().port + "/health",
  );
  assert.equal(page.status, 200);
});
