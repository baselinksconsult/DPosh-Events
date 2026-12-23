"use strict";
const $ = (selector) => document.querySelector(selector);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const menu = $("#menu"),
  mobile = $("#mobile");
function toggleMenu(open) {
  menu.classList.toggle("open", open);
  mobile.setAttribute("aria-expanded", open);
  mobile.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}
mobile.onclick = () => toggleMenu(!menu.classList.contains("open"));
document.addEventListener("click", (event) => {
  if (!mobile.contains(event.target) && !event.target.closest(".menu-currency"))
    toggleMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.classList.contains("open")) {
    toggleMenu(false);
    mobile.focus();
  }
});
mobile.addEventListener("keydown", (e) => {
  if (e.key === "Tab" && !e.shiftKey && menu.classList.contains("open")) {
    e.preventDefault();
    menu.querySelector("a").focus();
  }
});
document.addEventListener("focusin", (e) => {
  if (!e.target.closest(".mast")) toggleMenu(false);
});
all("dialog").forEach((dialog) => {
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dialog.close();
  });
});

// Photo controls work with touch, keyboard and mouse.
function swipe(el, step) {
  let start;
  el.addEventListener(
    "touchstart",
    (e) => {
      start = e.touches[0];
    },
    { passive: true },
  );
  el.addEventListener(
    "touchend",
    (e) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.clientX,
        dy = e.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5)
        step(dx < 0 ? 1 : -1);
      start = null;
    },
    { passive: true },
  );
  el.querySelectorAll("[data-step]").forEach(
    (b) => (b.onclick = () => step(Number(b.dataset.step))),
  );
  el.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      step(e.key === "ArrowLeft" ? -1 : 1);
    }
  });
}
const lightbox = $("#lightbox");
let group = [],
  current = 0;
function view(step) {
  current = (current + step + group.length) % group.length;
  const selected = group[current];
  lightbox.querySelector("img").src = selected.querySelector("img").src;
  lightbox.querySelector("img").alt = selected.dataset.caption;
  lightbox.querySelector("span").textContent = selected.dataset.caption;
  lightbox
    .querySelectorAll("[data-step]")
    .forEach((b) => (b.hidden = group.length < 2));
}
swipe(lightbox, view);
all(".photo").forEach(
  (photo) =>
    (photo.onclick = () => {
      const parent = photo.closest("#feats,#grid,.strip6,#work");
      group = [...parent.querySelectorAll(".photo")].filter(
        (b) => !b.closest("[hidden]"),
      );
      current = group.indexOf(photo);
      view(0);
      lightbox.showModal();
    }),
);
if ($("#showcase")) {
  const slides = all("#showcase > img");
  let index = 0;
  const stage = $("#showcase"),
    control = $("#rotate"),
    reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reduced.matches,
    visible = true,
    timer;
  slides.forEach((s, i) => {
    s.hidden = false;
    s.setAttribute("aria-hidden", String(i !== 0));
  });
  function run() {
    clearTimeout(timer);
    const playing = visible && !document.hidden && !paused;
    stage.classList.toggle("playing", playing);
    control.setAttribute(
      "aria-label",
      paused ? "Play slideshow" : "Pause slideshow",
    );
    control
      .querySelector("path")
      .setAttribute("d", paused ? "M7 4l12 8-12 8Z" : "M9 5v14M15 5v14");
    $(".caption").setAttribute("aria-live", paused ? "polite" : "off");
    if (playing) timer = setTimeout(() => advance(1), 6500);
  }
  control.onclick = () => {
    paused = !paused;
    run();
  };
  document.addEventListener("visibilitychange", run);
  reduced.addEventListener("change", () => {
    paused = reduced.matches;
    run();
  });
  if ("IntersectionObserver" in window)
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      run();
    }).observe(stage);
  function advance(delta) {
    slides[index].setAttribute("aria-hidden", "true");
    index = (index + delta + slides.length) % slides.length;
    const image = slides[index];
    image.setAttribute("aria-hidden", "false");
    $("#active").textContent = String(index + 1).padStart(2, "0");
    $(".track b").style.width = ((index + 1) / slides.length) * 100 + "%";
    $(".caption span").textContent = image.dataset.name;
    $(".caption span+span").textContent = image.dataset.city;
    if (!reduced.matches)
      $(".caption").animate(
        [
          { opacity: 0, translate: "0 6px" },
          { opacity: 1, translate: "0 0" },
        ],
        { duration: 540, easing: "ease-out" },
      );
    run();
  }
  swipe(stage, (delta) => {
    paused = true;
    advance(delta);
  });
  run();
  $("#filt").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    all("#filt button").forEach((t) => t.setAttribute("aria-pressed", t === b));
    all("#grid figure").forEach(
      (t) =>
        (t.hidden =
          t.dataset.disabled === "yes" ||
          (b.dataset.k !== "a" && t.dataset.k !== b.dataset.k)),
    );
    $("#wn").textContent = "(" + all("#grid figure:not([hidden])").length + ")";
  };
  function clocks() {
    all(".clock").forEach((el) => {
      el.textContent = new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: el.dataset.tz,
        timeZoneName: "short",
      }).format(new Date());
    });
  }
  clocks();
  setInterval(clocks, 30000);
}

