import { pgTransactions } from "./transactions.mjs";
import { privateText, vault } from "./vault.mjs";
import { blank } from "../web/model.mjs";
export function postgres(pool, secret) {
  const { seal, open } = vault(secret);
  async function scoped(user, fn) {
    const client = await pool.connect();
    let discard = false;
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE staybook_runtime");
      await client.query("SELECT set_config('staybook.owner',$1,true)", [user]);
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        discard = true;
      }
      throw error;
    } finally {
      client.release(discard);
    }
  }
  async function snapshot(client, user, lock = false) {
    const result = await client.query(
      "SELECT snapshot FROM staybook.accounts WHERE handle=$1" +
        (lock ? " FOR UPDATE" : ""),
      [user],
    );
    if (!result.rows.length) throw Error("Access denied");
    return open(user + "/snapshot", Buffer.from(result.rows[0].snapshot));
  }
  return {
    privateText:privateText(secret),
    transaction: pgTransactions(scoped),
    add: (user, salt, hash, seed, last = -1) =>
      scoped(user, (c) =>
        c.query(
          "INSERT INTO staybook.accounts(handle,salt,hash,seed,last_step,snapshot) VALUES ($1,$2,$3,$4,$5,$6)",
          [
            user,
            salt,
            hash,
            seal(user + "/seed", seed),
            last,
            seal(user + "/snapshot", blank()),
          ],
        ),
      ),
    account: (user) =>
      scoped(user, async (c) => {
        const row = (
          await c.query(
            "SELECT salt,hash,seed,session_epoch FROM staybook.accounts WHERE handle=$1",
            [user],
          )
        ).rows[0];
        return (
          row && {
            user,
            session_epoch: Number(row.session_epoch),
            salt: row.salt,
            hash: Buffer.from(row.hash),
            seed: Buffer.from(row.seed),
          }
        );
      }),
    issueRecovery: (user, salt, step, digest, until) =>
      scoped(
        user,
        async (c) =>
          (
            await c.query(
              "UPDATE staybook.accounts SET recovery=$4,recovery_until=$5,last_step=$3 WHERE handle=$1 AND salt=$2 AND last_step<$3 RETURNING handle",
              [user, salt, step, digest, until],
            )
          ).rows.length === 1,
      ),
    revokeSessions: (user) =>
      scoped(user, (c) =>
        c.query(
          "UPDATE staybook.accounts SET session_epoch=session_epoch+1 WHERE handle=$1",
          [user],
        ),
      ),
    resetPassword: (user, oldSalt, step, digest, now, salt, hash) =>
      scoped(
        user,
        async (c) =>
          (
            await c.query(
              "UPDATE staybook.accounts SET salt=$6,hash=$7,last_step=$3,session_epoch=session_epoch+1,recovery=NULL,recovery_until=NULL WHERE handle=$1 AND salt=$2 AND last_step<$3 AND recovery=$4 AND recovery_until>$5 RETURNING handle",
              [user, oldSalt, step, digest, now, salt, hash],
            )
          ).rows.length === 1,
      ),
    seed: (r) => open(r.user + "/seed", r.seed),
    consume: (user, n) =>
      scoped(
        user,
        async (c) =>
          (
            await c.query(
              "UPDATE staybook.accounts SET last_step=$2 WHERE handle=$1 AND last_step<$2 RETURNING handle",
              [user, n],
            )
          ).rows.length === 1,
      ),
    read: (user) => scoped(user, (c) => snapshot(c, user)),
    update: (user, mutate) =>
      scoped(user, async (c) => {
        const root = await snapshot(c, user, true);
        if (typeof mutate(root)?.then === "function")
          throw Error("Mutation must be synchronous");
        await c.query(
          "UPDATE staybook.accounts SET snapshot=$2 WHERE handle=$1",
          [user, seal(user + "/snapshot", root)],
        );
        return root;
      }),
    close: () => pool.end(),
  };
}
