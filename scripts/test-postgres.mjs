import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { mkdtempSync, writeFileSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
const dir = mkdtempSync(resolve("private/pg17/test-"));
const run = (name, args, input) =>
  execFileSync(
    resolve("private/pg17/package/native/bin/" + name + ".exe"),
    args,
    {
      input,
      windowsHide: true,
      timeout: 45000,
      stdio: ["pipe", "inherit", "inherit"],
    },
  );
const password = randomBytes(32).toString("hex");
const pw = dir + ".pass";
writeFileSync(pw, password, { flag: "wx" });
try {
  run("initdb", [
    "-D",
    dir,
    "--locale=C",
    "-E",
    "UTF8",
    "-U",
    "postgres",
    "--pwfile=" + pw,
    "--auth=scram-sha-256",
  ]);
} finally {
  unlinkSync(pw);
}
run("pg_ctl", [
  "-D",
  dir,
  "-o",
  "-p 56382 -h 127.0.0.1",
  "-l",
  resolve(dir, "test.log"),
  "-w",
  "start",
]);
try {
  const client = new Client({
    user: "postgres",
    password,
    port: 56382,
    database: "postgres",
    host: "127.0.0.1",
  });
  await client.connect();
  try {
    await client.query("CREATE DATABASE staybook_test");
  } finally {
    await client.end();
  }
  execFileSync(process.execPath, ["--test", "postgres.test.mjs"], {
    env: { ...process.env, PGPASSWORD: password, PGPORT: "56382", CI: "true" },
    windowsHide: true,
    stdio: "inherit",
    timeout: 45000,
  });
} finally {
  run("pg_ctl", ["-D", dir, "-w", "-m", "fast", "stop"]);
}
