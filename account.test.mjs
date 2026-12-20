import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { randomBytes } from "node:crypto";
import { auth, code, provision, random } from "./backend/auth.mjs";
import { database, repository, postgres } from "./backend/database.mjs";
import { migrate } from "./backend/migrate.mjs";
import { adminId } from "./backend/gateway.mjs";

const secret = () => randomBytes(32).toString("hex");
async function check(repo) {
  let time = Date.UTC(2026, 11, 20, 12);
  const advance = () => {
    time += 30000;
  };
  const user = "securitytest",
    password = random(),
    replacement = random();
  await provision(repo, user, password);
  await repo.change(user, 0, { action: "room", room: "A", count: "3" });
  const initial = await repo.read(user);
  const row = await repo.account(user),
    seed = repo.seed(row);
  const otp = () => code(seed, Math.floor(time / 30000));
  const a = auth(repo, () => time),
    b = auth(repo, () => time);
  const login = (session, pwd = password) =>
    session.login("local", { user, password: pwd, otp: otp() });
  const first = await login(a);
  assert.equal(await a.identify(first), user);
  assert.equal(await a.issue(user, { password, otp: otp() }), null);
  advance();
  const second = await login(b);
  await a.revoke(user);
  assert.equal(await a.identify(first), null);
  assert.equal(await b.identify(second), null);
  advance();
  const active = await login(a);
  advance();
  const issued = await a.issue(user, { password, otp: otp() });
  const reset = (recovery) =>
    b.reset({ user, password: replacement, recovery, otp: otp() });
  assert.equal(await reset(issued.recovery), false);
  advance();
  assert.equal(await reset(random()), false);
  assert.equal(await a.identify(active), user);
  assert.equal(await reset(issued.recovery), true);
  assert.equal(await a.identify(active), null);
  assert.notEqual(adminId(row), adminId(await repo.account(user)));
  advance();
  assert.equal(await reset(issued.recovery), false);
  assert.equal(await login(b), null);
  assert.ok(await login(b, replacement));
  assert.deepEqual(await repo.read(user), initial);
  advance();
  const expiring = await a.issue(user, { password: replacement, otp: otp() });
  time = expiring.expires;
  assert.equal(await reset(expiring.recovery), false);
}

test("SQLite reset, single use, expiry, data retention and remote session revocation", async (t) => {
  const repo = await database({ STAYBOOK_KEY: secret() }, ":memory:");
  t.after(() => repo.close());
  await check(repo);
});
test("PostgreSQL recovery with forced account RLS", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await migrate(db);
  const pool = {
    connect: async () => ({
      query: (...args) => db.query(...args),
      release() {},
    }),
  };
  await check(repository(postgres(pool, secret())));
});
