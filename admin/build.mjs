import { build } from "esbuild";
import { copyFileSync } from "node:fs";
await build({
  entryPoints: ["admin/main.tsx"],
  bundle: true,
  jsx: "automatic",
  minify: true,
  outfile: "www/admin.js",
});
copyFileSync("admin/index.html", "www/admin.html");
