import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { build } from "esbuild";
import { writeFileSync, unlinkSync } from "node:fs";
import { randomUUID } from "node:crypto";

test("review console starts locked, with a labeled MFA form", async (t) => {
  const result = await build({
    entryPoints: ["admin/panel.tsx"],
    jsx: "automatic",
    format: "esm",
    write: false,
  });
  const url = new URL(
    "../node_modules/.review-" + randomUUID() + ".mjs",
    import.meta.url,
  );
  writeFileSync(url, result.outputFiles[0].contents, { flag: "wx" });
  t.after(() => unlinkSync(url));
  const { App, Overview, HelpDesk } = await import(url.href);
  const support = renderToStaticMarkup(
    createElement(HelpDesk, {
      busy: false,
      inbox: {
        items: [
          {
            topic: "deletion",
            id: "1",
            handle: "example",
            message: "<script>",
          },
        ],
        pending: [],
      },
      reply: () => {},
    }),
  );
  assert.match(support, /Reply to example/);
  assert.doesNotMatch(support, /<script>/);
  const overview = renderToStaticMarkup(
    createElement(Overview, {
      summary: {
        confirmed: 1,
        gross: 10000,
        sandbox: 0,
        atProperty: 10000,
        refundCount: 1,
        refundDue: 2300,
      },
      refunds: [
        {
          payment: "pay_example",
          booking: "example",
          happened: 1,
          title: "<script>",
          room: "Suite",
          payable: 2300,
        },
      ],
    }),
  );
  assert.match(overview, /pay_example/);
  assert.match(overview, /₹23.00/);
  assert.doesNotMatch(overview, /<script>/);
  const html = renderToStaticMarkup(createElement(App));
  assert.match(html, /Authenticator code/);
  assert.match(html, /type="password"/);
  assert.match(html, /Sign in/);
  assert.doesNotMatch(html, /Approve|Reject|Recent activity/);
});
