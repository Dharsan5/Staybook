import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { connectionOptions } from "./database.mjs";

// Keep the original schema as the immutable first migration.
const files = [
  "schema.sql",
  "migrations/002_owner_guard.sql",
  "migrations/003_nightly.sql",
  "migrations/004_checkout.sql",
  "migrations/005_feedback.sql",
  "migrations/006_account_security.sql",
  "migrations/007_gallery.sql",
  "migrations/008_support.sql",
  "migrations/009_calendar.sql",
  "migrations/010_operations.sql",
];
export async function migrate(client) {
  const applied = [];
  const run = (sql) => (client.exec ? client.exec(sql) : client.query(sql));
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(738291641)");
    await run(`
   CREATE SCHEMA IF NOT EXISTS staybook_meta;
   REVOKE ALL ON SCHEMA staybook_meta FROM PUBLIC;
   CREATE TABLE IF NOT EXISTS staybook_meta.migrations(
    version integer PRIMARY KEY, name text NOT NULL, checksum text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
   );
  `);
    const history = (
      await client.query(
        "SELECT version,name,checksum FROM staybook_meta.migrations ORDER BY version",
      )
    ).rows;
    if (history.length > files.length)
      throw Error("Unknown newer database version");
    for (const [i, name] of files.entries()) {
      const sql = readFileSync(new URL(name, import.meta.url), "utf8")
        .replaceAll("\r\n", "\n")
        .replace(/^-- @include ([a-z]+\.sql)$/gm, (_, file) =>
          readFileSync(
            new URL("migrations/" + file, import.meta.url),
            "utf8",
          ).replaceAll("\r\n", "\n"),
        );
      const checksum = createHash("sha256").update(sql).digest("hex");
      const prior = history[i];
      if (prior) {
        if (
          prior.version !== i + 1 ||
          prior.name !== name ||
          prior.checksum !== checksum
        )
          throw Error("Migration history mismatch at version " + (i + 1));
        continue;
      }
      await run(sql);
      await client.query(
        "INSERT INTO staybook_meta.migrations(version,name,checksum) VALUES ($1,$2,$3)",
        [i + 1, name, checksum],
      );
      applied.push(name);
    }
    await client.query("COMMIT");
    return applied;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

if (import.meta.main) {
  const url = process.env.STAYBOOK_MIGRATION_URL;
  if (!url)
    throw Error(
      "Set a dedicated STAYBOOK_MIGRATION_URL. No database was changed.",
    );
  const { Client } = await import("pg");
  const client = new Client(connectionOptions(url));
  try {
    await client.connect();
    console.log("Applied migrations", await migrate(client));
  } finally {
    await client.end();
  }
}
