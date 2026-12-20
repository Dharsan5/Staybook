import { readFileSync } from "node:fs";

export function sqliteTransactions(db) {
  for (const name of [
    "nightly",
    "settlements",
    "feedback",
    "gallery",
    "support",
    "calendar",
    "operations",
  ]) {
    db.exec(
      readFileSync(
        new URL("./migrations/" + name + ".sql", import.meta.url),
        "utf8",
      ),
    );
  }
  // Keep asynchronous callers on this connection in a single FIFO.
  let tail = Promise.resolve();
  const query = (sql, ...args) => db.prepare(sql).all(...args);
  return (work) => {
    const next = tail.then(async () => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = await work(query);
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    });
    tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };
}

export function pgTransactions(scoped) {
  return (work) =>
    scoped("", async (client) => {
      await client.query("SET LOCAL search_path TO staybook");
      const query = async (sql, ...args) => {
        let n = 0;
        const result = await client.query(
          sql.replaceAll("?", () => "$" + ++n),
          args,
        );
        return result.rows;
      };
      // Serialize a guest's concurrent holds even when they target different rooms.
      query.lockGuest = (user) =>
        client.query("SELECT pg_advisory_xact_lock(738291642,hashtext($1))", [
          user,
        ]);
      return work(query);
    });
}
