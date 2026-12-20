import { useEffect, useRef, useState } from "react";

type Cursor = { created: number; id: string } | null;
type Booking = {
  id: string;
  state: string;
  arrival: string;
  departure: string;
  guests: number;
  nights: number;
  rate: number;
  payable: number;
  title: string;
  room: string;
  city: string;
  created: number;
  expires: number;
  checked: number | null;
  failures: number;
  provider_id: string | null;
  settlement: string;
};
type Page = { items: Booking[]; next: Cursor; sandbox: boolean };
type History = {
  events: { action: string; happened: number }[];
  captures: { payment: string; state: string; happened: number }[];
};
type Request = <T>(action: string, body: object) => Promise<T>;
const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const date = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});
const stamp = (ms: number) => date.format(ms) + " IST";
const start = { query: "", night: "", status: "all", payment: "all" };
type Filter = typeof start;
const paymentLabels: Record<string, string> = {
  property: "No online checkout",
  pending: "Awaiting test capture",
  unknown: "Missing test order ID",
  captured: "Test payment captured",
  refund_due: "Test refund due",
  refunded: "Test refund processed",
  failed: "Checks paused",
};
function details(b: Booking, h: History) {
  return (
    <section className="history" aria-label="Reservation history">
      <h3>Reservation history</h3>
      <p>
        Created {stamp(b.created)} · {b.nights} × {rupees.format(b.rate / 100)}
      </p>
      {b.state === "held" && <p>Hold expires {stamp(b.expires)}</p>}
      {b.provider_id && (
        <p>
          Test order <code>{b.provider_id}</code>
        </p>
      )}
      {b.checked != null && (
        <p>
          Last check attempted {stamp(b.checked)} · {b.failures} consecutive
          failures
        </p>
      )}
      {b.settlement === "unknown" && (
        <p>
          Verify this booking in the test gateway before taking further action.
          Do not create a second order.
        </p>
      )}
      {h.captures.map((c) => (
        <p key={c.payment}>
          <code>{c.payment}</code> · {paymentLabels[c.state]} ·{" "}
          {stamp(c.happened)}
        </p>
      ))}
      <ol>
        {h.events.map((e, i) => (
          <li key={i}>
            <span>{e.action.replaceAll("_", " ")}</span>
            <time dateTime={new Date(e.happened).toISOString()}>
              {stamp(e.happened)}
            </time>
          </li>
        ))}
      </ol>
      {!h.events.length && <p>No events recorded.</p>}
    </section>
  );
}