// Build a local draft. Only the visitor can open a messaging app and send it.
const review = $("#review");
function preview(subject, text) {
  $("#summary").textContent = text;
  openDraft(subject);
  $(".copy").textContent = "Copy message";
  review.showModal();
  review.scrollTop = 0;
}
$(".copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("#summary").textContent);
    $(".copy").textContent = "Copied";
  } catch {
    const range = document.createRange();
    range.selectNodeContents($("#summary"));
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    $(".copy").textContent = "Select Copy in your browser";
  }
};
all("[data-request]").forEach(
  (b) =>
    (b.onclick = (e) => {
      e.preventDefault();
      preview(
        "The Celebration Handbook",
        "Hello D’Posh Events, " + b.dataset.request,
      );
    }),
);
if ($("#f")) {
  const phone = $("#phone"),
    email = $("#email"),
    nameField = $("#name");
  const value = (id) => $("#" + id).value.trim();
  all("[data-palette]").forEach(
    (a) =>
      (a.onclick = () => {
        const notes = $("#notes");
        const details = notes.value.replace(/^Colour palette: .*\n?/m, "");
        notes.value = "Colour palette: " + a.dataset.palette + "\n" + details;
        $("#formHelp").textContent =
          a.dataset.palette +
          " added to your notes. You can edit this before sending.";
      }),
  );
  $("#f").oninput = () =>
    [phone, email, nameField].forEach((el) => el.setCustomValidity(""));
  $("#f").onsubmit = (e) => {
    e.preventDefault();
    if (!value("name")) nameField.setCustomValidity("Please enter your name.");
    if (!value("phone") && !value("email"))
      phone.setCustomValidity("Add a phone number or an email address.");
    if (
      value("phone") &&
      (!/^[+()0-9 .-]+$/.test(value("phone")) ||
        !/^[0-9]{7,15}$/.test(value("phone").replace(/\D/g, "")))
    )
      phone.setCustomValidity("Please check your phone number.");
    if (!e.target.reportValidity()) return;
    const type = $("#types input:checked").value;
    const lines = [
      "Hello D’Posh Events, I’d like to arrange a planning call.",
      "Name: " + value("name"),
      value("phone") && "Phone: " + value("phone"),
      value("email") && "Email: " + value("email"),
      "Event: " + type,
      "City: " + value("city"),
      "Based in: " + value("base"),
      value("date") && "Month: " + value("date"),
      "Guests: " + value("guests"),
      "Help: " + value("level"),
      value("notes"),
    ];
    preview("Planning enquiry – " + type, lines.filter(Boolean).join("\n"));
  };
}

// Store only product IDs, quantities and currency. Draft prices stay on screen.
const products = JSON.parse($("#catalogue").textContent);
const basket = $("#basket"),
  storageKey = "dposh-basket-v1";
const cart = Object.create(null);
const maxQty = (id) => (id === "centrepiece" ? 20 : 1);
let fx = null,
  currency = "NGN",
  timeout;
