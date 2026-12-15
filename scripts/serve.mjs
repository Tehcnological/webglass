// Minimal static file server for the browser checks and benchmark (no dependency). Returns { url, close }.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".css": "text/css", ".json": "application/json" };

export function serve(root = process.cwd()) {
  root = resolve(root);
  const server = createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const path = normalize(join(root, pathname.endsWith("/") ? pathname + "index.html" : pathname));
    if (!path.startsWith(root)) return res.writeHead(403).end();
    let body;
    try { body = await readFile(path); } catch { return res.writeHead(404).end(); }
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(body);
  }).listen(0, "127.0.0.1");
  return new Promise(ok => server.on("listening", () => ok({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}
