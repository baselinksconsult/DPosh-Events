import { cents } from "./fx.mjs";
import Stripe from "stripe";
import { createHmac, timingSafeEqual } from "node:crypto";
import { check, now, id } from "./store.mjs";
const emailReady = (e) => !!(e.RESEND_API_KEY && e.MAIL_FROM && e.STUDIO_EMAIL);
export const channels = (e) => ({
  NGN: !!(
    e.PAYSTACK_SECRET_KEY &&
    emailReady(e) &&
    e.ENABLE_PAYMENTS === "true"
  ),
  USD: !!(
    e.STRIPE_SECRET_KEY &&
    e.STRIPE_WEBHOOK_SECRET &&
    emailReady(e) &&
    e.ENABLE_PAYMENTS === "true"
  ),
  mail: emailReady(e),
});
const stripe = (e) =>
  new Stripe(e.STRIPE_SECRET_KEY, { timeout: 9500, maxNetworkRetries: 1 });
async function paystack(e, path, data) {
  const r = await fetch("https://api.paystack.co/transaction/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + e.PAYSTACK_SECRET_KEY,
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  const body = await r.json();
  check(
    r.ok && body.status && body.data,
    "Payment provider could not confirm the request.",
    502,
  );
  return body.data;
}
export async function hosted(e, order) {
  const { currency, total, email, reference } = order;
  check(
    channels(e)[currency] && total > 0,
    "Payments are not enabled for this currency.",
    409,
  );
  const done = e.SITE_URL + "/shop/?receipt=" + reference;
  if (currency === "NGN") {
    const r = await paystack(e, "initialize", {
      email,
      amount: cents(total),
      currency,
      reference,
      callback_url: done,
    });
    check(
      r.reference === reference &&
        r.authorization_url?.startsWith("https://checkout.paystack.com/"),
      "Could not create a payment link.",
      502,
    );
    return { url: r.authorization_url, providerId: r.reference };
  }
  const session = await stripe(e).checkout.sessions.create(
    {
      mode: "payment",
      customer_email: email,
      client_reference_id: reference,
      line_items: order.items.map((i) => ({
        quantity: i.q,
        price_data: {
          currency: "usd",
          unit_amount: cents(i.price),
          product_data: { name: i.name },
        },
      })),
      success_url: done,
      cancel_url: e.SITE_URL + "/shop/?cancelled=1",
    },
    { idempotencyKey: reference },
  );
  return { url: session.url, providerId: session.id };
}
const equalHex = (v, expected) =>
  typeof v === "string" &&
  /^[a-f0-9]{128}$/.test(v) &&
  timingSafeEqual(Buffer.from(v, "hex"), expected);
export function validPaystack(e, headers, raw) {
  if (!e.PAYSTACK_WEBHOOK_SECRET)
    return equalHex(
      headers.get("x-paystack-signature"),
      createHmac("sha512", e.PAYSTACK_SECRET_KEY).update(raw).digest(),
    );
  const fields = (headers.get("paystack-signature") || "")
    .split(",")
    .map((s) => s.trim());
  const t = fields.find((v) => v.startsWith("t="))?.slice(2);
  if (!/^\d+$/.test(t) || Math.abs(Date.now() / 1000 - Number(t)) > 300)
    return false;
  const expected = createHmac("sha512", e.PAYSTACK_WEBHOOK_SECRET)
    .update(t + ".")
    .update(raw)
    .digest();
  return fields.some(
    (v) => v.startsWith("v1=") && equalHex(v.split(":")[1], expected),
  );
}
export async function verify(e, route, headers, raw) {
  if (route === "stripe") {
    check(e.STRIPE_SECRET_KEY && e.STRIPE_WEBHOOK_SECRET, "Unavailable", 404);
    let event;
    try {
      event = stripe(e).webhooks.constructEvent(
        raw,
        headers.get("stripe-signature"),
        e.STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      check(false, "Signature rejected", 400);
    }
    if (
      ![
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
      ].includes(event.type)
    )
      return;
    const s = event.data.object;
    if (
      s.payment_status !== "paid" ||
      !/^dp-[a-f0-9-]{36}$/.test(s.client_reference_id)
    )
      return;
    return {
      currency: s.currency.toUpperCase(),
      amount: s.amount_total,
      reference: s.client_reference_id,
      providerId: s.id,
      provider: "Stripe",
    };
  }
  check(
    e.PAYSTACK_SECRET_KEY && validPaystack(e, headers, raw),
    "Signature rejected",
    400,
  );
  const event = JSON.parse(raw.toString());
  if (
    event.event !== "charge.success" ||
    !/^dp-[a-f0-9-]{36}$/.test(event.data.reference)
  )
    return;
  const p = await paystack(
    e,
    "verify/" + encodeURIComponent(event.data.reference),
  );
  check(
    p.status === "success" && p.reference === event.data.reference,
    "Payment not verified.",
    409,
  );
  return {
    currency: p.currency,
    amount: p.amount,
    reference: p.reference,
    providerId: p.reference,
    provider: "Paystack",
  };
}
export async function queue(d, recipient, subject, body, orderId = null) {
  return d.put("outbox", {
    id: id(),
    recipient,
    subject,
    body,
    orderId,
    created: now(),
    status: "Queued",
  });
}
export async function sendMail(store, e, mail) {
  if (!channels(e).mail || !mail || mail.status === "Sent") return;
  const recipient =
    mail.recipient === "Studio team" ? e.STUDIO_EMAIL : mail.recipient;
  if (!recipient.includes("@")) return;
  let status = "Failed",
    providerId = "";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + e.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": mail.id,
      },
      body: JSON.stringify({
        from: e.MAIL_FROM,
        to: [recipient],
        reply_to: e.STUDIO_EMAIL,
        subject: mail.subject,
        text: mail.body,
      }),
      signal: AbortSignal.timeout(7000),
    });
    if (response.ok) {
      providerId = (await response.json()).id;
      status = "Sent";
    }
  } catch {}
  await store.write(async (d) => {
    const m = await d.get("outbox", mail.id);
    if (m && m.status !== "Sent")
      await d.put("outbox", { ...m, status, providerId, attempted: now() });
  });
}
