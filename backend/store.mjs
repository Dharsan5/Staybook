import { sqliteTransactions } from "./transactions.mjs";
import { DatabaseSync } from "node:sqlite";
import { privateText, vault } from "./vault.mjs";
import { blank, apply } from "../web/model.mjs";
const tables = ["rooms", "people", "payments", "issues", "entries"];
const identity = (table, x) =>
  table === "entries"
    ? x.ref
    : table === "rooms"
      ? x.room
      : table === "payments"
        ? x.id + ":" + x.month
        : x.id;
export function store(file, secret) {
  const { seal, open } = vault(secret);
  const db = new DatabaseSync(file),
    q = (sql) => db.prepare(sql);
  db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS owners(user TEXT PRIMARY KEY,salt TEXT NOT NULL,hash BLOB NOT NULL,seed BLOB NOT NULL,last INTEGER DEFAULT -1,profile BLOB NOT NULL) STRICT;`);
  const columns = new Set(
    q("PRAGMA table_info(owners)")
      .all()
      .map((c) => c.name),
  );
  for (const [name, type] of [
    ["session_epoch", "INTEGER NOT NULL DEFAULT 0"],
    ["recovery", "TEXT"],
    ["recovery_until", "INTEGER"],
  ]) {
    if (!columns.has(name))
      db.exec("ALTER TABLE owners ADD COLUMN " + name + " " + type);
  }
  // Table identifiers always come from the static list above.
  for (const t of tables)
    db.exec(`CREATE TABLE IF NOT EXISTS ${t}(
 owner TEXT REFERENCES owners(user) NOT NULL,id TEXT NOT NULL,data BLOB NOT NULL,
 PRIMARY KEY(owner,id)) STRICT`);
  function profile(user, d) {
    const meta = { ...d };
    for (const t of tables) delete meta[t];
    return seal(user + "/profile", meta);
  }
  function read(user) {
    return readWorkspace(db, open, user);
  }
  return {
    privateText:privateText(secret),
    transaction: sqliteTransactions(db),

    add: (user, salt, hash, seed, last = -1) =>
      q(
        "INSERT INTO owners(user,salt,hash,seed,profile,last) VALUES(?,?,?,?,?,?)",
      ).run(
        user,
        salt,
        hash,
        seal(user + "/seed", seed),
        profile(user, blank()),
        last,
      ),
    account: (user) =>
      q(
        "SELECT user,salt,hash,seed,session_epoch FROM owners WHERE user=?",
      ).get(user),
    issueRecovery: (user, salt, step, digest, until) =>
      q(
        "UPDATE owners SET recovery=?,recovery_until=?,last=? WHERE user=? AND salt=? AND last<?",
      ).run(digest, until, step, user, salt, step).changes === 1,
    revokeSessions: (user) =>
      q("UPDATE owners SET session_epoch=session_epoch+1 WHERE user=?").run(
        user,
      ),
    resetPassword: (user, oldSalt, step, digest, now, salt, hash) =>
      q(
        "UPDATE owners SET salt=?,hash=?,last=?,session_epoch=session_epoch+1,recovery=NULL,recovery_until=NULL WHERE user=? AND salt=? AND last<? AND recovery=? AND recovery_until>?",
      ).run(salt, hash, step, user, oldSalt, step, digest, now).changes === 1,
    seed: (r) => open(r.user + "/seed", r.seed),
    consume: (u, n) =>
      q("UPDATE owners SET last=? WHERE user=? AND last<?").run(n, u, n)
        .changes === 1,
    read,
    change(user, rev, command) {
      return this.update(user, (d) => {
        if (d.revision !== rev) throw Error("Refresh required");
        apply(d, command);
      });
    },
    update(user, mutate) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const d = read(user);
        const before = structuredClone(d);
        if (typeof mutate(d)?.then === "function")
          throw Error("Mutation must be synchronous");
        for (const t of tables) {
          const old = new Map(
            before[t].map((x) => [identity(t, x), JSON.stringify(x)]),
          );
          for (const x of d[t]) {
            const id = identity(t, x);
            if (old.get(id) === JSON.stringify(x)) continue;
            const data = seal(user + "/" + t + "/" + id, x);
            if (old.has(id))
              q(`UPDATE ${t} SET data=? WHERE owner=? AND id=?`).run(
                data,
                user,
                id,
              );
            else q(`INSERT INTO ${t} VALUES(?,?,?)`).run(user, id, data);
          }
        }
        q("UPDATE owners SET profile=? WHERE user=?").run(
          profile(user, d),
          user,
        );
        db.exec("COMMIT");
        return d;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    close: () => db.close(),
  };
}
export function readWorkspace(db, open, user) {
  const row = db.prepare("SELECT profile FROM owners WHERE user=?").get(user);
  if (!row) throw Error("Access denied");
  const d = open(user + "/profile", row.profile);
  for (const t of tables) {
    const order = t === "issues" ? "DESC" : "ASC";
    d[t] = db
      .prepare(`SELECT id,data FROM ${t} WHERE owner=? ORDER BY rowid ${order}`)
      .all(user)
      .map((r) => open(user + "/" + t + "/" + r.id, r.data));
  }
  return d;
}
