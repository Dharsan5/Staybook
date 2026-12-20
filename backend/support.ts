import { fields, label, requireThat } from "./stay.ts";

type Query = (
  sql: string,
  ...args: (string | number)[]
) => Promise<Record<string, unknown>[]>;
type Vault = {
  encode: (key: string, value: string) => string;
  decode: (key: string, value: string) => string;
};

function message(v: unknown) {
  requireThat(
    typeof v === "string" &&
      v.trim().length >= 5 &&
      v.length <= 400 &&
      !/[\p{Cc}\p{Cf}]/u.test(v.replaceAll("\n", "")),
    422,
    "Use 5–400 characters without control codes",
  );
  return v.trim();
}

export async function support(
  q: Query,
  vault: Vault,
  user: string,
  admin: string | undefined,
  action: string,
  b: Record<string, unknown>,
  now: number,
) {
  const operator = action === "supportQueue" || action === "answer";
  if (operator) requireThat(admin === user, 403);
  if (action === "profile") {
    fields(b, "nickname");
    const name = b.nickname === "" ? "" : label(b.nickname, 40);
    const encrypted = vault.encode("nickname/" + user, name);
    await q(
      "INSERT INTO profiles VALUES(?,?) ON CONFLICT(handle) DO UPDATE SET nickname=excluded.nickname",
      user,
      encrypted,
    );
    return { nickname: name };
  }
  if (action === "inbox" || action === "supportQueue") {
    fields(b, "");
    const rows = await q(
      operator
        ? "SELECT * FROM support_requests WHERE state='open' AND response IS NULL AND handle<>? ORDER BY created LIMIT 50"
        : "SELECT * FROM support_requests WHERE handle=? ORDER BY CASE WHEN state='open' THEN 0 ELSE 1 END,updated DESC LIMIT 50",
      user,
    );
    const items = rows.map((r) => {
      const key = "support/" + r.handle + "/" + r.id + "/" + r.topic;
      return {
        id: r.id,
        topic: r.topic,
        state: r.state,
        created: Number(r.created),
        updated: Number(r.updated),
        ...(operator ? { handle: r.handle } : {}),
        message: vault.decode(key + "/question", String(r.message)),
        response: r.response
          ? vault.decode(key + "/response", String(r.response))
          : null,
      };
    });
    if (operator) {
      const pending = await q(
        "SELECT id,handle,created FROM support_requests WHERE state='open' AND topic='deletion' AND response IS NOT NULL AND handle<>? ORDER BY created LIMIT 50",
        user,
      );
      return { items, pending };
    }
    const [profile] = await q(
      "SELECT nickname FROM profiles WHERE handle=?",
      user,
    );
    return {
      items,
      handle: user,
      nickname: profile
        ? vault.decode("nickname/" + user, String(profile.nickname))
        : "",
    };
  }

  const id = action === "contact" ? crypto.randomUUID() : b.id;
  requireThat(typeof id === "string" && /^[a-f0-9-]{36}$/.test(id));
  if (action === "contact") {
    fields(b, "topic message");
    const topic = b.topic;
    requireThat(
      typeof topic === "string" &&
        ["booking", "payment", "account", "deletion"].includes(topic),
    );
    const text = message(b.message);
    if (topic === "deletion") requireThat(text === "Request account deletion");
    const encrypted = vault.encode(
      "support/" + user + "/" + id + "/" + topic + "/question",
      text,
    );
    const result = await q(
      "INSERT INTO support_requests VALUES(?,?,?,?,NULL,'open',?,?) ON CONFLICT DO NOTHING RETURNING id",
      id,
      user,
      topic,
      encrypted,
      now,
      now,
    );
    requireThat(
      result.length,
      409,
      "You already have an open request for this topic",
    );
  } else if (action === "withdraw") {
    fields(b, "id");
    const result = await q(
      "UPDATE support_requests SET state='withdrawn',updated=? WHERE id=? AND handle=? AND state='open' RETURNING id",
      now,
      id,
      user,
    );
    requireThat(result.length, 409, "Request no longer available");
  } else {
    requireThat(action === "answer" && operator, 403);
    fields(b, "id message");
    const [r] = await q(
      "SELECT handle,topic FROM support_requests WHERE id=? AND handle<>? AND state='open'",
      id,
      user,
    );
    requireThat(r, 409, "Request no longer available");
    const encrypted = vault.encode(
      "support/" + r.handle + "/" + id + "/" + r.topic + "/response",
      message(b.message),
    );
    const result = await q(
      "UPDATE support_requests SET response=?,updated=?,state=CASE WHEN topic='deletion' THEN 'open' ELSE 'answered' END WHERE id=? AND state='open' AND response IS NULL RETURNING id",
      encrypted,
      now,
      id,
    );
    requireThat(result.length, 409, "Request no longer available");
  }
  await q(
    "INSERT INTO activity VALUES(?,?,?,?,?)",
    crypto.randomUUID(),
    user,
    "support_" + action,
    id,
    now,
  );
  return { id };
}
