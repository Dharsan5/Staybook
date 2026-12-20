import { integer } from "./stay.ts";

type Query = (
  sql: string,
  ...args: string[]
) => Promise<Record<string, unknown>[]>;
const amount = (value: unknown) =>
  integer(Number(value), 0, Number.MAX_SAFE_INTEGER);

// Aggregate separately so duplicate captures never multiply confirmed room nights.
export async function report(q: Query, host?: string) {
  const source = " FROM bookings b JOIN listings l ON l.id=b.listing ";
  const filter = host === undefined ? "" : " AND l.host=? ";
  const args = host === undefined ? [] : [host, host];
  const [row] = await q(
    `WITH stays AS (
    SELECT COUNT(*) total, COALESCE(SUM(b.payable),0) gross,
      COALESCE(SUM(CASE WHEN EXISTS(SELECT 1 FROM captures c WHERE c.booking=b.id AND c.state='captured') THEN b.payable ELSE 0 END),0) sandbox
    ${source} WHERE b.status='confirmed'${filter}
  ), refunds AS (
    SELECT COUNT(*) flagged, COALESCE(SUM(b.payable),0) due
    ${source} JOIN captures c ON c.booking=b.id WHERE c.state='refund_due'${filter}
  ) SELECT * FROM stays CROSS JOIN refunds`,
    ...args,
  );
  if (!row) throw Error("Missing booking summary");
  const gross = amount(row.gross),
    sandbox = amount(row.sandbox);
  return {
    confirmed: amount(row.total),
    gross,
    sandbox,
    atProperty: gross - sandbox,
    refundCount: amount(row.flagged),
    refundDue: amount(row.due),
  };
}
