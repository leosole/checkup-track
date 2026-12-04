/**
 * Bundle the MCP App view into a single self-contained HTML file.
 *
 * The view runs inside a sandboxed iframe with no network access, so the script
 * is inlined and no other asset is referenced.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const entry = fileURLToPath(new URL("../src/apps/chart/main.ts", import.meta.url));
const template = fileURLToPath(new URL("../src/apps/chart/chart.html", import.meta.url));
const output = fileURLToPath(new URL("../dist/ui/chart.html", import.meta.url));

const result = await build({
  entryPoints: [entry],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  minify: true,
  write: false,
  logLevel: "warning",
});

const script = result.outputFiles[0].text.replace(/<\/script>/gi, "<\\/script>");
const html = await readFile(template, "utf8");
if (!html.includes("<!--APP_SCRIPT-->")) {
  throw new Error("chart.html is missing its <!--APP_SCRIPT--> placeholder");
}

await mkdir(fileURLToPath(new URL("../dist/ui/", import.meta.url)), { recursive: true });
// A replacer function keeps `$&`/`$1` sequences in the bundled script literal.
await writeFile(
  output,
  html.replace("<!--APP_SCRIPT-->", () => `<script>${script}</script>`),
  "utf8",
);
console.log(`bundled ${output}`);
