// Local preview server for Skerry Post: `node serve.ts [--port 8123]`
// serves game/ as plain static files, the same way any static host would.
// Development convenience only — the game itself needs no server logic.

import { readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const gameRoot = resolve(fileURLToPath(new URL("./game", import.meta.url)));
const portFlag = process.argv.indexOf("--port");
const port = portFlag >= 0 ? Number(process.argv[portFlag + 1]) || 8080 : 8080;

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const server = createServer((req, res) => {
  const rawPath = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const rel = rawPath === "/" ? "index.html" : normalize(rawPath).replace(/^[/\\]+/, "");
  const filePath = resolve(join(gameRoot, rel));
  if (filePath !== gameRoot && !filePath.startsWith(gameRoot + sep)) {
    res.writeHead(403, { "content-type": "text/plain" });
    res.end("outside the archipelago");
    return;
  }
  try {
    if (!statSync(filePath).isFile()) throw new Error("not a file");
    const body = readFileSync(filePath);
    res.writeHead(200, {
      "content-type": TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("no such skerry");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Skerry Post is flying at http://127.0.0.1:${port}/`);
});
