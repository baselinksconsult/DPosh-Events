import { api } from "./server/local.mjs";
import http from "node:http";
import { stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { fileURLToPath } from "node:url";
import { extname, resolve } from "node:path";
const root = fileURLToPath(new URL("site/", import.meta.url));
const types = {
  ".xml": "application/xml",
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain",
};
export const server = http.createServer(async (req, res) => {
  try {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
    );
    if (!["127.0.0.1:" + port, "localhost:" + port].includes(req.headers.host))
      return res.writeHead(403).end();
    const endpoint = new URL(req.url, "http://localhost").pathname;
    if (endpoint.startsWith("/api/") || endpoint.startsWith("/download/"))
      return api(req, res, endpoint);
    if (endpoint === "/admin")
      return res.writeHead(302, { Location: "/admin/" }).end();
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405).end();
      return;
    }
    const path = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    if (path === "/shop") {
      res.writeHead(302, { Location: "/shop/" }).end();
      return;
    }
    const file = resolve(
      root,
      "." + path + (path.endsWith("/") ? "index.html" : ""),
    );
    if (!file.startsWith(root) || !types[extname(file)]) throw Error();
    const { size } = await stat(file);
    const headers = {
      "Content-Type": types[extname(file)],
      "Cache-Control": "no-cache",
      "Accept-Ranges": "bytes",
      "Referrer-Policy": "no-referrer",
    };
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    const start = range ? Number(range[1]) : 0,
      end = range?.[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start > end) {
      res.writeHead(416).end();
      return;
    }
    if (range)
      headers["Content-Range"] = "bytes " + start + "-" + end + "/" + size;
    res.writeHead(range ? 206 : 200, {
      ...headers,
      "Content-Length": end - start + 1,
    });
    if (req.method === "HEAD") return res.end();
    const data = createReadStream(file, { start, end });
    res.on("close", () => data.destroy());
    data.on("error", () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(404).end("Page not found");
  }
});
const port = Number(process.env.PORT || 4175);
server.listen(port, "127.0.0.1", () =>
  console.log("D’Posh preview on http://127.0.0.1:" + port + "/"),
);
