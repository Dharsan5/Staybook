import { sandbox } from "./backend/checkout.mjs";
import { nightly, maintain } from "./backend/nightly.mjs";
import { RequestError } from "./backend/stay.ts";
import { limiter, operator } from "./backend/gateway.mjs";
import { createServer } from "node:http";
import { readFileSync, mkdirSync } from "node:fs";
import { auth } from "./backend/auth.mjs";
import { database } from "./backend/database.mjs";
import { scope, view, mutate, list } from "./backend/workspace.mjs";
import { validUser } from "./backend/auth.mjs";
export function server(repo, origin, registration = false, env = process.env) {
  const limit = limiter(env);
  const checkout = sandbox(repo, env);
  const sessions = auth(repo);
  const allowed = new Set([
    origin,
    "https://localhost",
    "capacitor://localhost",
  ]);
  const files = {
    "/admin": "admin.html",
    "/admin.js": "admin.js",
    "/admin.css": "admin.css",
    "/welcome": "index.html",
    "/site.css": "site.css",
    "/?demo": "index.html",
    "/": "index.html",
    "/app.js": "app.js",
    "/style.css": "style.css",
    "/config.js": "config.js",
    "/qr.js": "qr.js",
  };
  const app = createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    async (req, res) => {
      const started = performance.now(),
        id = crypto.randomUUID();
      res.setHeader("X-Request-ID", id);
      if (env.STAYBOOK_LOG === "on")
        res.on("finish", () =>
          console.log(
            JSON.stringify({
              id,
              status: res.statusCode,
              ms: Math.round(performance.now() - started),
            }),
          ),
        );
      const send = (status, obj = {}) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      try {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Referrer-Policy", "no-referrer");
        res.setHeader(
          "Content-Security-Policy",
          "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'",
        );
        if (req.method === "GET" && req.url === "/health")
          return send(200, { ok: true });
        if (req.method === "GET" && req.url === "/ready") {
          try {
            await repo.transaction((q) => q("SELECT id FROM listings LIMIT 1"));
            return send(200, { ok: true });
          } catch {
            return send(503, { ok: false });
          }
        }
        if (req.headers.host !== new URL(origin).host) return send(403);
        if (req.method === "GET" && Object.hasOwn(files, req.url)) {
          const name = files[req.url],
            file = readFileSync(
              (["/welcome", "/site.css"].includes(req.url) ? "site/" : "www/") +
                name,
            );
          res.setHeader(
            "Content-Type",
            (name.endsWith("html")
              ? "text/html"
              : name.endsWith("css")
                ? "text/css"
                : "text/javascript") + "; charset=utf-8",
          );
          if (name === "config.js")
            return res.end(
              file.toString() + ";window.REGISTRATION=" + registration,
            );
          return res.end(file);
        }
        if (
          req.method === "POST" &&
          req.url === "/api/v1/webhook" &&
          checkout
        ) {
          const chunks = [];
          let size = 0;
          for await (const part of req) {
            size += part.length;
            if (size > 65536) return send(413);
            chunks.push(part);
          }
          return send(
            200,
            await checkout.webhook(
              Buffer.concat(chunks),
              req.headers["x-razorpay-signature"],
            ),
          );
        }
        if (!allowed.has(req.headers.origin)) return send(403);
        res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
        res.setHeader("Vary", "Origin");
        res.setHeader(
          "Access-Control-Allow-Headers",
          "Authorization, Content-Type",
        );
        res.setHeader("Access-Control-Allow-Methods", "POST");
        if (req.method === "OPTIONS") return send(204);
        if (
          req.method !== "POST" ||
          req.headers["content-type"] !== "application/json"
        )
          return send(415);
        let size = 0,
          chunks = [];
        for await (const c of req) {
          size += c.length;
          if (size > (req.url === "/api/v1/submit" ? 4096 : 2048))
            return send(413);
          chunks.push(c);
        }
        let body;
        try {
          body = JSON.parse(Buffer.concat(chunks).toString());
        } catch {
          return send(400);
        }
        if (!body || typeof body !== "object" || Array.isArray(body))
          return send(400);
        const bearer = /^Bearer ([\w-]{43})$/.exec(
          req.headers.authorization || "",
        )?.[1];
        const candidate = bearer ? sessions.resolve(bearer) : null;
        const retry = limit(
          req.socket.remoteAddress,
          req.url,
          ["/api/login", "/api/v1/reset"].includes(req.url)
            ? body.user
            : candidate,
        );
        if (retry) {
          res.setHeader("Retry-After", String(retry));
          return send(429, { error: "Try again later" });
        }
        const actor = candidate ? await sessions.identify(bearer) : null;
        if (req.url.startsWith("/api/v1/")) {
          const action = req.url.slice(8);
          if (action === "reset") {
            return (await sessions.reset(body))
              ? send(204)
              : send(422, {
                  error: "Check all recovery details and use a fresh code",
                });
          }
          if (action === "recovery") {
            if (!actor) return send(401);
            const result = await sessions.issue(actor, body);
            return result
              ? send(200, result)
              : send(422, {
                  error: "Check the passphrase and use a fresh code",
                });
          }
          if (action === "revoke") {
            if (!actor) return send(401);
            if (Object.keys(body).length) return send(400);
            await sessions.revoke(actor);
            return send(204);
          }
          if (action === "order" || action === "verify") {
            if (!actor) return send(401);
            if (!checkout) return send(404);
            return send(200, await checkout[action](actor, body));
          }
          const admin = [
            "bookings",
            "bookingHistory",
            "recheck",
            "moderation",
            "moderate",
            "review",
            "answer",
            "supportQueue",
          ].includes(action)
            ? await operator(repo, actor, env.STAYBOOK_ADMIN_ID)
            : undefined;
          if (action === "recheck") {
            if (!actor) return send(401);
            if (!admin) return send(403);
            if (!checkout) return send(404);
            return send(200, await checkout.recheck(actor, body));
          }
          const result = await nightly(repo, actor, action, body, {
            admin,
            images: env.STAYBOOK_IMAGES,
          });
          if (action === "hold" || action === "bookings")
            result.sandbox = !!checkout;
          if (action === "hold") result.serverTime = Date.now();
          return send(200, result);
        }
        if (req.url === "/api/enroll" && registration) {
          const setup = sessions.enroll(req.socket.remoteAddress);
          if (!setup) res.setHeader("Retry-After", "600");
          return setup ? send(200, setup) : send(429);
        }
        if (req.url === "/api/register" && registration) {
          if (Object.keys(body).sort().join() !== "id,otp,password,user")
            return send(400);
          return (await sessions.register(req.socket.remoteAddress, body))
            ? send(204)
            : send(422, { error: "Registration failed" });
        }
        if (req.url === "/api/login") {
          const token = await sessions.login(req.socket.remoteAddress, body);
          return token ? send(200, { token, user: body.user }) : send(401);
        }
        if (req.url === "/api/logout") {
          if (bearer) sessions.resolve(bearer, true);
          return send(204);
        }
        const user = actor;
        if (!user) return send(401);
        try {
          if (req.url === "/api/properties")
            return send(200, list(await repo.read(user), user));
          const ctx = scope(user, body.space);
          if (req.url === "/api/read")
            return send(200, view(await repo.read(ctx.owner), ctx));
          if (req.url === "/api/change") {
            if (
              !["command,revision", "command,revision,space"].includes(
                Object.keys(body).sort().join(),
              )
            )
              return send(400);
            const cmd = body.command;
            if (cmd?.action === "grant") {
              if (
                ctx.owner !== user ||
                !validUser(cmd.user) ||
                !(await repo.account(cmd.user))
              )
                return send(403);
            }
            const root = await repo.update(ctx.owner, (d) =>
              mutate(d, ctx, body.revision, cmd),
            );
            return send(200, view(root, ctx));
          }
          send(404);
        } catch (e) {
          if (e.message === "Access denied")
            return send(403, { error: "Access denied" });
          if (e.message === "Refresh required")
            return send(409, { error: e.message });
          const safe = [
            "Invalid details",
            "Invalid mobile",
            "Mobile already used",
            "Room exists",
            "Payment unavailable",
            "Invalid amount",
            "Invalid UPI ID",
            "Bed unavailable",
          ];
          if (!safe.includes(e.message)) throw e;
          return send(422, { error: e.message });
        }
      } catch (e) {
        if (e instanceof RequestError)
          return send(e.status, { error: e.message });
        console.error(JSON.stringify({ id, event: "request_failed" }));
        send(500, { error: "Request failed" });
      }
    },
  );
  let timer,
    reconcile,
    running = false;
  app.once("listening", () => {
    if (checkout)
      reconcile = setInterval(async () => {
        if (running) return;
        running = true;
        try {
          const { failed } = await checkout.reconcile();
          if (failed)
            console.error(
              JSON.stringify({ event: "reconciliation_incomplete", failed }),
            );
        } catch {
          console.error('{"event":"reconciliation_failed"}');
        } finally {
          running = false;
        }
      }, 120000).unref();
    if (repo.transaction) {
      let active = false;
      const tick = async () => {
        if (active) return;
        active = true;
        try {
          await maintain(repo);
        } catch {
          console.error('{"event":"reservation_maintenance_failed"}');
        } finally {
          active = false;
        }
      };
      void tick();
      timer = setInterval(tick, 60000).unref();
    }
  });
  app.once("close", () => {
    clearInterval(timer);
    clearInterval(reconcile);
  });
  return app;
}
if (import.meta.main) {
  process.umask(0o077);
  mkdirSync("private", { recursive: true });
  const repo = await database();
  const origin = process.env.STAYBOOK_API || "http://127.0.0.1:4173";
  if (
    process.env.STAYBOOK_API &&
    (!origin.startsWith("https://") || new URL(origin).origin !== origin)
  )
    throw Error("HTTPS origin required");
  const app = server(repo, origin, process.env.STAYBOOK_REGISTRATION === "on");
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => app.close(() => repo.close()));
  app.listen(4173, process.env.STAYBOOK_BIND || "127.0.0.1", () =>
    console.log("Staybook • " + origin),
  );
}
