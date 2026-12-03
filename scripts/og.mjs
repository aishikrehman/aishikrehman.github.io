// Renders every public/**/og.html card to og.png (1200x630) next to it, then deletes og.html.
// Run after `hugo`: node scripts/og.mjs public
import { createServer } from "node:http";
import { readFile, readdir, rm } from "node:fs/promises";
import { join, extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

const root = resolve(process.argv[2] || "public");
const types = { ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp" };

async function walk(dir, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else if (e.name === "og.html") out.push(p);
  }
  return out;
}

const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(path);
    res.writeHead(200, { "content-type": types[extname(path)] || "application/octet-stream" }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const port = server.address().port;

const files = await walk(root);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const f of files) {
  const url = `http://127.0.0.1:${port}/` + f.slice(root.length + 1).split(sep).join("/");
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: f.replace(/og\.html$/, "og.png"), type: "png" });
  await rm(f);
}
await browser.close();
server.close();
console.log(`og: rendered ${files.length} images`);
