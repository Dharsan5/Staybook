import { today } from "./stay.ts";

type Query = (sql: string, ...args: (string | number)[]) => Promise<unknown[]>;

// No provider calls in a transaction. The activity row is the in-app delivery.
export async function reminders(q: Query, now: number) {
  const first = today(now),
    last = today(now + 86400000);
  for (const column of ["arrival", "departure"] as const) {
    const prefix = column + "_reminder";
    await q(
      `INSERT INTO activity(id,actor,action,subject,happened)
      SELECT ? || b.id,'scheduler',?,b.id,? FROM bookings b
      WHERE b.status='confirmed' AND b.${column} BETWEEN ? AND ?
        AND NOT EXISTS(SELECT 1 FROM activity a WHERE a.id=? || b.id)
      ORDER BY b.${column},b.id LIMIT 100
      ON CONFLICT(id) DO NOTHING`,
      prefix,
      prefix,
      now,
      first,
      last,
      prefix,
    );
  }
}
