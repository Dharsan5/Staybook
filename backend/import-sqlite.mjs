import { DatabaseSync } from "node:sqlite";
import { connectionOptions } from "./database.mjs";
import { vault } from "./vault.mjs";
import { readWorkspace } from "./store.mjs";

// Offline transfer into a freshly migrated, empty, isolated PostgreSQL destination.
export async function transfer(file, client, secret) {
  const { open, seal } = vault(secret);
  const src = new DatabaseSync(file, { readOnly: true });
  const tables = [
    "listings",
    "listing_images",
    "listing_versions",
    "closed_nights",
    "profiles",
    "support_requests",
    "bookings",
    "occupied",
    "favorites",
    "activity",
    "checkout_orders",
    "checkout_checks",
    "captures",
    "reviews",
  ];
  const counts = {};
  try {
    src.exec("BEGIN");
    if (
      src.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
      src.prepare("PRAGMA foreign_key_check").all().length
    )
      throw Error("Check source integrity");
    await client.query("BEGIN");
    try {
      await client.query("SET LOCAL search_path TO staybook");
      await client.query("SET LOCAL row_security = off");
      await client.query(
        "LOCK TABLE accounts,listings,listing_images,listing_versions,closed_nights,profiles,support_requests,bookings,occupied,favorites,activity,checkout_orders,checkout_checks,captures,reviews IN ACCESS EXCLUSIVE MODE",
      );
      for (const name of ["accounts", ...tables]) {
        if (
          (await client.query("SELECT 1 FROM " + name + " LIMIT 1")).rows.length
        )
          throw Error("Destination must be empty");
        counts[name] = 0;
      }
      for (const row of src
        .prepare("SELECT user,salt,hash,seed,last FROM owners")
        .iterate()) {
        const user = row.user;
        open(user + "/seed", row.seed);
        const data = readWorkspace(src, open, user);
        await client.query(
          "INSERT INTO accounts(handle,salt,hash,seed,last_step,snapshot) VALUES($1,$2,$3,$4,$5,$6)",
          [
            user,
            row.salt,
            Buffer.from(row.hash),
            Buffer.from(row.seed),
            row.last,
            seal(user + "/snapshot", data),
          ],
        );
        counts.accounts++;
      }
      for (const name of tables) {
        if (
          !src
            .prepare(
              "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
            )
            .get(name)
        )
          continue;
        const columns = (
          await client.query("SELECT * FROM " + name + " LIMIT 0")
        ).fields.map((f) => f.name);
        const sql =
          "INSERT INTO " +
          name +
          " VALUES (" +
          columns.map((_, i) => "$" + (i + 1)).join(",") +
          ")";
        for (const row of src.prepare("SELECT * FROM " + name).iterate()) {
          if (Object.keys(row).length !== columns.length)
            throw Error("Unexpected source columns");
          await client.query(
            sql,
            columns.map((key) => row[key]),
          );
          counts[name]++;
        }
      }
      for (const [name, n] of Object.entries(counts)) {
        if (
          Number(
            (await client.query("SELECT count(*) AS n FROM " + name)).rows[0].n,
          ) !== n
        )
          throw Error("Record count mismatch");
      }
      await client.query("COMMIT");
      return counts;
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    }
  } finally {
    src.close();
  }
}
if (import.meta.main) {
  const {
    STAYBOOK_SQLITE_COPY: file,
    STAYBOOK_MIGRATION_URL: url,
    STAYBOOK_KEY: key,
  } = process.env;
  if (!file || !url || process.argv[2] !== "--empty-target")
    throw Error("Specify an offline copy and a new migrated database");
  const { Client } = await import("pg");
  const client = new Client(connectionOptions(url));
  try {
    await client.connect();
    console.log(await transfer(file, client, key));
  } catch {
    console.error(
      "Import failed. Verify the backup, key, source version and empty destination.",
    );
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}
