// Minimal static file server for the browser checks and benchmark (no dependency). Returns { url, close }.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".css": "text/css", ".json": "application/json" };

export function serve(root = process.cwd()) {
  root = resolve(root);
  const rootPrefix = root.endsWith(sep) ? root : root + sep;
  const server = createServer(async (req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
    } catch {
      return res.writeHead(400).end();
    }
    if (pathname.includes("\0")) return res.writeHead(403).end();
    const target = pathname.endsWith("/") ? pathname + "index.html" : pathname;
    const path = resolve(root, "." + (target.startsWith("/") ? target : "/" + target));
    const rel = relative(root, path);
    if ((path !== root && !path.startsWith(rootPrefix)) || rel.startsWith("..") || isAbsolute(rel)) {
      return res.writeHead(403).end();
    }
    let body;
    try { body = await readFile(path); } catch { return res.writeHead(404).end(); }
    const ext = extname(path);
    const type = Object.hasOwn(TYPES, ext) ? TYPES[ext] : "application/octet-stream";
    res.writeHead(200, { "content-type": type }).end(body);
  }).listen(0, "127.0.0.1");
  return new Promise(ok => server.on("listening", () => ok({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}