export function Reservations({ request }: { request: Request }) {
  const [draft, setDraft] = useState(start);
  const [applied, setApplied] = useState(start);
  const [pages, setPages] = useState<Cursor[]>([null]);
  const [page, setPage] = useState<Page>();
  const [history, setHistory] = useState<{ id: string; data: History }>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const results = useRef<HTMLHeadingElement>(null);
  const active = useRef(0);

  async function load(
    filter: Filter,
    stack: Cursor[],
    focus = true,
    check?: string,
  ) {
    const seq = ++active.current;
    setBusy(true);
    setError("");
    setNotice("");
    setHistory(undefined);
    try {
      if (check) await request("recheck", { id: check });
      const response = await request<Page>("bookings", {
        ...filter,
        cursor: stack.at(-1),
      });
      if (active.current !== seq) return;
      setPage(response);
      setApplied(filter);
      setDraft(filter);
      setPages(stack);
      if (check) setNotice("Test gateway checked. Results refreshed.");
      if (focus) results.current?.focus();
    } catch (e) {
      if (active.current !== seq) return;
      setPage(undefined);
      setError(e instanceof Error ? e.message : "Could not load reservations.");
    } finally {
      if (active.current === seq) setBusy(false);
    }
  }
  useEffect(() => {
    void load(start, [null], false);
    return () => {
      active.current++;
    };
  }, []);
  async function toggle(id: string) {
    setError("");
    setNotice("");
    if (history?.id === id) {
      setHistory(undefined);
      return;
    }
    const seq = ++active.current;
    setHistory(undefined);
    setBusy(true);
    try {
      const data = await request<History>("bookingHistory", { id });
      if (active.current === seq) setHistory({ id, data });
    } catch (e) {
      if (active.current === seq)
        setError(e instanceof Error ? e.message : "Could not load history.");
    } finally {
      if (active.current === seq) setBusy(false);
    }
  }
  return (
    <section aria-label="Reservation search" className="reservations">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(draft, [null]);
        }}
      >
        <fieldset disabled={busy}>
          <legend>Find a reservation</legend>
          <label className="query">
            Booking, test payment, property or city
            <input
              type="search"
              autoComplete="off"
              maxLength={80}
              placeholder="Enter a reference or name"
              value={draft.query}
              onChange={(e) => setDraft({ ...draft, query: e.target.value })}
            />
          </label>
          <label>
            Night of stay
            <input
              type="date"
              value={draft.night}
              onChange={(e) => setDraft({ ...draft, night: e.target.value })}
            />
          </label>
          <label>
            Booking status
            <select
              value={draft.status}
              onChange={(e) => setDraft({ ...draft, status: e.target.value })}
            >
              <option value="all">All bookings</option>
              {["held", "confirmed", "cancelled", "expired"].map((v) => (
                <option key={v} value={v}>
                  {v[0]?.toUpperCase()}
                  {v.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Payment status
            <select
              value={draft.payment}
              onChange={(e) => setDraft({ ...draft, payment: e.target.value })}
            >
              <option value="all">All payments</option>
              {Object.entries(paymentLabels).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <div className="actions">
            <button>Search</button>
            <button
              type="button"
              className="secondary"
              onClick={() => load(start, [null])}
            >
              Clear filters
            </button>
          </div>
        </fieldset>
      </form>
      <h2 tabIndex={-1} ref={results}>
        {page ? "Reservations · Page " + pages.length : "Reservations"}
      </h2>
      <div aria-live="polite">{busy ? "Checking records…" : notice}</div>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            className="secondary"
            disabled={busy}
            onClick={() => load(draft, [null])}
          >
            Reload results
          </button>
        </p>
      )}
      {page && (
        <>
          {page.items.length === 0 && (
            <p>No reservations match these filters.</p>
          )}
          {page.items.map((b) => (
            <article key={b.id} className="booking">
              <div className="row">
                <div>
                  <small>
                    {b.state.toUpperCase()} · {b.city}
                  </small>
                  <h3>
                    {b.title} / {b.room}
                  </h3>
                  <p>
                    {b.arrival} to {b.departure} · {b.guests}{" "}
                    {b.guests === 1 ? "guest" : "guests"}
                  </p>
                  <code>{b.id}</code>
                </div>
                <div className="amount">
                  <strong>{rupees.format(b.payable / 100)}</strong>
                  <p>
                    {b.state === "confirmed" && b.settlement === "property"
                      ? "Pay at property · unverified"
                      : paymentLabels[b.settlement]}
                  </p>
                  {b.failures >= 5 &&
                    ["pending", "refund_due"].includes(b.settlement) && (
                      <p>Checks paused after five failures</p>
                    )}
                </div>
              </div>
              <div className="actions">
                <button
                  className="secondary"
                  disabled={busy}
                  aria-expanded={history?.id === b.id}
                  onClick={() => toggle(b.id)}
                >
                  {history?.id === b.id ? "Hide history" : "View history"}
                </button>
                {page.sandbox && b.provider_id && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Check this order with the test gateway? A verified capture can confirm an active hold. No payment or refund will be initiated.",
                        )
                      )
                        void load(applied, pages, true, b.id);
                    }}
                  >
                    Check test order
                  </button>
                )}
              </div>
              {history?.id === b.id && details(b, history.data)}
            </article>
          ))}
          {(pages.length > 1 || page.next) && (
            <div className="actions">
              <button
                className="secondary"
                disabled={busy || pages.length === 1}
                onClick={() => load(applied, pages.slice(0, -1))}
              >
                Previous page
              </button>
              <button
                disabled={busy || !page.next}
                onClick={() => load(applied, [...pages, page.next])}
              >
                Next page
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
