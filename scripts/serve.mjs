// Local preview only. Production serves dist/ as static files.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { siteFiles } from "./site-files.mjs";

const root = new URL("../dist/", import.meta.url);
const preview = process.argv.includes("--preview");
const host = preview ? "127.0.0.1" : process.env.HOST || "127.0.0.1";
const port = Number(preview ? process.env.PREVIEW_PORT || 8081 : process.env.PORT || 8080);
const allowed = new Set(siteFiles);
const mime = { ".css": "text/css", ".js": "text/javascript", ".html": "text/html" };
await readFile(new URL("index.html", root));
createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    const file = path === "/" ? "index.html" : path.slice(1);
    if (path === "/favicon.ico") return res.writeHead(204).end();
    if (!allowed.has(file)) return res.writeHead(404).end("Not found");
    const body = await readFile(new URL(file, root));
    res.writeHead(200, {
      "Content-Type": (mime[extname(file)] || "text/plain") + "; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, host, () => console.log("Preshare at http://" + host + ":" + port));
