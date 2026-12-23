import { snapshot } from "../lib/fx.mjs";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { store } from "../lib/store.mjs";
import { application } from "../lib/app.mjs";
mkdirSync("data", { recursive: true });
const db = new DatabaseSync(
  process.env.DPOSH_TEST ? "\u003amemory:" : "data/studio.sqlite",
);
db.exec("PRAGMA journal_mode=WAL");
let chain = Promise.resolve();
function schedule(fn) {
  const job = chain.then(async () => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = await fn(async (sql, params = []) =>
        db.prepare(sql).all(...params),
      );
      db.exec("COMMIT");
      return result;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  });
  chain = job.catch(() => {});
  return job;
}
const storage = store({ read: schedule, write: schedule });
const localHash = db
  .prepare("SELECT name FROM sqlite_master WHERE name='admin'")
  .get()
  ? db.prepare("SELECT salt,hash FROM admin").get()
  : null;
const base = "http://127.0.0.1:" + (process.env.PORT || 4175);
const handle = application(storage, {
  SITE_URL: base,
  testRate: process.env.DPOSH_TEST ? () => snapshot : undefined,
  localHash,
  ADMIN_PASSWORD: process.env.LOCAL_ADMIN_PASSWORD,
});
export async function api(req, res) {
  const chunks = [];
  let n = 0;
  for await (const part of req) {
    n += part.length;
    if (n > 4000000) return res.writeHead(413).end();
    chunks.push(part);
  }
  const headers = new Headers(req.headers);
  if (
    headers.get("origin") ===
    "http://localhost:" + (process.env.PORT || 4175)
  )
    headers.set("origin", base);
  const response = await handle(
    new Request(new URL(req.url, base), {
      method: req.method,
      headers,
      body: n ? Buffer.concat(chunks) : undefined,
    }),
  );
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}
