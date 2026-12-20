import { createHash } from "node:crypto";
import { validUser } from "./auth.mjs";
export const adminId = (row) =>
  createHash("sha256")
    .update(row.user + "/" + row.salt)
    .digest("hex");
export async function operator(repo, user, id) {
  if (!user || !id) return undefined;
  const row = await repo.account(user);
  return row && adminId(row) === id ? user : undefined;
}

export function limiter(env) {
  const buckets = new Map();
  let sweep = 0;
  function hit(key, max, now) {
    const item = buckets.get(key);
    if (!item || item.end <= now) {
      if (buckets.size >= 25000 && !item) return 60;
      buckets.set(key, { count: 1, end: now + 60000 });
      return 0;
    }
    return ++item.count > max ? Math.ceil((item.end - now) / 1000) : 0;
  }
  const limits = {
    login: 20,
    contact: 5,
    profile: 10,
    recovery: 4,
    reset: 4,
    revoke: 4,
    enroll: 8,
    register: 10,
    search: 60,
    hold: 10,
    order: 6,
    recheck: 6,
    bookings: 40,
    verify: 10,
    submit: 10,
    quote: 60,
    general: 180,
  };
  for (const group of Object.keys(limits)) {
    const value = env["STAYBOOK_LIMIT_" + group.toUpperCase()];
    if (value !== undefined) {
      if (!/^[1-9]\d{0,4}$/.test(value)) throw Error("Invalid rate limit");
      limits[group] = Number(value);
    }
  }
  return (ip, route, user, now = Date.now()) => {
    if (now >= sweep) {
      for (const [key, v] of buckets) if (v.end <= now) buckets.delete(key);
      sweep = now + 60000;
    }
    const name = route.split("/").pop();
    const group = Object.hasOwn(limits, name) ? name : "general";
    return (
      hit("all/" + ip, limits.general, now) ||
      (group !== "general" && hit(group + "/ip/" + ip, limits[group], now)) ||
      (validUser(user) &&
        hit(
          group + "/user/" + user,
          group === "login" ? 6 : limits[group],
          now,
        )) ||
      0
    );
  };
}
