"use strict";
const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const money = (x, c) =>
  x == null
    ? "On request"
    : c +
      " " +
      x.toLocaleString("en-US", {
        minimumFractionDigits: c === "USD" ? 2 : 0,
        maximumFractionDigits: 2,
      });
const stamp = (x) =>
  new Date(x).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const tag = (s) =>
  '<span class="tag ' +
  ([
    "Active",
    "Approved",
    "Paid",
    "Fulfilled",
    "Confirmed",
    "Published",
    "Renewed",
    "Completed",
    "Booked",
  ].includes(s)
    ? "good"
    : ["New", "Requested", "Past due"].includes(s)
      ? "pending"
      : ["Refunded", "Declined", "Cancelled", "Paused"].includes(s)
        ? "bad"
        : "") +
  '">' +
  esc(s) +
  "</span>";
const pageNames = {
  overview: "Overview",
  enquiries: "Enquiries",
  plans: "Client events",
  orders: "Orders",
  bookings: "Bookings",
  members: "Memberships",
  products: "Products",
  events: "Event gallery",
  payments: "Payments",
  outbox: "Outbox",
};
const icons = [
  "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  "M3 4h18v13H9l-6 4zM7 9h10M7 13h6",
  "M4 4h16v16H4zM8 9h8M8 14h5",
  "M4 7h16l1 14H3zM8 9V6a4 4 0 1 1 8 0v3",
  "M3 5h18v16H3zM3 10h18M7 3v4M17 3v4M7 15h3",
  "M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q6 4 0 7M18 14q4 1 3 7",
  "M12 2 2 7v10l10 5 10-5V7zM2 7l10 5 10-5M12 12v10M7 5l10 5",
  "M2 4h20v16H2zM2 18l6-6 4 4 4-6 6 7M9 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0",
  "M2 5h20v14H2zM2 10h20M6 15h4",
  "M2 5h20v14H2zM2 5l10 8 10-8",
];
const headings = {
  enquiries: "Customers",
  products: "Website",
  payments: "Activity",
};
const tables = {
  plans: [
    ["Client event", "Client", "Date", "Stage"],
    (r) => [
      esc(r.title),
      esc(r.client),
      esc(r.date || "To arrange"),
      tag(r.status),
    ],
    "Private briefs, dates, budgets and suppliers",
  ],
  enquiries: [
    ["Client", "Request", "Received", "Status"],
    (r) => [esc(r.name), esc(r.topic), stamp(r.created), tag(r.status)],
    "Event and shop requests",
  ],
  orders: [
    ["Order", "Customer", "Total", "Status"],
    (r) => [
      "#" + r.id + " · " + stamp(r.created),
      esc(r.name),
      money(r.total, r.currency),
      tag(r.status),
    ],
    "Shop requests, approved quotes and payments",
  ],
  bookings: [
    ["Session", "Client", "Lagos time", "Status"],
    (r) => [
      esc(r.service),
      esc(r.name),
      r.slot.replace("T", " · "),
      tag(r.status),
    ],
    "Appointments and dinner requests · All times in Lagos (UTC+1)",
  ],
  members: [
    ["Member", "Monthly fee", "Next renewal", "Status"],
    (r) => [
      esc(r.email),
      money(r.amount, r.currency),
      r.status === "Cancelled" ? "—" : r.renewal,
      tag(r.status),
    ],
    "The Posh Table Circle · Monthly renewals are managed manually",
  ],
  products: [
    ["Offer", "Type", "Price", "Status"],
    (r) => [
      esc(r.name),
      r.kind + (r.stock !== null ? " · " + r.stock + " left" : ""),
      r.ngn
        ? money(r.ngn, "₦") + (r.usd ? " / $" + r.usd.toFixed(2) : "")
        : "Free",
      tag(r.active ? (r.approved ? "Active" : "Quote only") : "Paused"),
    ],
    "Prices, availability and stock for the shop",
  ],
  events: [
    ["Photograph", "Caption", "Category", "Status"],
    (r) => [
      (r.photos?.[0] ? '<img src="' + esc(r.photos[0]) + '" alt="">' : "") +
        esc(r.title),
      esc(r.caption),
      { m: "Milestones", w: "Weddings", c: "Corporate", d: "Details" }[
        r.category
      ],
      tag(r.active ? "Published" : "Draft"),
    ],
    "Publish event stories and photographs in Our work",
  ],
  payments: [
    ["Transaction", "Order", "Amount", "Result"],
    (r) => [
      esc(r.provider) + " · " + stamp(r.created),
      "#" + r.orderId,
      money(r.amount, r.currency),
      tag(r.status),
    ],
    "Verified payments from hosted checkout",
  ],
  outbox: [
    ["Subject", "Recipient", "Created", "Delivery"],
    (r) => [esc(r.subject), esc(r.recipient), stamp(r.created), tag(r.status)],
    "Queued messages, provider submissions and delivery errors. Sent means accepted by the email provider.",
  ],
};
const dialog = $("#editor");
let data,
  setup,
  screen = "overview",
  timer;
