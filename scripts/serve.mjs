// A tiny local server for dist/. Run: npm start
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const TYPES = { html: "text/html; charset=utf-8", css: "text/css", js: "text/javascript", svg: "image/svg+xml", woff2: "font/woff2", xml: "application/xml", txt: "text/plain" };
const dist = new URL("../dist/", import.meta.url);
createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname.slice(1).replace(/(^|\/)$/, "$1index.html");
  const file = new URL(path, dist);
  if (!file.href.startsWith(dist.href)) return res.writeHead(403).end();
  try { const body = await readFile(file); res.writeHead(200, { "content-type": TYPES[path.split(".").pop()] ?? "application/octet-stream" }).end(body); }
  catch { res.writeHead(404).end("Not found"); }
}).listen(4311, "127.0.0.1", () => console.log("Open http://localhost:4311"));