function compatible(c) {
  return (
    c === "NGN" || Object.keys(cart).every((id) => !products[id].nairaOnly)
  );
}
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    for (const [id, qty] of Object.entries(saved.cart || {})) {
      if (Object.hasOwn(products, id) && Number.isSafeInteger(qty) && qty > 0)
        cart[id] = Math.min(qty, maxQty(id));
    }
    currency = saved.currency === "USD" && compatible("USD") ? "USD" : "NGN";
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
}
function format(amount) {
  return (
    (currency === "NGN" ? "₦" : "$") +
    amount.toLocaleString("en-US", {
      minimumFractionDigits: currency === "USD" ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}
function price(id) {
  return products[id][currency.toLowerCase()];
}
function shown(id) {
  const amount = price(id);
  if (id === "sample") return "Free";
  if (currency === "USD" && products[id].nairaOnly) return "NGN only";
  if (!products[id].approved) return "On request";
  if (amount === null) return "USD unavailable";
  if (!amount) return "Free";
  return (
    format(amount) +
    (id === "circle" ? " / month" : id === "intimate" ? " deposit" : "")
  );
}
function notify(message) {
  const toast = $(".toast");
  toast.querySelector("span").textContent = message;
  toast.hidden = false;
  clearTimeout(timeout);
  timeout = setTimeout(() => (toast.hidden = true), 3400);
}
function draw() {
  if (ready && !fx && currency === "USD") currency = "NGN";
  const rateNote = fx
    ? "US$1 = ₦" +
      fx.rate.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
      }) +
      " · " +
      new Date(fx.date).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }) +
      " · Frankfurter reference rate"
    : "Dollar pricing is temporarily unavailable.";
  if ($("#fxRate")) {
    $("#fxRate").hidden = !ready || (currency !== "USD" && !!fx);
    $("#fxRate").textContent = rateNote;
  }
  all('[data-c="USD"]').forEach((b) => (b.disabled = !ready || !fx));
  const ids = Object.keys(cart);
  const count = ids.reduce((s, id) => s + cart[id], 0);
  $("#cc").hidden = !count;
  $("#cc").textContent = count;
  $(".bag").setAttribute("aria-label", "Open basket, " + count + " items");
  all("[data-c]").forEach((b) =>
    b.setAttribute("aria-pressed", b.dataset.c === currency),
  );
  all("[data-price]").forEach(
    (el) => (el.textContent = shown(el.dataset.price)),
  );
  all("[data-add]").forEach((b) => {
    const id = b.dataset.add;
    b.dataset.label ??= b.textContent;
    b.classList.toggle("done", !!cart[id]);
    b.textContent = cart[id]
      ? "View basket"
      : currency === "USD" && products[id].nairaOnly
        ? "Use NGN"
        : b.dataset.label;
    b.disabled =
      !cart[id] && (!ready || !products[id].active || products[id].stock === 0);
    if (b.disabled) b.textContent = ready ? "Unavailable" : "Loading…";
    b.setAttribute("aria-label", b.textContent + " · " + products[id].n);
  });
  $("#lines").innerHTML = ids.length
    ? ids
        .map((id) => {
          const p = products[id],
            qty = cart[id];
          const controls =
            maxQty(id) > 1
              ? `<button data-q="-1" aria-label="One less">−</button>${qty}<button data-q="1" aria-label="One more" ${qty === maxQty(id) ? "disabled" : ""}>+</button>`
              : "";
          return `<div class="line" data-id="${id}"><div><b>${p.n}</b><small>${p.t}</small></div>
     <div>${qty > 1 && price(id) != null ? format(price(id) * qty) : shown(id)}<div class="qty">${controls}<button class="remove" data-q="0" aria-label="Remove ${p.n}">Remove</button></div></div></div>`;
        })
        .join("")
    : '<p>Your basket is empty.</p><a class="browse" href="' +
      (document.body.classList.contains("shop") ? "#season" : "/shop#season") +
      '">Browse the shop ↗</a>';
  const once = ids.filter((id) => !["circle", "intimate"].includes(id));
  const total = once.reduce((s, id) => s + price(id) * cart[id], 0);
  $("#totals").innerHTML = [
    once.length && [
      "One-time estimate",
      once.some((id) => price(id) == null)
        ? "Quote requested"
        : total
          ? format(total)
          : "Free",
    ],
    cart.circle && ["Monthly membership", shown("circle")],
    cart.intimate && ["Dinner deposit", shown("intimate")],
  ]
    .filter(Boolean)
    .map(
      ([text, amount]) =>
        "<div><span>" + text + "</span><b>" + amount + "</b></div>",
    )
    .join("");
  $("#basketForm").hidden = !count;
  $("#currencyNote").textContent = compatible("USD")
    ? currency === "USD"
      ? rateNote
      : ""
    : "Lagos-only items require naira. Remove them to switch to dollars.";
}
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ currency, cart }));
  } catch {}
  draw();
}
function showCart() {
  $(".toast").hidden = true;
  if (!basket.open) basket.showModal();
}
$(".bag").onclick = showCart;
$(".toast button").onclick = showCart;
all("[data-c]").forEach(
  (b) =>
    (b.onclick = () => {
      if (!compatible(b.dataset.c)) {
        showCart();
        $("#currencyNote").scrollIntoView({ block: "nearest" });
        return;
      }
      currency = b.dataset.c;
      save();
      if (currency === "USD" && fx && $("#fxRate") && !basket.open)
        notify($("#fxRate").textContent);
    }),
);
all("[data-add]").forEach(
  (b) =>
    (b.onclick = () => {
      const id = b.dataset.add;
      if (cart[id]) return showCart();
      if (currency === "USD" && products[id].nairaOnly) {
        currency = "NGN";
        save();
        notify("Switched to naira. Select Add to continue.");
        return;
      }
      cart[id] = 1;
      save();
      notify(products[id].n + " added");
    }),
);
$("#lines").onclick = (e) => {
  if (e.target.closest(".browse")) {
    basket.close();
    return;
  }
  const button = e.target.closest("[data-q]");
  if (!button) return;
  const id = button.closest(".line").dataset.id;
  const amount = Number(button.dataset.q);
  if (!amount || cart[id] + amount < 1) delete cart[id];
  else cart[id] = Math.min(maxQty(id), cart[id] + amount);
  save();
  (
    $('#lines [data-id="' + id + '"] [data-q="' + amount + '"]:enabled') ||
    $("#lines button") ||
    $(".browse")
  ).focus();
};
$("#customer").oninput = (e) => e.target.setCustomValidity("");
$("#basketForm").onsubmit = (e) => {
  e.preventDefault();
  const customer = $("#customer").value.trim();
  if (!customer) {
    $("#customer").setCustomValidity("Please enter your name.");
    $("#customer").reportValidity();
    return;
  }
  if (!Object.keys(cart).length || !compatible(currency)) return;
  if (
    !ready ||
    Object.keys(cart).some(
      (id) =>
        !products[id].active ||
        (products[id].stock !== null && cart[id] > products[id].stock),
    )
  ) {
    $("#currencyNote").textContent =
      "Check availability and remove unavailable items or reduce the quantity.";
    return;
  }
  const items = Object.keys(cart).map(
    (id) => "• " + products[id].n + (cart[id] > 1 ? " × " + cart[id] : ""),
  );
  preview(
    "Shop enquiry",
    [
      "Hello D’Posh Events, my name is " + customer + ".",
      "Order request in " + currency + " for the following items.",
      ...items,
      $("#requests").value.trim(),
    ]
      .filter(Boolean)
      .join("\n"),
  );
};
function refresh() {
  for (const id in cart) delete cart[id];
  restore();
  draw();
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted) refresh();
});
window.addEventListener("storage", (e) => {
  if (e.key === storageKey) refresh();
});

