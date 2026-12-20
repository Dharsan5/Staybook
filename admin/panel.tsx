import { Reservations } from "./reservations.js";
import { useEffect, useState } from "react";

type Room = {
  id: string;
  title: string;
  room: string;
  city: string;
  amenities: string;
  host: string;
  rate: number;
  capacity: number;
  state: string;
  photo: string;
  gallery: string[];
  revision: string;
};
type Review = {
  summary: {
    confirmed: number;
    gross: number;
    atProperty: number;
    sandbox: number;
    refundDue: number;
    refundCount: number;
  };
  refunds: {
    payment: string;
    booking: string;
    happened: number;
    payable: number;
    title: string;
    room: string;
  }[];
  items: Room[];
  ratings: { booking: string; stars: number; title: string; room: string }[];
  events: { subject: string; action: string; happened: number }[];
};
const price = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
export function Overview({
  summary: s,
  refunds,
}: Pick<Review, "summary" | "refunds">) {
  return (
    <section aria-label="Reservation overview">
      <h2>Confirmed reservations</h2>
      <dl className="totals">
        <div>
          <dt>All stays ({s.confirmed})</dt>
          <dd>{price.format(s.gross / 100)}</dd>
        </div>
        <div>
          <dt>Pay at property</dt>
          <dd>{price.format(s.atProperty / 100)}</dd>
        </div>
        <div>
          <dt>Test captures</dt>
          <dd>{price.format(s.sandbox / 100)}</dd>
        </div>
        <div>
          <dt>Test refunds due ({s.refundCount})</dt>
          <dd>{price.format(s.refundDue / 100)}</dd>
        </div>
      </dl>
      <p>All-time booking values. Collection at the property is unverified.</p>
      {refunds.length > 0 && (
        <>
          <h2>Test refunds requiring review</h2>
          <p>
            Oldest 50 shown first. Check the test gateway before taking action.
          </p>
          {refunds.map((r) => (
            <article key={r.payment}>
              <div>
                <strong>
                  {r.title} / {r.room}
                </strong>
                <p>
                  Booking <code>{r.booking}</code>
                  <br />
                  Payment <code>{r.payment}</code>
                </p>
                <small>
                  {new Date(r.happened).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}{" "}
                  IST
                </small>
              </div>
              <strong>{price.format(r.payable / 100)}</strong>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
type Ticket = {
  id: string;
  handle: string;
  topic: string;
  message: string;
  created: number;
};
type Inbox = {
  items: Ticket[];
  pending: Pick<Ticket, "id" | "handle" | "created">[];
};
export function HelpDesk({
  inbox,
  busy,
  reply,
}: {
  inbox: Inbox;
  busy: boolean;
  reply: (id: string, message: string) => void;
}) {
  return (
    <section aria-label="Support inbox">
      <p>
        Oldest 50 unanswered requests. Never request credentials or card
        details. Treat submitted messages as untrusted.
      </p>
      {!inbox.items.length && <p>No unanswered requests.</p>}
      {inbox.items.map((ticket) => (
        <article key={ticket.id}>
          <div>
            <small>
              {ticket.topic.toUpperCase()} · {ticket.handle}
            </small>
            <p>{ticket.message}</p>
            {ticket.topic === "deletion" && (
              <p>
                Reply to acknowledge receipt only. Follow the separate identity
                and retention review.
              </p>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const value = new FormData(e.currentTarget).get("message");
              if (
                typeof value === "string" &&
                confirm("Send this private reply?")
              )
                reply(ticket.id, value);
            }}
          >
            <label>
              Reply to {ticket.handle}
              <textarea
                disabled={busy}
                required
                minLength={5}
                maxLength={400}
                name="message"
              />
            </label>
            <button disabled={busy}>Send reply</button>
          </form>
        </article>
      ))}
      <h3>Deletion requests awaiting review</h3>
      {!inbox.pending.length && <p>No acknowledged requests pending.</p>}
      {inbox.pending.map((r) => (
        <p key={r.id}>
          {r.handle} · {new Date(Number(r.created)).toLocaleDateString()} ·{" "}
          <code>{r.id}</code>
        </p>
      ))}
    </section>
  );
}
export function App() {
  const [desk, setDesk] = useState(false);
  const [lastAccess, setLastAccess] = useState(0);
  const [inbox, setInbox] = useState<Inbox>();
  const [data, setData] = useState<Review>();
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!data) {
      setDesk(false);
      return;
    }
    const timer = setTimeout(() => {
      setData(undefined);
      setToken("");
      setInbox(undefined);
      setStatus("Sign in again to continue.");
    }, 15 * 60000);
    return () => clearTimeout(timer);
  }, [data, lastAccess]);
  async function post(path: string, body: object, bearer: string) {
    const res = await fetch("/api/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(bearer ? { Authorization: "Bearer " + bearer } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    });
    if (res.status === 401 || res.status === 403) {
      setToken("");
      setData(undefined);
      setInbox(undefined);
      throw Error(
        "Sign in with an authorized operator account and fresh code.",
      );
    }
    if (!res.ok)
      throw Error(
        res.status === 429
          ? "Too many attempts. Wait a minute."
          : res.status === 422
            ? "Check your filters and use a valid stay date."
            : res.status === 409 && path === "v1/recheck"
              ? "Check already requested or order unavailable. Review its history before retrying."
              : "Request failed. Refresh before trying again.",
      );
    if (bearer && path !== "logout") setLastAccess(Date.now());
    return res.status === 204 ? {} : await res.json();
  }
  async function run(action: string, body: object = {}) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      let session = token;
      if (action === "login") session = (await post("login", body, "")).token;
      if (action === "logout") {
        setData(undefined);
        setInbox(undefined);
        setToken("");
        await post("logout", {}, session);
        return;
      }
      if (action === "supportQueue" || action === "answer") {
        if (action === "answer") await post("v1/answer", body, session);
        setInbox(await post("v1/supportQueue", {}, session));
        return;
      }
      setInbox(undefined);
      if (action === "review") await post("v1/review", body, session);
      if (action === "moderate") await post("v1/moderate", body, session);
      setData(await post("v1/moderation", {}, session));
      setToken(session);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Connection failed. Retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header>
        <strong className="wordmark">
          <svg width="36" height="36" viewBox="0 0 100 100" aria-hidden="true">
            <rect width="100" height="100" rx="24" fill="#5235A1" />
            <circle cx="65.5" cy="33.5" r="13.5" fill="#ffbb87" />
            <path fill="#5235A1" d="M15 45L44 18L77 48V76H15Z" />
            <path
              fill="#fffcf8"
              d="M20 46L44 24L68 46V74H53V56A9 9 0 0 0 35 56V74H20Z"
            />
            <path fill="#ffbb87" d="M73 49L80 55V74H73Z" />
          </svg>
          Staybook
        </strong>
        {data && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => run("logout")}
          >
            Sign out
          </button>
        )}
      </header>
      <header className="title">
        <h1>{data ? "Operations" : "Operator sign in"}</h1>
        {data && !desk && (
          <button disabled={busy} onClick={() => run("refresh")}>
            Refresh
          </button>
        )}
      </header>
      <p role="status">{busy ? "Updating…" : status}</p>
      {data && (
        <nav aria-label="Operations">
          <button
            disabled={busy}
            aria-current={!desk ? "page" : undefined}
            onClick={() => {
              if (desk) {
                setDesk(false);
                void run("refresh");
              }
            }}
          >
            Overview
          </button>
          <button
            disabled={busy}
            aria-current={desk ? "page" : undefined}
            onClick={() => {
              setStatus("");
              setInbox(undefined);
              setDesk(true);
            }}
          >
            Reservations
          </button>
        </nav>
      )}
      {!data ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const fields = Object.fromEntries(new FormData(form));
            form.reset();
            run("login", fields);
          }}
        >
          <label>
            Operator
            <input required name="user" autoComplete="username" />
          </label>
          <label>
            Passphrase
            <input
              required
              type="password"
              name="password"
              autoComplete="current-password"
            />
          </label>
          <label>
            Authenticator code
            <input
              required
              inputMode="numeric"
              name="otp"
              pattern="[0-9]{6}"
              autoComplete="one-time-code"
            />
          </label>
          <button disabled={busy}>Sign in</button>
        </form>
      ) : desk ? (
        <Reservations
          request={(action, body) => post("v1/" + action, body, token)}
        />
      ) : (
        <>
          <Overview summary={data.summary} refunds={data.refunds} />
          <header className="support">
            <h2>Support</h2>
            <div>
              <button disabled={busy} onClick={() => run("supportQueue")}>
                {inbox ? "Refresh requests" : "Open requests"}
              </button>
              {inbox && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => setInbox(undefined)}
                >
                  Hide requests
                </button>
              )}
            </div>
          </header>
          {inbox && (
            <>
              <HelpDesk
                inbox={inbox}
                busy={busy}
                reply={(id, message) => run("answer", { id, message })}
              />
            </>
          )}
          <h2>Room review</h2>
          <p className="hint">
            Verify ownership, image rights and tax-inclusive prices before
            approving a room.
          </p>
          {!data.items.length && <p>No rooms submitted.</p>}
          {data.items.map((room) => (
            <article key={room.id}>
              <div>
                <small>
                  {room.state.toUpperCase()} · {room.host}
                </small>
                <h2>
                  {room.title} / {room.room}
                </h2>
                <p>
                  {room.city} · {room.capacity} guests ·{" "}
                  {price.format(room.rate / 100)} per night
                </p>
                <p>{room.amenities}</p>
                {[room.photo, ...room.gallery].filter(Boolean).map((url, i) => (
                  <p key={url}>
                    <a href={url} target="_blank" rel="noreferrer">
                      Review photo {i + 1}
                    </a>
                  </p>
                ))}
                <p>
                  <code>{room.id}</code>
                </p>
              </div>
              <div>
                {["pending", "published"].includes(room.state) && (
                  <button
                    className="quiet"
                    disabled={busy}
                    onClick={() => {
                      if (confirm("Reject this room and stop new bookings?"))
                        run("moderate", {
                          id: room.id,
                          revision: room.revision,
                          state: "rejected",
                        });
                    }}
                  >
                    Reject
                  </button>
                )}
                {room.state === "pending" && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (confirm("Publish this verified room?"))
                        run("moderate", {
                          id: room.id,
                          revision: room.revision,
                          state: "published",
                        });
                    }}
                  >
                    Approve
                  </button>
                )}
              </div>
            </article>
          ))}
          <h2>Guest ratings</h2>
          {data.ratings.length === 0 && <p>No ratings to review.</p>}
          {data.ratings.map((r) => (
            <article key={r.booking}>
              <div>
                {r.title} / {r.room} · {r.stars} of 5
                <p>
                  <code>{r.booking}</code>
                </p>
              </div>
              <div>
                {["published", "rejected"].map((state) => (
                  <button
                    disabled={busy}
                    key={state}
                    className={state === "rejected" ? "quiet" : ""}
                    onClick={() => run("review", { id: r.booking, state })}
                  >
                    {state === "published" ? "Publish" : "Reject"}
                  </button>
                ))}
              </div>
            </article>
          ))}
          <h2>Recent activity</h2>
          {data.events.map((event, i) => (
            <div className="activity" key={i}>
              <time>
                {new Date(Number(event.happened)).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  dateStyle: "medium",
                  timeStyle: "short",
                })}{" "}
                IST
              </time>
              <strong>{event.action.replaceAll("_", " ")}</strong>
              <code>{event.subject}</code>
            </div>
          ))}
        </>
      )}
    </>
  );
}
