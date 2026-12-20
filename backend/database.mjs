import { store } from "./store.mjs";
import { postgres } from "./postgres.mjs";
import { apply } from "../web/model.mjs";

export { postgres };

// The application awaits all storage operations except local seed decryption.
// Both adapters run a synchronous domain mutation inside a locked write.
export function repository(adapter) {
  return Object.freeze({
    privateText: adapter.privateText,
    transaction: adapter.transaction,
    issueRecovery: adapter.issueRecovery,
    revokeSessions: adapter.revokeSessions,
    resetPassword: adapter.resetPassword,
    async add(...args) {
      await adapter.add(...args);
    },
    async account(user) {
      return adapter.account(user);
    },
    seed(row) {
      return adapter.seed(row);
    },
    async consume(user, step) {
      return adapter.consume(user, step);
    },
    async read(user) {
      return adapter.read(user);
    },
    async update(user, mutate) {
      return adapter.update(user, mutate);
    },
    async change(user, revision, command) {
      return adapter.update(user, (data) => {
        if (data.revision !== revision) throw Error("Refresh required");
        apply(data, command);
      });
    },
    async close() {
      await adapter.close();
    },
  });
}

export function connectionOptions(value) {
  const url = new URL(value);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.hostname ||
    url.search ||
    url.hash
  )
    throw Error("Invalid database URL");
  return {
    connectionString: url.href,
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 5000,
  };
}

export async function database(
  env = process.env,
  sqliteFile = "private/stay.db",
) {
  const secret = env.STAYBOOK_KEY;
  if (!env.STAYBOOK_DATABASE_URL) return repository(store(sqliteFile, secret));
  const options = connectionOptions(env.STAYBOOK_DATABASE_URL);
  const { Pool } = await import("pg");
  return repository(postgres(new Pool({ ...options, max: 3 }), secret));
}
