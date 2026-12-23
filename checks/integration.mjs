import { PGlite } from "@electric-sql/pglite";
import { postgres } from "../lib/store.mjs";
import { application } from "../lib/app.mjs";
import { vercelApplication } from "../lib/vercel.mjs";
import { randomUUID, createHmac } from "node:crypto";
import assert from "node:assert/strict";
import Stripe from "stripe";
const engine = new PGlite();
const store = postgres({
  query: (s, p) => engine.query(s, p),
  connect: async () => ({ query: (s, p) => engine.query(s, p), release() {} }),
});
const base = "https://dposhevents.com";
import { snapshot, validRate, rateService, cents } from "../lib/fx.mjs";
const env = {
  testRate: () => snapshot,
  SITE_URL: base,
  ADMIN_PASSWORD: randomUUID(),
};
const mockMail = [];
let paidRef = "",
  cookie = "";
const app = application(store, env);
async function call(route, body, headers = {}, fn = app) {
  const r = await fn(
    new Request(base + "/api/" + route, {
      method: body ? "POST" : "GET",
      headers: {
        origin: base,
        "content-type": "application/json",
        cookie,
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
  if (r.headers.has("set-cookie"))
    cookie = r.headers.get("set-cookie").split(";")[0];
  const data =
    r.status === 302 ? { location: r.headers.get("Location") } : await r.json();
  return { ...data, http: r.status };
}
const admin = async () => call("admin");
const write = async (body) => {
  const r = await call("admin", body);
  assert.equal(r.http, 200, r.error);
  return r;
};
const req = () => ({
  name: "Local example",
  email: "customer@example.test",
  currency: "NGN",
  cart: { offering: 1 },
  prices: { offering: 8500 },
  request: randomUUID(),
});
const original = globalThis.fetch;
try {
  globalThis.fetch = async (url, options) => {
    if (url === "https://api.resend.com/emails") {
      mockMail.push(JSON.parse(options.body));
      return Response.json({ id: randomUUID() });
    }
    if (url === "https://api.paystack.co/transaction/initialize") {
      paidRef = JSON.parse(options.body).reference;
      return Response.json({
        status: true,
        data: {
          authorization_url: "https://checkout.paystack.com/example",
          reference: paidRef,
        },
      });
    }
    if (url === "https://api.paystack.co/transaction/verify/" + paidRef)
      return Response.json({
        status: true,
        data: {
          status: "success",
          reference: paidRef,
          currency: "NGN",
          amount: 850000,
        },
      });
    throw Error("No external calls permitted in this test");
  };
  // The deployed API is rewritten to /api/studio. Test two origins on one warm instance.
  const deployed = "https://dposh-events.vercel.app";
  const venv = {
    ...env,
    VERCEL_ENV: "production",
    VERCEL_PROJECT_PRODUCTION_URL: new URL(deployed).hostname,
  };
  const hosted = vercelApplication(store, venv);
  const signIn = async (handler, url, origin = url) =>
    handler(
      new Request(url + "/api/studio?route=login", {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify({ password: env.ADMIN_PASSWORD }),
      }),
    );
  for (const address of [base, deployed, base]) {
    const login = await signIn(hosted, address);
    assert.equal(login.status, 200);
    const sessionCookie = login.headers.get("set-cookie");
    assert.match(sessionCookie, /HttpOnly/);
    assert.match(sessionCookie, /Secure/);
    const adminReply = await hosted(
      new Request(address + "/api/studio?route=admin", {
        headers: { cookie: sessionCookie.split(";")[0] },
      }),
    );
    assert.equal(adminReply.status, 200);
  }
  assert.equal((await signIn(hosted, deployed, base)).status, 403);
  assert.equal(
    (await signIn(hosted, deployed, "https://unrelated.vercel.app")).status,
    403,
  );
  assert.equal(
    (await signIn(hosted, "https://unrelated.vercel.app")).status,
    403,
  );
  const preview = vercelApplication(store, {
    ...venv,
    VERCEL_ENV: "preview",
    VERCEL_URL: "preview.example.org",
    VERCEL_BRANCH_URL: "branch.example.org",
  });
  assert.equal(
    (await signIn(preview, "https://preview.example.org")).status,
    200,
  );
  assert.equal(
    (await signIn(preview, "https://branch.example.org")).status,
    200,
  );
  assert.equal((await signIn(preview, deployed)).status, 403);
  assert.equal(
    (
      await signIn(
        vercelApplication(store, { ...venv, SITE_URL: "" }),
        deployed,
      )
    ).status,
    200,
  );
  console.log(
    "Vercel sign-in passed for project, custom and preview domains. Cross-origin writes rejected.",
  );
  assert.equal((await admin()).http, 401);
  assert.equal(
    (await call("login", { password: env.ADMIN_PASSWORD })).http,
    200,
  );
  assert.equal((await admin()).events.length, 12);
  assert.equal((await call("catalogue")).products.length, 13);
  assert.equal((await call("checkout", req())).http, 200);
  assert.equal((await admin()).orders[0].status, "Requested");
  await write({
    table: "plans",
    id: "new",
    title: "Family event",
    client: "Not for publication",
    status: "Proposed",
  });
  assert.doesNotMatch(
    JSON.stringify(await call("catalogue")),
    /Not for publication/,
  );
  const p = (await admin()).products.find((i) => i.id === "offering");
  await write({
    ...p,
    table: "products",
    approved: true,
    delivery: "https://example.test/approved.pdf",
  });
  assert.equal(
    (await call("checkout", { ...req(), prices: { offering: 1 } })).http,
    409,
  );
  const cat = await call("catalogue");
  assert.ok(cat.products.every((x) => x.approved));
  assert.equal(cat.products.find((x) => x.id === "ask-banke").usd, 35.71);
  assert.equal(
    cat.products.filter((x) => x.nairaOnly && x.usd === null).length,
    2,
  );
  assert.equal(
    validRate(snapshot, Date.parse(snapshot.date) + 86400000 * 6),
    false,
  );
  const usd = { ...req(), currency: "USD", prices: { offering: 6.07 } };
  assert.equal(
    (
      await call(
        "checkout",
        usd,
        {},
        application(store, { ...env, testRate: () => null }),
      )
    ).http,
    409,
  );
  assert.equal(
    (
      await call(
        "checkout",
        usd,
        {},
        application(store, {
          ...env,
          testRate: () => ({ ...snapshot, rate: 1600 }),
        }),
      )
    ).http,
    409,
  );
  assert.equal((await call("checkout", usd)).http, 200);
  assert.equal(
    cents((await admin()).orders.find((r) => r.currency === "USD").total),
    607,
  );
  Object.assign(env, {
    ENABLE_PAYMENTS: "true",
    PAYSTACK_SECRET_KEY: randomUUID(),
    STRIPE_SECRET_KEY: "sk_test_local",
    STRIPE_WEBHOOK_SECRET: randomUUID(),
    RESEND_API_KEY: "sandbox",
    MAIL_FROM: "example@example.test",
    STUDIO_EMAIL: "office@example.test",
  });
  assert.equal(
    (
      await call(
        "catalogue",
        undefined,
        {},
        application(store, { ...env, MAIL_FROM: "" }),
      )
    ).enabled.NGN,
    false,
  );
  const live = application(store, env);
  const checkout = { ...req(), prices: { offering: 8500 } };
  const link = await call("checkout", checkout, {}, live);
  assert.equal(link.url, "https://checkout.paystack.com/example", link.error);
  assert.equal((await call("checkout", checkout, {}, live)).url, link.url);
  const webhook = { event: "charge.success", data: { reference: paidRef } };
  const headers = {
    "x-paystack-signature": createHmac("sha512", env.PAYSTACK_SECRET_KEY)
      .update(JSON.stringify(webhook))
      .digest("hex"),
  };
  for (let i = 0; i < 2; i++)
    assert.equal((await call("paystack", webhook, headers, live)).http, 200);
  assert.equal((await admin()).payments.length, 1);
  const signingTime = String(Math.floor(Date.now() / 1000));
  const withSigningKey = { ...env, PAYSTACK_WEBHOOK_SECRET: randomUUID() };
  const sig = createHmac("sha512", withSigningKey.PAYSTACK_WEBHOOK_SECRET)
    .update(signingTime + "." + JSON.stringify(webhook))
    .digest("hex");
  assert.equal(
    (
      await call(
        "paystack",
        webhook,
        { "paystack-signature": "t=" + signingTime + ",v1=whk_example:" + sig },
        application(store, withSigningKey),
      )
    ).http,
    200,
  );
  assert.equal((await admin()).payments.length, 1);
  const delivery = mockMail.find((m) => m.subject.includes("receipt"));
  assert.ok(delivery.text.includes("24 hours"));
  const path = delivery.text.match(/file\?key=[\w-]+/)[0];
  assert.equal(
    (await call(path)).location,
    "https://example.test/approved.pdf",
  );
  const order = (await admin()).orders.find(
    (o) => o.status === "Requested" && o.currency === "NGN",
  );
  await write({ table: "orders", id: order.id, action: "approve" });
  assert.equal(
    (
      await call(
        "admin",
        { table: "orders", id: order.id, action: "invoice" },
        {},
        live,
      )
    ).http,
    200,
  );
  const stripe = new Stripe(env.STRIPE_SECRET_KEY);
  const requestUSD = (await admin()).orders.find((r) => r.currency === "USD");
  await write({ table: "orders", id: requestUSD.id, action: "approve" });
  const approvedUSD = (await admin()).orders.find(
    (r) => r.id === requestUSD.id,
  );
  assert.equal(approvedUSD.total, 6.07);
  assert.equal(approvedUSD.fx.rate, snapshot.rate);
  const ref = approvedUSD.reference;
  await store.write((d) =>
    d.put("orders", {
      ...approvedUSD,
      providerId: "cs_local",
      status: "Awaiting payment",
    }),
  );
  const event = {
    type: "checkout.session.completed",
    data: {
      object: {
        payment_status: "paid",
        client_reference_id: ref,
        currency: "usd",
        amount_total: 607,
        id: "cs_local",
      },
    },
  };
  const signature = stripe.webhooks.generateTestHeaderString({
    payload: JSON.stringify(event),
    secret: env.STRIPE_WEBHOOK_SECRET,
  });
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await call("stripe", event, { "stripe-signature": signature }, live))
        .http,
      200,
    );
  assert.equal((await admin()).payments.length, 2);
  assert.equal((await call("receipt?key=" + ref)).paid, true);
  assert.equal((await call("logout", {})).http, 200);
  assert.equal((await admin()).http, 401);
  console.log(
    "PostgreSQL checks passed · privacy, session, catalogue, quotes, mocked email and Paystack checkout, provider webhook handling, receipt, file link and repeated notifications.",
  );
} finally {
  globalThis.fetch = original;
  await engine.close();
}
