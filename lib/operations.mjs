import { check, text, now, id, collections } from "./store.mjs";
import { channels, queue } from "./providers.mjs";
import { dollarPrice, cents } from "./fx.mjs";
const fmt = (amount, c) =>
  c +
  " " +
  amount.toLocaleString("en-US", {
    minimumFractionDigits: c === "USD" ? 2 : 0,
  });
const numeric = (x, min = 0, max = 10000000) => {
  check(
    Number.isSafeInteger(x) && x >= min && x <= max,
    "Invalid amount or quantity.",
  );
  return x;
};
const contact = (v) => {
  const c = text(v, 160, true);
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) ||
      (/^[+0-9 ().-]+$/.test(c) && /^\d{7,15}$/.test(c.replace(/\D/g, ""))),
    "Check your email or phone.",
  );
  return c;
};
const date = (v) => {
  const s = text(v, 10);
  if (s)
    check(
      /^\d{4}-\d\d-\d\d$/.test(s) &&
        Number.isFinite(Date.parse(s)) &&
        new Date(s).toISOString().startsWith(s),
      "Invalid event date.",
    );
  return s;
};
const choose = (v, list) => {
  check(list.includes(v), "Invalid selection.");
  return v;
};
const ref = () => id().slice(0, 12).toUpperCase();
export async function catalogue(d, e, fx) {
  const products = (await d.list("products")).map(({ delivery, ...p }) => ({
    ...p,
    ngn: p.approved ? p.ngn : null,
    usd: p.approved ? dollarPrice(p, fx) : null,
    instant: p.approved && p.kind === "Download" && !!delivery,
  }));
  return {
    products,
    fx,
    events: (await d.list("events")).filter((r) => r.active),
    enabled: channels(e),
  };
}
export async function state(d, e, fx) {
  const result = { enabled: channels(e) };
  await Promise.all(
    collections.map(async (t) => {
      result[t] = (await d.list(t)).slice(0, 500);
    }),
  );
  result.fx = fx;
  result.products = result.products.map((p) => ({
    ...p,
    usd: dollarPrice(p, fx),
  }));
  return result;
}
async function book(d, row) {
  check(
    /^\d{4}-\d\d-\d\dT(10|14|18):00$/.test(row.slot),
    "Choose a date and time.",
  );
  date(row.slot.slice(0, 10));
  if (["Confirmed", "Requested"].includes(row.status)) {
    check(
      new Date(row.slot + ":00+01:00") > new Date(),
      "Choose a future slot.",
    );
    check(
      !(await d.list("bookings")).some(
        (b) =>
          b.slot === row.slot &&
          b.id !== row.id &&
          ["Confirmed", "Requested"].includes(b.status),
      ),
      "That time is already reserved.",
      409,
    );
  }
  return d.put("bookings", row);
}
async function upload(d, r, b) {
  const photos = [];
  check(
    Array.isArray(b.photos) && b.photos.length <= 5,
    "Select up to five photos.",
  );
  for (const photo of b.photos) {
    if (r.photos?.includes(photo)) {
      photos.push(photo);
      continue;
    }
    check(
      typeof photo === "string" &&
        photo.length < 1024000 &&
        /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(photo),
      "Use a smaller photo.",
    );
    const image = Buffer.from(photo.split(",")[1], "base64");
    check(
      image[0] === 255 &&
        image[1] === 216 &&
        image[2] === 255 &&
        image.at(-1) === 217,
      "Invalid photograph.",
    );
    const key = id();
    await d.put("images", {
      id: key,
      owner: r.id,
      bytes: image.toString("base64"),
    });
    photos.push("/api/photo?key=" + key);
  }
  for (const p of r.photos || [])
    if (p.startsWith("/api/photo?key=") && !photos.includes(p))
      await d.remove("images", p.split("=")[1]);
  check(!b.active || photos.length, "Add a cover photo before publishing.");
  return photos;
}
export async function adminEdit(d, b, mails, fx) {
  const t = choose(b.table, collections),
    fresh = b.id === "new";
  check(!fresh || ["events", "plans"].includes(t), "Invalid record.");
  const r = fresh
    ? { id: id(), created: now() }
    : await d.get(t, text(b.id, 90, true));
  check(r, "Not found.", 404);
  const row = { ...r, updated: now() };
  if (t === "events") {
    Object.assign(row, {
      title: text(b.title, 90, true),
      caption: text(b.caption, 140),
      venue: text(b.venue, 140),
      city: text(b.city, 100),
      date: date(b.date),
      story: text(b.story, 1400),
      category: choose(b.category, ["m", "w", "d", "c"]),
      active: b.active === true,
      photos: await upload(d, r, b),
    });
  } else if (t === "plans") {
    Object.assign(row, {
      title: text(b.title, 120, true),
      client: text(b.client, 120, true),
      contact: text(b.contact),
      venue: text(b.venue),
      date: date(b.date),
      time: text(b.time, 8),
      guests: text(b.guests, 60),
      budget: text(b.budget, 90),
      notes: text(b.notes, 4000),
      status: choose(b.status, [
        "Proposed",
        "Planning",
        "Confirmed",
        "Completed",
        "Cancelled",
      ]),
    });
  } else if (t === "products") {
    row.active = !!b.active;
    row.approved = !!b.approved;
    row.ngn = r.id === "sample" ? 0 : numeric(b.ngn, 1, 100000000);
    // USD is derived from the approved NGN price.
    if (r.stock !== null) row.stock = numeric(b.stock);
    if (r.kind === "Download") {
      row.delivery = text(b.delivery, 1200);
      check(
        !row.delivery ||
          (URL.canParse(row.delivery) &&
            /^https:\/\/[^\s]+$/.test(row.delivery)),
        "Enter a valid HTTPS delivery link.",
      );
    }
  } else if (t === "enquiries") {
    row.status = choose(b.status, ["New", "Booked", "Contacted", "Closed"]);
    row.note = text(b.note, 1500);
    if (b.slot) {
      check(
        !(await d.list("bookings")).some(
          (x) => x.enquiryId === r.id && x.status !== "Cancelled",
        ),
        "This enquiry already has a booking.",
      );
      await book(d, {
        id: ref(),
        name: r.name,
        email: r.contact,
        enquiryId: r.id,
        service: r.topic,
        slot: b.slot,
        status: "Requested",
      });
      row.status = "Booked";
    }
  } else if (t === "bookings") {
    row.status = choose(b.status, [
      "Requested",
      "Confirmed",
      "Cancelled",
      "Completed",
    ]);
    row.slot = b.slot;
    await book(d, row);
    if (r.email.includes("@"))
      mails.push(
        await queue(
          d,
          r.email,
          "Your D’Posh appointment",
          "Your appointment is " +
            row.status.toLowerCase() +
            ".\n" +
            row.slot.replace("T", " ") +
            " Lagos time.",
        ),
      );
  } else if (t === "outbox") {
    check(
      r.status !== "Sent" && b.action === "retry",
      "Message already submitted.",
    );
    mails.push(r);
    return { ok: true };
  } else if (t === "orders") {
    if (b.action === "schedule") {
      const services = r.items
        .filter((i) => i.kind === "Booking")
        .map((i) => i.name);
      check(
        services.length && !["Cancelled", "Fulfilled"].includes(r.status),
        "This order cannot be scheduled.",
      );
      await book(d, {
        id: ref(),
        service: services.join(", "),
        orderId: r.id,
        name: r.name,
        email: r.email,
        slot: b.slot,
        status: "Requested",
      });
    } else if (b.action === "fulfil") {
      check(["Paid", "Free"].includes(r.status), "Payment not confirmed.");
      row.status = "Fulfilled";
    } else if (b.action === "cancel") {
      check(r.status === "Requested", "This order already has a payment link.");
      check(
        !(await d.list("bookings")).some(
          (x) =>
            x.orderId === r.id && ["Requested", "Confirmed"].includes(x.status),
        ),
        "Cancel the linked appointment in Bookings first.",
      );
      row.status = "Cancelled";
    } else if (b.action === "approve") {
      check(
        r.status === "Requested",
        "This request has already been reviewed.",
      );
      const lines = [];
      for (const item of r.items) {
        const product = await d.get("products", item.id);
        const unit =
          r.currency === "USD" ? dollarPrice(product, fx) : product.ngn;
        check(
          product.active && product.approved && unit !== null,
          "Approve pricing and availability for each product first.",
        );
        check(
          product.kind !== "Download" || product.delivery,
          "Add the digital delivery link before approval.",
        );
        lines.push({ ...item, price: unit });
      }
      row.items = lines;
      row.total = lines.reduce((n, i) => n + cents(i.price) * i.q, 0) / 100;
      if (r.currency === "USD") row.fx = fx;
      check(
        row.total > 0,
        "Provide free resources via the configured delivery link.",
      );
      row.status = "Approved";
    } else check(false, "Choose an action.");
  } else if (t === "members") {
    row.status = choose(b.status, ["Active", "Cancelled", "Past due"]);
    row.renewal = date(b.renewal);
  } else check(false, "Read only.", 403);
  await d.put(t, row);
  return { id: row.id, ok: true };
}
export async function submit(d, b, shop, e, mails, fx) {
  const request = text(b.request, 40, true);
  check(/^[0-9a-f-]{36}$/.test(request), "Invalid request.");
  const saved = await d.get("requests", request);
  if (saved) return saved.result;
  const name = text(b.name, 80, true),
    email = contact(shop ? b.email : b.contact);
  const info = { id: ref(), name, created: now() };
  let result = { id: info.id },
    subject,
    details,
    confirmation;
  if (!shop) {
    const topic = text(b.topic, 100, true);
    details = text(b.details, 3200, true);
    await d.put("enquiries", {
      ...info,
      topic,
      contact: email,
      details,
      status: "New",
      note: "",
    });
    subject = "Planning enquiry";
    confirmation =
      "Thank you for contacting D’Posh Events. Our team will be in touch to discuss your request.";
  } else {
    check(email.includes("@"), "Provide an email address.");
    const currency = choose(b.currency, ["USD", "NGN"]),
      items = [];
    check(
      b.cart && typeof b.cart === "object" && Object.keys(b.cart).length > 0,
      "Select a product.",
    );
    let total = 0,
      instant = true,
      priced = true;
    for (const [k, q] of Object.entries(b.cart)) {
      const p = await d.get("products", k);
      check(p?.active, "An offer is unavailable. Please reload.", 409);
      numeric(q, 1, k === "centrepiece" ? 20 : 1);
      check(
        p.stock === null || p.stock >= q,
        "Please reduce the number of kits.",
        409,
      );
      check(
        currency !== "USD" || fx,
        "Dollar pricing is temporarily unavailable. Select NGN.",
        409,
      );
      const price = currency === "USD" ? dollarPrice(p, fx) : p.ngn;
      check(price !== null, "Select naira for Lagos products.");
      check(
        (p.approved ? price : null) === b.prices?.[k],
        "Pricing changed. Please reload and review your basket.",
        409,
      );
      if (!p.approved) priced = false;
      if (!p.approved || p.kind !== "Download" || !p.delivery) instant = false;
      total += cents(price) * q;
      items.push({
        id: k,
        q,
        price: p.approved ? price : null,
        name: p.name,
        kind: p.kind,
      });
    }
    total /= 100;
    details = text(b.notes, 600);
    const ready = instant && (total === 0 || channels(e)[currency]);
    const order = {
      ...info,
      email,
      details,
      items,
      currency,
      total: priced ? total : null,
      fx: currency === "USD" ? fx : null,
      status: ready ? (total ? "Approved" : "Free") : "Requested",
      reference: "dp-" + id(),
    };
    await d.put("orders", order);
    subject = "Shop request";
    confirmation =
      "We received your request. We’ll confirm the price and availability before any payment.";
    if (ready && total) result.pay = order.reference;
    if (ready && !total) {
      result.files = await delivery(d, order, e);
      confirmation =
        "Your complimentary download\n" +
        result.files.map((x) => x.url).join("\n");
    }
    details =
      items.map((i) => i.q + " × " + i.name).join("\n") + "\n" + details;
  }
  if (!result.pay && email.includes("@"))
    mails.push(
      await queue(
        d,
        email,
        "D’Posh Events · " + subject + " #" + info.id,
        confirmation,
        shop ? info.id : null,
      ),
    );
  mails.push(
    await queue(
      d,
      "Studio team",
      subject + " #" + info.id,
      name + " · " + email + "\n" + details,
      shop ? info.id : null,
    ),
  );
  await d.put("requests", { id: request, result });
  return result;
}
async function delivery(d, order, e) {
  const files = [];
  for (const item of order.items.filter((i) => i.kind === "Download")) {
    const p = await d.get("products", item.id);
    if (!p.delivery) continue;
    const token = id();
    await d.put("links", {
      id: token,
      url: p.delivery,
      expires: Date.now() + 86400000,
    });
    files.push({ title: p.name, url: e.SITE_URL + "/api/file?key=" + token });
  }
  return files;
}
export async function confirm(d, p, e, mails) {
  const order = (await d.list("orders")).find(
    (o) => o.reference === p.reference,
  );
  if (!order) return;
  check(
    p.amount === cents(order.total) &&
      order.currency === p.currency &&
      order.providerId === p.providerId,
    "Payment details do not match.",
    409,
  );
  if (["Paid", "Fulfilled"].includes(order.status)) return;
  check(order.status === "Awaiting payment", "Order is not payable.", 409);
  order.status = "Paid";
  await d.put("orders", order);
  await d.put("payments", {
    id: id(),
    orderId: order.id,
    provider: p.provider,
    currency: p.currency,
    amount: order.total,
    status: "Paid",
    created: now(),
  });
  for (const i of order.items) {
    if (i.kind === "Membership")
      await d.put("members", {
        id: ref(),
        orderId: order.id,
        name: order.name,
        email: order.email,
        amount: i.price,
        currency: order.currency,
        status: "Active",
        renewal: new Date(Date.now() + 30 * 86400000)
          .toISOString()
          .slice(0, 10),
      });
  }
  const files = await delivery(d, order, e);
  const summary =
    "Payment received · " +
    fmt(order.total, order.currency) +
    "\n" +
    order.items.map((i) => i.q + " × " + i.name).join("\n") +
    "\n" +
    files.map((f) => f.title + " · " + f.url + " (24 hours)").join("\n");
  mails.push(
    await queue(
      d,
      order.email,
      "D’Posh receipt #" + order.id,
      summary,
      order.id,
    ),
  );
  mails.push(
    await queue(d, "Studio team", "Paid order #" + order.id, summary, order.id),
  );
}
