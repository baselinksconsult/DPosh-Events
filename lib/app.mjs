import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { check, now, text } from "./store.mjs";
import { channels, verify, hosted, sendMail, queue } from "./providers.mjs";
import { catalogue, adminEdit, state, submit, confirm } from "./operations.mjs";
import { rateService } from "./fx.mjs";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const json = (o, status = 200, headers = {}) =>
  Response.json(o, {
    status,
    headers: { "Cache-Control": "private,no-store", ...headers },
  });
export function application(db, env) {
  const secure = env.SITE_URL.startsWith("https://");
  const cookie = (s) =>
    "dposhStudio=" +
    s +
    "; Path=/api; HttpOnly; SameSite=Strict; Max-Age=" +
    (s ? "28800" : "0") +
    (secure ? "; Secure" : "");
  const settings = channels(env);
  const getRate = rateService(db, env.testRate);
  async function payment(reference, notify, mails) {
    const o = await db.write(async (d) => {
      const order = (await d.list("orders")).find(
        (r) => r.reference === reference,
      );
      check(
        order &&
          ["Approved", "Awaiting payment", "Creating link"].includes(
            order.status,
          ),
        "The order is no longer payable.",
        409,
      );
      if (order.url) return order;
      check(settings[order.currency], "Payment provider not configured.", 409);
      if (order.status === "Creating link")
        check(
          Date.now() - order.started > 90000,
          "Payment link is being prepared.",
          409,
        );
      if (order.status === "Approved") {
        for (const item of order.items.filter((i) => i.kind === "Delivery")) {
          const product = await d.get("products", item.id);
          check(product.stock >= item.q, "Insufficient stock.", 409);
          product.stock -= item.q;
          await d.put("products", product);
        }
      }
      return d.put("orders", {
        ...order,
        status: "Creating link",
        started: Date.now(),
      });
    });
    if (o.url) return o.url;
    const link = await hosted(env, o);
    await db.write(async (d) => {
      await d.put("orders", { ...o, ...link, status: "Awaiting payment" });
      if (notify)
        mails.push(
          await queue(
            d,
            o.email,
            "D’Posh payment link #" + o.id,
            "We have reviewed your request.\n" +
              o.items.map((i) => i.name + " × " + i.q).join("\n") +
              "\nAmount due · " +
              o.currency +
              " " +
              o.total.toLocaleString("en-US", {
                minimumFractionDigits: o.currency === "USD" ? 2 : 0,
              }) +
              "\nPay securely here\n" +
              link.url,
            o.id,
          ),
        );
    });
    return link.url;
  }
  return async (req) => {
    try {
      const url = new URL(req.url);
      const route =
        url.searchParams.get("route") || url.pathname.split("/").at(-1);
      const key = url.searchParams.get("key");
      const post = req.method === "POST",
        mails = [];
      check(post || req.method === "GET", "Unsupported method", 405);
      const send = async () => {
        for (const mail of mails) await sendMail(db, env, mail).catch(() => {});
      };
      if (route === "stripe" || route === "paystack") {
        check(post, "POST required.", 405);
        const verified = await verify(
          env,
          route,
          req.headers,
          Buffer.from(await req.arrayBuffer()),
        );
        if (verified) await db.write((d) => confirm(d, verified, env, mails));
        await send();
        return json({ ok: true });
      }
      if (!post && route === "catalogue") {
        const rate = await getRate();
        return json(await db.read((d) => catalogue(d, env, rate)));
      }
      if (!post && route === "file") {
        const link = await db.read((d) => d.get("links", key));
        check(
          link && link.expires > Date.now(),
          "This download expired. Contact D’Posh Events for help.",
          404,
        );
        return new Response(null, {
          status: 302,
          headers: {
            Location: link.url,
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
          },
        });
      }
      if (!post && route === "receipt") {
        const o = await db.read(async (d) =>
          (await d.list("orders")).find((o) => o.reference === key),
        );
        check(o, "Unknown order", 404);
        return json({
          paid: ["Paid", "Fulfilled"].includes(o.status),
          id: o.id,
        });
      }
      const token = /(?:^|; *)dposhStudio=([a-f0-9]{64})/.exec(
        req.headers.get("cookie") || "",
      )?.[1];
      const session =
        token && (await db.read((d) => d.get("sessions", hash(token))));
      const authenticated =
        !!session &&
        session.expires > Date.now() &&
        session.version === hash(env.ADMIN_PASSWORD || "local");
      if (!post && route === "photo") {
        const image = await db.read(async (d) => {
          const item = await d.get("images", key);
          check(
            item &&
              (authenticated || (await d.get("events", item.owner))?.active),
            "Not found",
            404,
          );
          return item;
        });
        return new Response(Buffer.from(image.bytes, "base64"), {
          headers: {
            "Content-Type": "image/jpeg",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private,no-store",
          },
        });
      }
      if (!post && route === "session")
        return json({
          authenticated,
          setup: false,
          configured: !!env.ADMIN_PASSWORD || !!env.localHash,
          hosted: secure,
        });
      if (!post && route === "admin") {
        check(authenticated, "Please sign in again.", 401);
        {
          const rate = await getRate();
          return json(await db.read((d) => state(d, env, rate)));
        }
      }
      check(
        post &&
          req.headers.get("origin") === env.SITE_URL &&
          req.headers.get("content-type")?.startsWith("application/json"),
        "Request origin is not allowed.",
        403,
      );
      const raw = await req.text();
      check(
        raw.length <= (authenticated ? 3950000 : 20000),
        "Please use fewer or smaller photos.",
        413,
      );
      let b;
      try {
        b = JSON.parse(raw);
      } catch {
        check(false, "Invalid JSON.");
      }
      check(b && typeof b === "object", "Invalid request.");
      const addr = hash(
        req.headers.get("x-vercel-forwarded-for") ||
          req.headers.get("x-real-ip") ||
          "local",
      );
      if (route === "login") {
        await db.write((d) => d.limit("login" + addr, 10, 300000));
        const password = text(b.password, 128, true);
        check(
          env.ADMIN_PASSWORD || env.localHash,
          "The owner must configure ADMIN_PASSWORD.",
          503,
        );
        const ok = env.ADMIN_PASSWORD
          ? timingSafeEqual(
              Buffer.from(hash(password)),
              Buffer.from(hash(env.ADMIN_PASSWORD)),
            )
          : timingSafeEqual(
              scryptSync(password, env.localHash.salt, 64),
              Buffer.from(env.localHash.hash, "hex"),
            );
        check(ok, "Incorrect password.", 401);
        const sid = randomBytes(32).toString("hex");
        await db.write((d) =>
          d.put("sessions", {
            id: hash(sid),
            version: hash(env.ADMIN_PASSWORD || "local"),
            expires: Date.now() + 28800000,
          }),
        );
        return json({ ok: true }, 200, { "Set-Cookie": cookie(sid) });
      }
      if (["enquiries", "checkout"].includes(route)) {
        const rate =
          route === "checkout" && b.currency === "USD" ? await getRate() : null;
        const saved = await db.write(async (d) => {
          await d.limit("submit" + addr, 12, 600000);
          return submit(d, b, route === "checkout", env, mails, rate);
        });
        await send();
        if (saved.pay) {
          const link = await payment(saved.pay, false, []);
          return json({ id: saved.id, url: link });
        }
        return json(saved);
      }
      check(authenticated, "Please sign in again.", 401);
      if (route === "logout") {
        await db.write((d) => d.remove("sessions", hash(token)));
        return json({ ok: true }, 200, { "Set-Cookie": cookie("") });
      }
      check(route === "admin", "Unknown endpoint.", 404);
      if (b.table === "orders" && b.action === "invoice") {
        const order = await db.read((d) => d.get("orders", b.id));
        check(order, "Order not found.", 404);
        const link = await payment(order.reference, true, mails);
        await send();
        return json({ url: link });
      }
      const rate =
        b.table === "orders" && b.action === "approve" ? await getRate() : null;
      const updated = await db.write((d) => adminEdit(d, b, mails, rate));
      await send();
      return json(updated);
    } catch (err) {
      if (!err.status)
        console.error("Studio request failed", err.name, err.code || "");
      return json(
        {
          error: err.status
            ? err.message
            : "Service unavailable. Please try again or contact the studio.",
        },
        err.status || 503,
      );
    }
  };
}