function notice(t) {
  clearTimeout(timer);
  $("#notice").textContent = t;
  $("#notice").hidden = false;
  timer = setTimeout(() => ($("#notice").hidden = true), 3500);
}
async function api(path, body) {
  const r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const json = await r.json();
  if (!r.ok) {
    if (r.status === 401 && path !== "login") await start();
    throw Error(json.error || "Request failed.");
  }
  return json;
}
async function start() {
  const session = await api("session");
  if (session.authenticated) return refresh();
  dialog.close();
  data = null;
  $("#content").replaceChildren();
  $("#sheet").replaceChildren();
  $("#workspace").hidden = true;
  $("#gate").hidden = false;
  setup = false;
  $("#welcome").textContent = setup ? "Set up your studio" : "Welcome back";
  $("#authHelp").textContent = setup
    ? "Create a local admin password of at least 10 characters. Keep it somewhere safe for future sign-ins."
    : "Sign in to manage D’Posh Events.";
  if (!session.configured)
    $("#authHelp").textContent =
      "Set ADMIN_PASSWORD in the hosting environment before signing in.";
  $("#repeat").hidden = !setup;
  $("#confirm").required = setup;
  $("#password").autocomplete = setup ? "new-password" : "current-password";
  $("#authButton").textContent = setup ? "Create local admin →" : "Sign in →";
}
$("#login").onsubmit = async (e) => {
  e.preventDefault();
  $("#authError").textContent = "";
  if (setup && $("#password").value !== $("#confirm").value) {
    $("#authError").textContent = "The passwords do not match.";
    return;
  }
  try {
    $("#authButton").disabled = true;
    await api("login", { setup, password: $("#password").value });
    e.target.reset();
    await refresh();
  } catch (e) {
    $("#authError").textContent = e.message;
  } finally {
    $("#authButton").disabled = false;
  }
};
$("#logout").onclick = async () => {
  await api("logout", {});
  location.reload();
};
function menu(open) {
  $("aside").classList.toggle("expanded", open);
  $("#toggle").setAttribute("aria-expanded", open);
  $("#toggle").textContent = open ? "Close" : "Menu";
}
$("#toggle").onclick = () => menu(!$("aside").classList.contains("expanded"));
$("#nav").onclick = () => menu(false);
$("#today").textContent = new Date().toLocaleDateString("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
async function refresh() {
  data = await api("admin");
  $("#gate").hidden = true;
  $("#workspace").hidden = false;
  render();
}
$("#reload").onclick = () =>
  refresh()
    .then(() => notice("Up to date"))
    .catch((e) => notice(e.message));
const link = (url, label) =>
  '<a href="' + url + '" target="_blank" rel="noopener">' + label + " ↗</a>";
const empty = (label, detail, url, cta) =>
  '<div class="empty"><h3>' +
  label +
  "</h3><p>" +
  detail +
  "</p>" +
  (url ? link(url, cta) : "") +
  "</div>";
function overview() {
  const cards = [
    [
      "enquiries",
      "New enquiries",
      data.enquiries.filter((r) => r.status === "New").length,
      "Awaiting a reply",
    ],
    [
      "orders",
      "Orders",
      data.orders.filter((r) => r.status !== "Declined").length,
      "All shop requests",
    ],
    [
      "bookings",
      "Booking requests",
      data.bookings.filter((r) => r.status === "Requested").length,
      "Awaiting confirmation",
    ],
    [
      "members",
      "Active members",
      data.members.filter((r) => r.status === "Active").length,
      "Posh Table Circle",
    ],
  ];
  const feed = ["enquiries", "orders"]
    .flatMap((t) => data[t].map((row) => ({ ...row, t })))
    .sort((a, b) => b.created.localeCompare(a.created))
    .slice(0, 5);
  return (
    '<div class="metrics">' +
    cards
      .map(
        ([t, label, n, note]) =>
          `<a class="metric" href="#${t}"><span>${label}</span><b>${n}</b><small>${note} ↗</small></a>`,
      )
      .join("") +
    "</div>" +
    `<div class="dashboard"><section class="card"><div class="row"><h2>Recent activity</h2><a href="#outbox">View outbox →</a></div>
 ${feed.map((r) => `<button class="activity" data-table="${r.t}" data-id="${r.id}"><span class="initial">${esc(r.name.charAt(0).toUpperCase())}</span><span><b>${esc(r.name)}</b><small>${esc(r.topic || "Order #" + r.id)} · ${stamp(r.created)}</small></span>${tag(r.status)}</button>`).join("") || empty("Ready for your first enquiry", "Send a test request through the planning form or place an order in the shop.", "/#plan", "Open planning form")}
 </section><section class="card"><div class="row"><h2>Revenue</h2><a href="#payments">Payments →</a></div>
 ${["NGN", "USD"]
   .map(
     (c) =>
       `<div class="amount"><b>${c === "NGN" ? "Paystack" : "Stripe"}</b><strong>${money(
         data.payments
           .filter((r) => r.currency === c && r.status !== "Declined")
           .reduce((n, r) => n + r.amount, 0),
         c === "NGN" ? "₦" : "$",
       )}</strong></div>`,
   )
   .join(
     "",
   )}<small>Confirmed payments. Refunds and disputes must be reconciled with each provider.</small></section></div>
 <section class="feature"><h2>Explore the storefront</h2><p>Explore real events or browse the latest collection.</p>${link("/", "Events")}${link("/shop/", "Shop")}${link("/shop/#kitchen", "SoulPot")}</section>`
  );
}
function render() {
  const hash = location.hash.slice(1);
  screen = Object.hasOwn(pageNames, hash) ? hash : "overview";
  $("#nav").innerHTML = Object.entries(pageNames)
    .map(
      ([s, label], i) =>
        `${headings[s] ? '<div class="sidehead">' + headings[s] + "</div>" : ""}<a href="#${s}" ${screen === s ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[i]}"/></svg>${label}</a>`,
    )
    .join("");
  const home = screen === "overview";
  $("#content").innerHTML =
    `<div class="heading"><div><h1>${home ? "Studio overview" : pageNames[screen]}</h1><p>${home ? "Enquiries, bookings and shop activity in one place." : tables[screen][2]}</p></div>${home ? '<a href="/shop/" target="_blank" rel="noopener" class="primary">Open shop ↗</a>' : ""}</div>` +
    (home ? overview() : section());
  if (!home) {
    if (["plans", "events"].includes(screen)) {
      const btn = document.createElement("button");
      btn.className = "primary";
      btn.id = "create";
      btn.textContent =
        screen === "plans" ? "+ Add client event" : "+ Add event";
      btn.onclick = () => openRow(screen, "new");
      $(".heading").append(btn);
    }
    if (screen === "outbox" && !data.enabled.mail)
      $(".heading p").textContent =
        "Email is off. Messages stay queued until you configure Resend and send them.";
    $("#search").oninput = rows;
    $("#filter").onchange = rows;
    rows();
  }
}
function status(r) {
  return (
    r.status ||
    (screen === "products"
      ? r.active
        ? r.approved
          ? "Active"
          : "Quote only"
        : "Paused"
      : r.active
        ? "Published"
        : "Draft")
  );
}
function section() {
  const states = [...new Set(data[screen].map(status))];
  return (
    '<div class="filters"><input id="search" placeholder="Search ' +
    pageNames[screen].toLowerCase() +
    '…" aria-label="Search"><select aria-label="Filter status" id="filter" ' +
    (screen === "outbox" ? "hidden" : "") +
    '><option value="">All statuses</option>' +
    states.map((x) => "<option>" + esc(x) + "</option>").join("") +
    '</select></div><div class="frame" id="list"></div>'
  );
}
function rows() {
  const query = $("#search").value.toLowerCase().trim(),
    filter = $("#filter").value;
  const records = data[screen].filter(
    (r) =>
      (!filter || status(r) === filter) &&
      JSON.stringify(Object.values(r)).toLowerCase().includes(query),
  );
  const [heads, values] = tables[screen];
  $("#list").innerHTML = records.length
    ? `<table><thead><tr>${heads.map((h) => "<th>" + h + "</th>").join("")}<th></th></tr></thead><tbody>${records
        .map(
          (r) =>
            `<tr data-id="${r.id}" data-table="${screen}">${values(r)
              .map((v) => "<td>" + v + "</td>")
              .join("")}<td><button>Open →</button></td></tr>`,
        )
        .join("")}</tbody></table>`
    : data[screen].length
      ? empty("No matches", "Choose a different filter or search term.")
      : screen === "plans"
        ? empty(
            "No client events yet",
            "Choose Add client event to record the first brief.",
          )
        : empty(
            "No " + pageNames[screen].toLowerCase() + " yet",
            "New records will appear here when customers get in touch.",
            screen === "enquiries" ? "/#plan" : "/shop/",
            screen === "enquiries" ? "Start an enquiry" : "Open the shop",
          );
}
const field = (name, label, value = "", type = "text", extra = "required") =>
  `<label>${label}<input name="${name}" value="${esc(value)}" type="${type}" ${extra}></label>`;
const select = (name, label, values, chosen) =>
  `<label>${label}<select name="${name}">${values.map((s) => "<option " + (s === chosen ? "selected" : "") + ">" + s + "</option>").join("")}</select></label>`;
const toggle = (active, label) =>
  `<label class="check"><input type="checkbox" name="active" ${active ? "checked" : ""}>${label}</label>`;
const action = (name, txt, style = "primary") =>
  `<button type="submit" value="${name}" class="${style}">${txt}</button>`;
const note = (text) => '<div class="copy">' + esc(text) + "</div>";
const schedule = (slot = "") =>
  field(
    "day",
    "Date · Lagos time",
    slot.slice(0, 10),
    "date",
    slot ? "required" : "",
  ) + select("time", "Time", ["10:00", "14:00", "18:00"], slot.slice(11));
const fileLinks = (id) =>
  data.downloads
    .filter((f) => f.orderId === id)
    .map((f) =>
      f.expires > Date.now()
        ? '<a download href="/download/' +
          f.token +
          '">Test file · ' +
          esc(f.title) +
          "</a>"
        : "<small>Link expired</small>",
    )
    .join("");
function detail(t, r) {
  const orderLink = r.orderId
    ? '<button type="button" class="secondary" data-table="orders" data-id="' +
      r.orderId +
      '">View order #' +
      r.orderId +
      "</button>"
    : "";
  switch (t) {
    case "products":
      return (
        "<h3>" +
        esc(r.name) +
        "</h3><p>" +
        esc(r.kind) +
        " · Changes apply to new orders only.</p>" +
        toggle(r.active, "Available in shop") +
        (r.id === "sample"
          ? "<p>Free sample</p>"
          : field(
              "ngn",
              "Naira",
              r.ngn,
              "number",
              'min="1" max="100000000" required',
            ) +
            (r.nairaOnly
              ? "<p>Lagos only · priced in naira</p>"
              : data.fx
                ? '<p>USD equivalent · <strong id="converted">$' +
                  r.usd.toFixed(2) +
                  "</strong><br>₦" +
                  data.fx.rate +
                  " per dollar · " +
                  esc(data.fx.date) +
                  "</p>"
                : "<p>Dollar pricing temporarily unavailable.</p>")) +
        (r.stock !== null
          ? field(
              "stock",
              "Kits in stock",
              r.stock,
              "number",
              'min="0" max="9999" required',
            )
          : "") +
        toggle(r.approved, "Approve this price for customers").replace(
          'name="active"',
          'name="approved"',
        ) +
        (r.kind === "Download"
          ? optional("delivery", "HTTPS delivery link", r.delivery, "url")
          : "") +
        action("save", "Save offer")
      );
    case "events":
      return gallery(r);
    case "plans":
      return plan(r);
    case "enquiries":
      return (
        note(r.name + " · " + r.contact) +
        '<div class="card">' +
        note(r.details) +
        "</div>" +
        select(
          "status",
          "Enquiry status",
          ["New", "Contacted", "Booked", "Closed"],
          r.status,
        ) +
        '<label>Internal notes<textarea name="note" maxlength="1500">' +
        esc(r.note) +
        "</textarea></label>" +
        (data.bookings.some(
          (x) => x.enquiryId === r.id && x.status !== "Cancelled",
        )
          ? "<p>Manage the appointment in Bookings.</p>"
          : "<p>Optional · Add a planning appointment to mark this enquiry booked.</p>" +
            schedule()) +
        action("save", "Save enquiry")
      );
    case "orders":
      return orderView(r);
    case "bookings":
      return (
        note(r.service + "\n" + r.name + " · " + r.email) +
        (["Cancelled", "Completed"].includes(r.status)
          ? note(r.slot.replace("T", " ") + " Lagos · " + r.status)
          : schedule(r.slot) +
            select(
              "status",
              "Booking status",
              ["Requested", "Confirmed", "Completed", "Cancelled"],
              r.status,
            ) +
            action("save", "Save booking")) +
        orderLink
      );
    case "payments":
      return (
        note(
          r.provider +
            " · " +
            r.status +
            "\n" +
            stamp(r.created) +
            "\n" +
            money(r.amount, r.currency),
        ) + orderLink
      );
    case "members":
      return (
        note(r.name + " · " + r.email) +
        note(money(r.amount, r.currency) + " per month") +
        select(
          "status",
          "Membership",
          ["Active", "Past due", "Cancelled"],
          r.status,
        ) +
        optional("renewal", "Renewal date", r.renewal, "date") +
        action("save", "Save membership") +
        orderLink
      );
    case "outbox":
      return (
        "<h3>" +
        esc(r.subject) +
        "</h3>" +
        note("To " + r.recipient + " · " + stamp(r.created)) +
        tag(r.status) +
        "<div class='card'>" +
        note(r.body) +
        "</div>" +
        (r.status !== "Sent" &&
        data.enabled.mail &&
        (r.recipient === "Studio team" || r.recipient.includes("@"))
          ? action("retry", "Send email")
          : "") +
        orderLink
      );
  }
}
function openRow(t, id, seed = {}) {
  const row =
    id === "new"
      ? { id: "new", ...seed }
      : data[t].find((r) => String(r.id) === id);
  $("#sheet").innerHTML =
    '<div class="titlebar"><h2>' +
    (id === "new"
      ? t === "plans"
        ? "Add client event"
        : "Add event"
      : pageNames[t]) +
    (typeof row.id === "number" ? " · #" + row.id : "") +
    '</h2><button type="button" aria-label="Close" id="close">×</button></div><form id="edit">' +
    detail(t, row) +
    '<div class="error" role="alert" id="saveError"></div></form>';
  $("#close").onclick = () => dialog.close();
  if (t === "events") photosEditor(row);
  if (t === "products" && $("#converted")) {
    const input = $('#edit [name="ngn"]');
    input.oninput = () =>
      ($("#converted").textContent = input.value
        ? "$" +
          (Math.round((+input.value * 100) / data.fx.rate) / 100).toFixed(2)
        : "—");
  }
  if (id !== "new" && ["enquiries", "plans"].includes(t)) {
    const next = document.createElement("button");
    next.id = "createRelated";
    next.type = "button";
    next.className = "secondary";
    const planning = t === "enquiries";
    next.textContent = planning
      ? "Create client event"
      : "Create gallery draft";
    next.onclick = () => {
      if (planning)
        openRow("plans", "new", {
          client: row.name,
          contact: row.contact,
          title: row.topic,
          notes: row.details,
        });
      else
        openRow("events", "new", {
          venue: row.venue,
          date: row.date,
          active: false,
        });
    };
    $("#edit").append(next);
  }
  $("#edit").onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.submitter;
    if (!btn) return;
    const form = new FormData(e.target),
      act = btn.value;
    if (act === "cancel" && !confirm("Cancel this order request?")) return;
    if (
      act === "invoice" &&
      !confirm(
        "Create a payment link for the approved total and queue it for the customer?",
      )
    )
      return;
    const payload = {
      table: t,
      id: row.id,
      action: act,
      ...Object.fromEntries(form),
      active: form.has("active"),
    };
    if (t === "events") payload.photos = e.target.readPhotos();
    if (t === "products") payload.approved = form.has("approved");
    if (payload.day) payload.slot = payload.day + "T" + payload.time;
    for (const key of ["ngn", "stock"])
      if (key in payload) payload[key] = Number(payload[key]);
    const buttons = e.target.querySelectorAll("button");
    buttons.forEach((b) => (b.disabled = true));
    try {
      await api("admin", payload);
      dialog.close();
      await refresh();
      if (id === "new" && screen !== t) location.hash = t;
      notice("Saved");
    } catch (err) {
      if ($("#saveError")) $("#saveError").textContent = err.message;
      else notice(err.message);
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  };
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-table]");
  if (el) openRow(el.dataset.table, el.dataset.id);
});
window.addEventListener("hashchange", () => {
  if (data) {
    dialog.close();
    menu(false);
    render();
    window.scrollTo(0, 0);
  }
});
window.addEventListener("focus", () => {
  if (data && !dialog.open && !$("#search")?.value && !$("#filter")?.value)
    refresh().catch((e) => notice(e.message));
});
start().catch((e) => {
  $("#gate").hidden = false;
  notice(e.message);
});
function photosEditor(row) {
  let photos = [...(row.photos || [])];
  const form = $("#edit"),
    list = $("#photoList"),
    pick = $("#uploads");
  const render = () => {
    list.replaceChildren();
    photos.forEach((p, i) => {
      const div = document.createElement("div"),
        img = new Image();
      img.src = p;
      img.alt = "Event image " + (i + 1);
      div.append(img);
      if (i) {
        const cover = document.createElement("button");
        cover.type = "button";
        cover.textContent = "Make cover";
        cover.onclick = () => {
          photos.splice(i, 1);
          photos.unshift(p);
          render();
        };
        div.append(cover);
      }
      const del = document.createElement("button");
      del.type = "button";
      del.textContent = "Remove";
      del.onclick = () => {
        photos.splice(i, 1);
        render();
      };
      div.append(del);
      list.append(div);
    });
    form.readPhotos = () => photos;
  };
  render();
  pick.onchange = async () => {
    const save = $("#edit [value=save]");
    save.disabled = true;
    pick.disabled = true;
    $("#saveError").textContent = "";
    try {
      for (const file of pick.files) {
        if (photos.length >= 5) throw Error("Choose up to five photos.");
        if (
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 24000000
        )
          throw Error("Choose JPG, PNG or WebP images under 24 MB each.");
        const bitmap = await createImageBitmap(file);
        try {
          const canvas = document.createElement("canvas");
          const factor = Math.min(
            1,
            1600 / Math.max(bitmap.width, bitmap.height),
          );
          canvas.width = Math.max(1, Math.round(bitmap.width * factor));
          canvas.height = Math.max(1, Math.round(bitmap.height * factor));
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          let jpg;
          for (const q of [0.85, 0.73, 0.62, 0.48, 0.35]) {
            jpg = canvas.toDataURL("image/jpeg", q);
            if (jpg.length < 760000) break;
          }
          if (jpg.length >= 760000)
            throw Error("This image is too large. Choose a smaller photo.");
          photos.push(jpg);
          render();
        } finally {
          bitmap.close();
        }
      }
    } catch (e) {
      $("#saveError").textContent = e.message;
    } finally {
      pick.value = "";
      pick.disabled = false;
      save.disabled = false;
    }
  };
}
const optional = (name, label, value, type = "text") =>
  field(name, label, value, type, "");
