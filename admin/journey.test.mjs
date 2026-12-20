// Uses a temporary Chrome profile, loopback origin and disposable synthetic data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { chromium } from "playwright-core";
import { database } from "../backend/database.mjs";
import { code, provision, random } from "../backend/auth.mjs";
import { adminId } from "../backend/gateway.mjs";
import { nightly } from "../backend/nightly.mjs";
import { server } from "../server.mjs";

test("isolated Chrome operator session can approve inventory and respond privately", async (t) => {
  const repo = await database(
    { STAYBOOK_KEY: randomBytes(32).toString("hex") },
    ":memory:",
  );
  t.after(() => repo.close());
  const password = random();
  await provision(repo, "operator", password);
  const operator = await repo.account("operator");
  const unit = await nightly(repo, "host", "submit", {
    title: "Banyan House",
    room: "Garden suite",
    city: "Pune",
    photo: "",
    amenities: "WiFi, Garden, Parking",
    rate: 120000,
    capacity: 2,
  });
  await nightly(repo, "guest", "contact", {
    topic: "booking",
    message: "Where can I find trip details?",
  });
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const origin = "http://127.0.0.1:" + port;
  const app = server(repo, origin, false, {
    STAYBOOK_ADMIN_ID: adminId(operator),
  });
  await new Promise((resolve, reject) =>
    app.once("error", reject).listen(port, "127.0.0.1", resolve),
  );
  t.after(() => app.close());
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    chromiumSandbox: true,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("dialog", (d) => d.accept());
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );
  const capture = async (name) => {
    assert.equal(
      await page
        .locator("body")
        .evaluate((body) => body.scrollWidth <= window.innerWidth),
      true,
      "Horizontal overflow " + name,
    );
    if (process.env.STAYBOOK_TEST_SCREENSHOTS === "on") {
      mkdirSync("private", { recursive: true });
      await page.screenshot({
        path: "private/" + name + ".png",
        fullPage: true,
      });
    }
  };
  await page.goto(origin + "/admin");
  await page.getByLabel("Passphrase").waitFor();
  await capture("operator-login");
  await page.getByLabel("Operator", { exact: true }).fill("operator");
  await page.getByLabel("Passphrase").fill(password);
  await page
    .getByLabel("Authenticator code")
    .fill(code(repo.seed(operator), Math.floor(Date.now() / 30000)));
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Sign in").click();
  await button("Approve").waitFor();
  await capture("operator-mobile");
  await button("Approve").click();
  await page.getByText(/PUBLISHED/).waitFor();
  const day = (n) =>
    new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const stay = await nightly(repo, "traveler", "hold", {
    id: unit.id,
    arrival: day(4),
    departure: day(6),
    guests: 2,
    request: crypto.randomUUID(),
    rate: 120000,
  });
  await nightly(repo, "traveler", "confirm", { id: stay.id });
  await button("Reservations").click();
  await button("View history").click();
  await page.getByRole("heading", { name: "Reservation history" }).waitFor();
  await capture("reservation-mobile");
  assert.equal(await page.getByText("traveler").count(), 0);
  assert.equal(await button("Check test order").count(), 0);
  const query = page.getByRole("searchbox");
  await query.fill("No match");
  await query.press("Enter");
  await page.getByText("No reservations match these filters.").waitFor();
  await query.fill("%");
  await query.press("Enter");
  await page.getByRole("alert").waitFor();
  await query.fill(stay.id);
  await page.getByLabel("Night of stay").fill(day(5));
  await page.getByLabel("Booking status").selectOption("confirmed");
  await page.getByLabel("Payment status").selectOption("property");
  await button("Search").click();
  await button("View history").waitFor();
  await page.setViewportSize({ width: 320, height: 760 });
  await capture("reservation-narrow");
  await page.setViewportSize({ width: 1100, height: 840 });
  await page.emulateMedia({ colorScheme: "dark" });
  await button("View history").click();
  await page.getByRole("heading", { name: "Reservation history" }).waitFor();
  await capture("reservation-desktop");
  await button("Overview").click();
  await button("Open requests").click();
  const reply = page.getByLabel("Reply to guest");
  await reply.waitFor();
  await capture("operator-desktop");
  await reply.fill("Open Trips in the app.");
  await button("Send reply").click();
  await page.getByText("No unanswered requests.").waitFor();
  assert.equal(
    (await nightly(repo, "guest", "inbox", {})).items[0].response,
    "Open Trips in the app.",
  );
  await button("Sign out").click();
  await button("Sign in").waitFor();
  assert.equal(await page.getByText(/Banyan House/).count(), 0);
  assert.deepEqual(errors, []);
});
