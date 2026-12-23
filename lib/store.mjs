import { P, FREE, grid } from "../src/content.mjs";
import { randomUUID } from "node:crypto";
export const id = () => randomUUID();
export const now = () => new Date().toISOString();
export function check(ok, msg, status = 400) {
  if (!ok) throw Object.assign(new Error(msg), { status });
}
export function text(v, max = 160, required = false) {
  const s = typeof v === "string" ? v.trim() : "";
  check(
    s.length <= max && (!required || s),
    "Check required fields and text lengths.",
  );
  return s;
}
export const collections = [
  "products",
  "events",
  "plans",
  "enquiries",
  "orders",
  "payments",
  "outbox",
  "bookings",
  "members",
];
export const defaults = Object.entries({
  ...P,
  sample: { ...FREE, ngn: 0, usd: 0, sec: "kitchen" },
}).map(([id, p]) => ({
  id,
  name: p.n,
  ngn: p.ngn,
  nairaOnly: p.usd === null,
  active: true,
  approved: true,
  stock: id === "centrepiece" ? 20 : null,
  kind: ["festive-guide", "host-planner", "offering", "sample"].includes(id)
    ? "Download"
    : id === "circle"
      ? "Membership"
      : id === "centrepiece"
        ? "Delivery"
        : "Booking",
}));
const examples = grid.map(([id, title, caption, category]) => ({
  id,
  title,
  caption,
  category,
  active: true,
  photos: ["/img/" + id + ".webp"],
}));
export function store(adapter) {
  let init;
  const db = (q) => ({
    async get(kind, k) {
      if (!k) return;
      const [row] = await q(
        "SELECT payload FROM dp_records WHERE kind=? AND key_id=?",
        [kind, String(k)],
      );
      return row ? JSON.parse(row.payload) : undefined;
    },
    async list(kind) {
      return (
        await q(
          "SELECT payload FROM dp_records WHERE kind=? ORDER BY changed DESC,key_id",
          [kind],
        )
      ).map((r) => JSON.parse(r.payload));
    },
    async put(kind, doc) {
      await q(
        "INSERT INTO dp_records(kind,key_id,payload,changed) VALUES(?,?,?,?) ON CONFLICT(kind,key_id) DO UPDATE SET payload=excluded.payload,changed=excluded.changed",
        [kind, doc.id, JSON.stringify(doc), Date.now()],
      );
      return doc;
    },
    async remove(kind, key) {
      await q("DELETE FROM dp_records WHERE kind=? AND key_id=?", [kind, key]);
    },
    async limit(key, max, period) {
      const minute = Math.floor(Date.now() / period);
      const item = await this.get("limits", key);
      const n = item?.minute === minute ? item.n + 1 : 1;
      check(n <= max, "Too many attempts. Please try later.", 429);
      await this.put("limits", { id: key, n, minute });
      await q(
        "DELETE FROM dp_records WHERE kind IN ('limits','sessions') AND changed<?",
        [Date.now() - 86400000],
      );
    },
  });
  const ready = () =>
    (init ??= adapter
      .write(async (q) => {
        await q(
          "CREATE TABLE IF NOT EXISTS dp_records (kind TEXT NOT NULL,key_id TEXT NOT NULL,payload TEXT NOT NULL,changed BIGINT NOT NULL,PRIMARY KEY(kind,key_id))",
          [],
        );
        const d = db(q);
        if (!(await d.get("meta", "seed"))) {
          for (const p of defaults) await d.put("products", p);
          for (const e of [...examples].reverse()) await d.put("events", e);
          await d.put("meta", { id: "seed" });
        }
        if (!(await d.get("meta", "approved-ngn-v1"))) {
          for (const p of defaults) {
            const old = await d.get("products", p.id);
            if (!old || !Object.hasOwn(old, "usd")) continue;
            old.nairaOnly = p.nairaOnly;
            delete old.usd;
            if (old.ngn === p.ngn && !old.updated) old.approved = true;
            await d.put("products", old);
          }
          await d.put("meta", { id: "approved-ngn-v1" });
        }
      })
      .catch((e) => {
        init = undefined;
        throw e;
      }));
  return {
    async read(fn) {
      await ready();
      return adapter.read((q) => fn(db(q)));
    },
    async write(fn) {
      await ready();
      return adapter.write((q) => fn(db(q)));
    },
  };
}
export const postgresQuery =
  (client) =>
  async (sql, params = []) => {
    let i = 0;
    return (
      await client.query(
        sql.replaceAll("?", () => "$" + ++i),
        params,
      )
    ).rows;
  };
export function postgres(pool) {
  return store({
    read: (fn) => fn(postgresQuery(pool)),
    async write(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(77381272)");
        const output = await fn(postgresQuery(client));
        await client.query("COMMIT");
        return output;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    },
  });
}
