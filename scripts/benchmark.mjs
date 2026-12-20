// Run after npm run build. Loopback and in-memory synthetic data only.
import { randomBytes } from "node:crypto";
import { request } from "node:http";
import { server } from "../server.mjs";
import { database } from "../backend/database.mjs";
import { nightly } from "../backend/nightly.mjs";
const repo = await database(
  { STAYBOOK_KEY: randomBytes(32).toString("hex") },
  ":memory:",
);
const app = server(repo, "http://localhost", false, {
  STAYBOOK_LIMIT_SEARCH: 120,
});
await new Promise((resolve) => app.listen(0, "127.0.0.1", resolve));
try {
  for (let i = 0; i < 200; i++) {
    const { id } = await nightly(repo, "host", "submit", {
      title: "Test House",
      city: "Delhi",
      room: "Room " + i,
      amenities: "WiFi",
      rate: 10000 + i,
      capacity: 2,
      photo: "",
    });
    await nightly(
      repo,
      "ops",
      "moderate",
      { id, state: "published" },
      { admin: "ops" },
    );
  }
  const search = { query: "delhi", guests: 2, page: 0, sort: "price" };
  async function measure(label, fn) {
    const samples = [];
    for (let i = 0; i < 110; i++) {
      const start = performance.now();
      await fn();
      if (i >= 10) samples.push(performance.now() - start);
    }
    samples.sort((a, b) => a - b);
    console.log(
      label +
        " median " +
        samples[49].toFixed(3) +
        " ms, p95 " +
        samples[94].toFixed(3) +
        " ms",
    );
  }
  await measure("SQLite domain search", () =>
    nightly(repo, null, "search", search),
  );
  await measure(
    "Loopback HTTP search",
    () =>
      new Promise((resolve, reject) => {
        const req = request(
          {
            hostname: "127.0.0.1",
            port: app.address().port,
            path: "/api/v1/search",
            method: "POST",
            headers: {
              host: "localhost",
              origin: "http://localhost",
              "content-type": "application/json",
            },
          },
          (res) => {
            res.resume();
            res.on("end", () =>
              res.statusCode === 200
                ? resolve()
                : reject(Error(String(res.statusCode))),
            );
          },
        );
        req.on("error", reject);
        req.end(JSON.stringify(search));
      }),
  );
} finally {
  app.close();
  await repo.close();
}
