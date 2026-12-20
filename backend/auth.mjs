import {
  randomBytes,
  createHash,
  createHmac,
  argon2,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { challenge, recoveryLifetimeMs } from "./account.ts";
import { promisify } from "node:util";
export const random = () => randomBytes(32).toString("base64url");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const saltV1 = () => "a2id1:" + random();
const derive = (pwd, salt) =>
  salt.startsWith("a2id1:")
    ? promisify(argon2)("argon2id", {
        message: pwd,
        nonce: salt.slice(6),
        parallelism: 1,
        tagLength: 32,
        memory: 65536,
        passes: 3,
      })
    : legacy(pwd, salt);
const legacy = (pwd, salt) =>
  promisify(scrypt)(pwd, salt, 32, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 200 * 1024 ** 2,
  });
export function code(seed, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const b = createHmac("sha1", Buffer.from(seed, "hex"))
    .update(counter)
    .digest();
  return String((b.readUInt32BE(b[19] & 15) & 0x7fffffff) % 1000000).padStart(
    6,
    "0",
  );
}
export function base32(seed) {
  const bits = [...Buffer.from(seed, "hex")]
    .map((n) => n.toString(2).padStart(8, "0"))
    .join("");
  return bits
    .match(/.{5}/g)
    .map((s) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[parseInt(s, 2)])
    .join("");
}
export const validUser = (u) =>
  typeof u === "string" &&
  /^[a-z][a-z0-9_-]{2,31}$/.test(u) &&
  !/(?:\D*\d){12}/.test(u);
export async function provision(repo, user, password) {
  if (
    !validUser(user) ||
    typeof password !== "string" ||
    password.trim().length < 16 ||
    password.length > 128
  )
    throw Error("Use a lowercase handle and 16–128 character passphrase");
  const salt = saltV1(),
    seed = randomBytes(20).toString("hex");
  await repo.add(user, salt, await derive(password, salt), seed);
  return base32(seed);
}
export function auth(repo, clock = Date.now) {
  const sessions = new Map(),
    attempts = new Map();
  const pending = new Map();
  let busy = 0;
  function limit(key, n) {
    const t = clock();
    for (const [k, v] of attempts) if (v.until <= t) attempts.delete(k);
    if (!attempts.has(key)) attempts.set(key, { count: 0, until: t + 600000 });
    return ++attempts.get(key).count > n;
  }
  return {
    enroll(ip) {
      for (const [id, item] of pending)
        if (item.until <= clock()) pending.delete(id);
      if (limit("enroll:" + ip, 10) || pending.size >= 100) return null;
      const id = random(),
        seed = randomBytes(20).toString("hex");
      pending.set(id, { ip, seed, until: clock() + 300000 });
      return { id, secret: base32(seed) };
    },
    async register(ip, { id, user, password, otp }) {
      const item = pending.get(id);
      if (
        !item ||
        item.ip !== ip ||
        item.until < clock() ||
        busy >= 2 ||
        limit("register:" + ip, 12)
      )
        return false;
      if (
        !validUser(user) ||
        typeof password !== "string" ||
        password.trim().length < 16 ||
        password.length > 128 ||
        typeof otp !== "string"
      )
        return false;
      const step = Math.floor(clock() / 30000);
      if (code(item.seed, step) !== otp) return false;
      pending.delete(id);
      busy++;
      try {
        const salt = saltV1();
        await repo.add(
          user,
          salt,
          await derive(password, salt),
          item.seed,
          step,
        );
        return true;
      } catch {
        return false;
      } finally {
        busy--;
      }
    },
    async login(ip, { user, password, otp }) {
      if (
        limit("ip:" + ip, 30) ||
        !validUser(user) ||
        limit("user:" + user, 6) ||
        busy >= 2
      )
        return null;
      if (
        typeof password !== "string" ||
        password.length > 128 ||
        typeof otp !== "string" ||
        !/^\d{6}$/.test(otp)
      )
        return null;
      busy++;
      try {
        const row = await repo.account(user);
        const hash = await derive(password, row?.salt || saltV1());
        if (!row || !timingSafeEqual(row.hash, hash)) return null;
        const now = clock(),
          step = Math.floor(now / 30000);
        const seed = repo.seed(row);
        const match = [step, step - 1, step + 1].find((n) =>
          timingSafeEqual(Buffer.from(code(seed, n)), Buffer.from(otp)),
        );
        if (!match || !(await repo.consume(user, match))) return null;
        const token = random();
        for (const [k, v] of sessions)
          if (v.exp <= now || v.idle <= now) sessions.delete(k);
        sessions.set(digest(token), {
          user,
          epoch: row.session_epoch,
          salt: row.salt,
          exp: now + 8 * 3600000,
          idle: now + 900000,
        });
        return token;
      } finally {
        busy--;
      }
    },
    async issue(user, body) {
      const { password, otp } = challenge(body);
      if (busy >= 2) return null;
      busy++;
      try {
        const row = await repo.account(user);
        if (
          !row ||
          !timingSafeEqual(row.hash, await derive(password, row.salt))
        )
          return null;
        const now = clock(),
          step = Math.floor(now / 30000),
          value = random();
        if (code(repo.seed(row), step) !== otp) return null;
        const expires = now + recoveryLifetimeMs;
        if (
          !(await repo.issueRecovery(
            user,
            row.salt,
            step,
            digest(value),
            expires,
          ))
        )
          return null;
        return { recovery: value, expires };
      } finally {
        busy--;
      }
    },
    async reset(body) {
      const { password, otp } = challenge(body, true);
      const { user, recovery } = body;
      if (!validUser(user) || busy >= 2) return false;
      busy++;
      try {
        const row = await repo.account(user),
          salt = saltV1();
        const hash = await derive(password, salt);
        const now = clock(),
          step = Math.floor(now / 30000);
        if (!row || code(repo.seed(row), step) !== otp) return false;
        return await repo.resetPassword(
          user,
          row.salt,
          step,
          digest(recovery),
          now,
          salt,
          hash,
        );
      } finally {
        busy--;
      }
    },
    async revoke(user) {
      await repo.revokeSessions(user);
      for (const [k, s] of sessions) if (s.user === user) sessions.delete(k);
    },
    async identify(token) {
      const user = this.resolve(token);
      if (!user) return null;
      const row = await repo.account(user);
      const key = digest(token),
        s = sessions.get(key);
      if (!s || !row || row.salt !== s.salt || row.session_epoch !== s.epoch) {
        sessions.delete(key);
        return null;
      }
      return this.resolve(token);
    },
    resolve(token, logout = false) {
      const key = digest(token),
        s = sessions.get(key),
        now = clock();
      if (logout || s?.exp <= now || s?.idle <= now) sessions.delete(key);
      if (!sessions.has(key)) return null;
      s.idle = now + 900000;
      return s.user;
    },
  };
}