restore();
// The API determines which payment methods are available.
const localForm = $("#localForm"),
  result = $("#localResult"),
  choices = $("#localFields");
let enabled = {},
  draft,
  ready = false;
async function request(url, payload) {
  const r = await fetch(
    "/api/" + url,
    payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : { cache: "no-store" },
  );
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "Please try again.");
  return data;
}
function openDraft(subject) {
  const shop = subject === "Shop enquiry",
    handbook = subject === "The Celebration Handbook";
  draft = {
    request: crypto.randomUUID(),
    topic: subject,
    details: $("#summary").textContent,
  };
  const fields = [];
  result.textContent = "";
  localForm.hidden = false;
  $("#reviewTitle").textContent = shop
    ? "Review your basket"
    : "Review enquiry";
  $("#sendLocal").textContent = shop ? "Request a quote" : "Send enquiry";
  if (handbook)
    fields.push(
      '<label>Your name<input name="customerName" required maxlength="80"></label>',
    );
  if (shop || handbook)
    fields.push(
      '<label>Your email<input type="email" name="email" placeholder="you@example.com" required maxlength="150"></label>',
    );
  if (!shop && !handbook) {
    draft.name = $("#name").value.trim();
    draft.contact = $("#email").value.trim() || $("#phone").value.trim();
  }
  if (shop) {
    const ids = Object.keys(cart);
    const prices = Object.fromEntries(ids.map((id) => [id, price(id)]));
    const total = ids.reduce((n, id) => n + cart[id] * prices[id], 0);
    Object.assign(draft, {
      name: $("#customer").value.trim(),
      notes: $("#requests").value.trim(),
      currency,
      cart: { ...cart },
      prices,
      total,
    });
    const instant =
      ids.every((id) => products[id].instant) &&
      (total === 0 || enabled[currency]);
    if (cart.centrepiece)
      fields.push(
        '<label>Delivery area in Lagos<input required name="area" maxlength="100"></label>',
      );
    if (cart.intimate)
      fields.push(
        '<label>Number of guests<input type="number" name="guests" required min="6" max="14"></label>',
      );
    if (ids.some((id) => products[id].kind === "Booking"))
      fields.push(
        '<label>Preferred date<input type="date" name="day" required min="' +
          new Date().toISOString().slice(0, 10) +
          '"></label><label>Preferred time and time zone<input name="time" maxlength="80" required></label>',
      );
    if (cart.circle)
      fields.push(
        "<p>Membership is billed one month at a time. There is no automatic renewal.</p>",
      );
    if (instant) {
      $("#sendLocal").textContent = total
        ? "Continue to payment · " + format(total)
        : "Get your download";
    } else
      fields.push(
        "<p>We’ll review your request and confirm availability and the final price before payment.</p>",
      );
  }
  choices.innerHTML = fields.join("");
}
localForm.onsubmit = async (e) => {
  e.preventDefault();
  const data = new FormData(localForm),
    button = $("#sendLocal");
  const shop = !!draft.cart;
  const payload = { ...draft };
  if (data.has("email")) payload.contact = payload.email = data.get("email");
  if (data.has("customerName")) payload.name = data.get("customerName");
  if (shop) {
    if (!ready) {
      result.textContent = "Reload and check your basket.";
      return;
    }
    payload.notes = [
      draft.notes,
      data.get("area"),
      data.get("guests") && data.get("guests") + " guests",
      data.get("day"),
      data.get("time"),
    ]
      .filter(Boolean)
      .join("\n");
  }
  button.disabled = true;
  result.textContent = "Submitting…";
  try {
    const saved = await request(shop ? "checkout" : "enquiries", payload);
    if (saved.url) {
      sessionStorage.setItem("pendingBasket", JSON.stringify(payload.cart));
      location.assign(saved.url);
      return;
    }
    localForm.hidden = true;
    result.textContent = shop
      ? "Your request #" + saved.id + " was received."
      : "Thank you. We’ve received enquiry #" + saved.id + ".";
    if (shop) {
      for (const id of Object.keys(payload.cart)) delete cart[id];
      $("#basketForm").reset();
      save();
      for (const f of saved.files || []) {
        const a = document.createElement("a");
        a.href = f.url;
        a.textContent = "Download " + f.title;
        result.append(a);
      }
    } else if (
      typeof document.querySelector("#f")?.reset === "function" &&
      draft.topic !== "The Celebration Handbook"
    )
      $("#f").reset();
    review.scrollTop = 0;
  } catch (err) {
    result.textContent = err.message || "Could not send. Please try again.";
  } finally {
    button.disabled = false;
    result.scrollIntoView({ block: "nearest" });
  }
};
let lastGallery;
async function syncCatalogue() {
  try {
    const data = await request("catalogue");
    for (const p of data.products) {
      if (!products[p.id]) continue;
      Object.assign(products[p.id], p);
    }
    enabled = data.enabled;
    fx = data.fx;
    if ($("#grid") && JSON.stringify(data.events) !== lastGallery) {
      showEvents(data.events);
      lastGallery = JSON.stringify(data.events);
    }
    ready = true;
    draw();
  } catch {
    ready = false;
    if ($("#grid"))
      $("#grid").textContent = "Please reload to see our latest work.";
    notify("Shop unavailable. Please contact us directly.");
  }
}
syncCatalogue();
window.addEventListener("focus", syncCatalogue);
function showEvents(events) {
  const grid = $("#grid");
  grid.replaceChildren();
  if (!events.length) grid.textContent = "More event stories coming soon.";
  events.forEach((item) => {
    const f = document.createElement("figure"),
      cap = document.createElement("figcaption");
    f.dataset.k = item.category;
    const title = document.createElement("b");
    title.textContent = item.title;
    const sub = document.createElement("span");
    sub.textContent = item.caption || item.city;
    cap.append(title, sub);
    const info = [
      item.date
        ? new Date(item.date + "T12:00:00Z").toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          })
        : "",
      item.venue,
      item.city,
    ]
      .filter(Boolean)
      .join(" · ");
    const photo = document.createElement("button");
    photo.type = "button";
    photo.className = "photo";
    const img = new Image();
    img.alt = item.title;
    img.src = item.photos[0];
    img.loading = "lazy";
    photo.append(img);
    if (item.photos.length > 1) {
      const badge = document.createElement("span");
      badge.textContent = item.photos.length + " photos";
      photo.append(badge);
    }
    photo.onclick = () => {
      const nodes = [...grid.querySelectorAll("figure:not([hidden])")];
      group = nodes.flatMap((n) => n.album);
      current = group.indexOf(f.album[0]);
      view(0);
      lightbox.showModal();
    };
    f.album = item.photos.map((url, i) => {
      const slide = document.createElement("div");
      const image = new Image();
      image.loading = "lazy";
      image.src = url;
      slide.append(image);
      slide.dataset.caption = [
        item.title,
        info || item.caption,
        item.photos.length > 1 ? i + 1 + " / " + item.photos.length : "",
      ]
        .filter(Boolean)
        .join(" · ");
      return slide;
    });
    f.append(photo, cap);
    if (item.story || info) {
      const details = document.createElement("details"),
        summary = document.createElement("summary"),
        p = document.createElement("p");
      summary.textContent = "Event details";
      p.textContent = [info, item.story].filter(Boolean).join("\n\n");
      details.append(summary, p);
      f.append(details);
    }
    grid.append(f);
    window.observePortfolio?.(f);
  });
  $("#filt [aria-pressed=true]").click();
}
async function returned() {
  const params = new URLSearchParams(location.search);
  if (!params.has("receipt") && !params.has("cancelled")) return;
  const banner = document.createElement("section");
  banner.className = "paymentStatus";
  banner.setAttribute("role", "status");
  $("#top").prepend(banner);
  if (params.has("cancelled")) {
    banner.textContent = "Checkout cancelled. Your basket has been kept.";
    return;
  }
  banner.textContent = "Waiting for payment confirmation…";
  for (let n = 0; n < 8; n++) {
    try {
      const reply = await request(
        "receipt?key=" + encodeURIComponent(params.get("receipt")),
      );
      if (reply.paid) {
        if (sessionStorage.getItem("pendingBasket") === JSON.stringify(cart)) {
          for (const id in cart) delete cart[id];
          save();
        }
        sessionStorage.removeItem("pendingBasket");
        banner.textContent =
          "Payment confirmed. Thank you for your order #" + reply.id + ".";
        return;
      }
    } catch {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 2300));
  }
  banner.textContent =
    "We’re still checking your payment. Please contact us before paying again.";
}
returned();