function gallery(r) {
  const cats = {
    w: "Wedding",
    c: "Corporate",
    m: "Milestone or dinner",
    d: "Details",
  };
  return (
    "<p>Only published events appear in Our work. Use public details and photos approved by your client.</p>" +
    field("title", "Event title", r.title) +
    '<label>Category<select name="category">' +
    Object.entries(cats)
      .map(
        ([v, l]) =>
          '<option value="' +
          v +
          '" ' +
          (r.category === v ? "selected" : "") +
          ">" +
          l +
          "</option>",
      )
      .join("") +
    "</select></label>" +
    optional("date", "Event date", r.date, "date") +
    optional("city", "City", r.city) +
    optional("venue", "Venue", r.venue) +
    optional("caption", "Photo caption", r.caption) +
    '<label>Event story<textarea name="story" maxlength="1400">' +
    esc(r.story) +
    '</textarea></label><label>Photographs · up to five<input id="uploads" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><small>The first photo is the cover. Images are resized before upload.</small><div id="photoList"></div>' +
    toggle(r.active, "Publish in Our work") +
    action("save", "Save event")
  );
}
function plan(r) {
  return (
    "<p>Private to the planning team. Publishing photos is a separate step in Event gallery.</p>" +
    field("title", "Event name", r.title) +
    field("client", "Client name", r.client) +
    optional("contact", "Phone or email", r.contact) +
    optional("date", "Event date", r.date, "date") +
    optional("time", "Start time at venue", r.time, "time") +
    optional("venue", "Venue and city", r.venue) +
    optional("guests", "Expected guests", r.guests) +
    optional("budget", "Budget and currency", r.budget) +
    select(
      "status",
      "Planning stage",
      ["Proposed", "Planning", "Confirmed", "Completed", "Cancelled"],
      r.status,
    ) +
    '<label>Private brief, suppliers and next steps<textarea name="notes" maxlength="4000">' +
    esc(r.notes) +
    "</textarea></label>" +
    action("save", "Save client event")
  );
}
function orderView(r) {
  const label = r.items.some((i) => i.kind === "Membership")
    ? "Membership covers one month. Any renewal needs a new payment."
    : "";
  const buttons = [];
  if (r.status === "Requested")
    buttons.push(
      action("approve", "Approve current prices"),
      action("cancel", "Cancel request", "warn"),
    );
  if (["Approved", "Creating link"].includes(r.status)) {
    if (data.enabled[r.currency])
      buttons.push(action("invoice", "Create payment link"));
    else
      buttons.push(
        "<p>Configure email and " +
          (r.currency === "USD" ? "Stripe" : "Paystack") +
          " to issue a payment link.</p>",
      );
  }
  if (r.url && r.status === "Awaiting payment")
    buttons.push(
      '<a href="' +
        esc(r.url) +
        '" rel="noreferrer" target="_blank">Open payment link ↗</a>',
    );
  if (
    r.items.some((i) => i.kind === "Booking") &&
    !["Cancelled", "Fulfilled"].includes(r.status)
  ) {
    buttons.push(
      "<section><h3>Planning appointment</h3>" +
        schedule() +
        action("schedule", "Reserve appointment") +
        "<p>Review and confirm in Bookings.</p></section>",
    );
  }
  if (["Paid", "Free"].includes(r.status))
    buttons.push(action("fulfil", "Mark fulfilled"));
  return (
    note("#" + r.id + " · " + r.name + " · " + r.email) +
    "<p>" +
    stamp(r.created) +
    " · " +
    tag(r.status) +
    "</p>" +
    r.items
      .map(
        (i) =>
          '<div class="row"><span>' +
          i.q +
          " × " +
          esc(i.name) +
          "</span><b>" +
          money(i.price === null ? null : i.price * i.q, r.currency) +
          "</b></div>",
      )
      .join("") +
    "<h3>Order total · " +
    money(r.total, r.currency) +
    "</h3>" +
    note(r.details) +
    "<small>" +
    label +
    '</small><div class="actions">' +
    buttons.join("") +
    "</div>"
  );
}
