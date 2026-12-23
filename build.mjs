import { readFileSync, writeFileSync } from "node:fs";
import {
  feats,
  svcs,
  cols,
  grid,
  cats,
  mb,
  pl,
  ty,
  fq,
  P,
  FREE,
  W,
} from "./src/content.mjs";

const read = (file) => readFileSync("src/" + file, "utf8").trim();
const catalogue = { ...P, sample: { ...FREE, ngn: 0, usd: 0, sec: "kitchen" } };
const currencyLabels = { NGN: "₦", USD: "$" };
const render = (arr, fn) => arr.map(fn).join("\n");
const num = (i) => String(i).padStart(2, "0");
const photos = [
  [
    "real-recep-long",
    "Wedding reception",
    "Lagos, Nigeria",
    "An ivory reception table with gold chairs and white flowers",
  ],
  [
    "real-lekki-2",
    "Garden wedding",
    "Lekki, Lagos",
    "Greenery and pale blossom under white draping",
  ],
  [
    "real-beach",
    "Intimate dinner",
    "Landmark Centre, Lagos",
    "A long table set for dinner on the beach",
  ],
  [
    "real-ikoyi-rings",
    "Violet wedding",
    "Ikoyi, Lagos",
    "A lilac wedding under mirrored rings",
  ],
  [
    "real-gold-room",
    "Private celebration",
    "Lagos, Nigeria",
    "An intimate dining room dressed in gold",
  ],
];
const faq = (items) =>
  render(
    items,
    ([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`,
  );
const lens = (
  file,
  title,
  caption = "",
  key = "",
) => `<figure ${key ? 'data-k="' + key + '"' : ""}>
 <button class="photo" type="button" aria-label="View ${title}" data-caption="${title}${caption ? " · " + caption : ""}"><img src="img/${file}.webp" alt="${title}" loading="lazy"></button>
 <figcaption><b>${title}</b> <span>${caption}</span></figcaption></figure>`;
const studio = {
  slides: render(
    photos,
    ([src, title, location, alt], i) =>
      `<img src="img/${src}.webp" alt="${alt}" data-name="${title}" data-city="${location}" ${i ? 'hidden loading="lazy"' : 'fetchpriority="high"'}>`,
  ),
  first: photos[0][1],
  place: photos[0][2],
  count: num(photos.length),
  features: render(feats, ([f, t, l]) => lens(f, t, l)),
  services: render(
    svcs,
    ([t, d], i) =>
      `<li><details><summary><span>${num(i + 1)}</span>${t}</summary><p>${d}</p></details></li>`,
  ),
  cols: render(
    cols,
    ([h, l]) =>
      `<div><span class="lab">${h}</span><ul>${render(l, (x) => "<li>" + x + "</li>")}</ul></div>`,
  ),
  filt: render(
    Object.entries(cats),
    ([k, v]) =>
      `<button type="button" data-k="${k}" aria-pressed="${k === "a"}">${v}</button>`,
  ),
  grid: render(grid, ([i, t, c, k]) => lens(i, t, c, k)),
  mb: render(
    mb,
    ([key, title, d, colours]) => `<div class="story">
 <div><div class="sw">${render(colours, (x) => '<i style="background:' + x + '"></i>')}</div><h3>${title}</h3><p>${d}</p>
 <a href="#plan" data-palette="${title}">Use this palette ↗</a></div>
 <div class="strip6">${render([1, 2, 3, 4, 5, 6], (n) => `<button type="button" class="photo" data-caption="${title} · ${n} of 6"><img src="img/mb-${key}-${n}.webp" alt="${title}, image ${n}" loading="lazy"></button>`)}</div></div>`,
  ),
  pl: render(
    pl,
    ([a, b, c, y], i) =>
      `<li><span>${num(i + 1)}</span><h3>${a} <em>${b}</em></h3><p>${c}</p><small>${y}</small></li>`,
  ),
  pn: "(" + num(pl.length) + ")",
  types: render(
    ty,
    (t, i) =>
      `<label><input type="radio" name="type" value="${t}" ${i ? "" : "checked"}>${t}</label>`,
  ),
  faqs: faq(fq),
  fqn: "(" + fq.length + ")",
};

const cost = (id) => `<span class="price" data-price="${id}"></span>`;
const add = (id) =>
  `<button type="button" class="add" data-add="${id}" aria-label="Add ${catalogue[id].n} to basket">Add +</button>`;
const items = (sec) => Object.entries(P).filter(([, item]) => item.sec === sec);
const shopPage = {
  shoplinks: `<nav class="shoplinks" aria-label="Shop sections"><a href="#season">This season</a><a href="#consult">Consultations</a><a href="#kitchen">Cook with Banke</a><a href="#circle">Community</a><a href="#intimate">Intimate Sessions</a></nav>`,
  band: render(
    Array(2)
      .fill([
        "Weddings",
        "Milestones",
        "Corporate evenings",
        "Intimate dinners",
        "Lagos · Dubai · DMV",
      ])
      .flat(),
    (s) => "<span>" + s + "</span><i>✦</i>",
  ),
  seasonCards: render(
    items("season"),
    ([id, p]) =>
      `<article class="card"><div class="ph"><img src="img/${p.img}.webp" alt="" loading="lazy"></div><div class="bd"><span class="tag">${p.tag}</span><h3>${p.n}</h3><span class="kind">${p.t}</span><p>${p.d}</p><div class="ft">${cost(id)}${add(id)}</div></div></article>`,
  ),
  tiers: render(
    items("consult"),
    ([id, p]) =>
      `<article class="tier ${p.hi ? "hi" : ""}"><span class="lab">${p.t}</span><h3>${p.n}</h3><p>${p.d}</p><ul>${render(p.pts, (x) => "<li>" + x + "</li>")}</ul><div class="ft">${cost(id)}${add(id)}</div></article>`,
  ),
  klist: render(
    [["sample", catalogue.sample], ...items("kitchen")],
    ([id, p]) =>
      `<article class="kitem"><img src="img/${p.img || (id === "cook-online" ? "jar-000" : "jar-006")}.webp" alt="" loading="lazy"><div><h3>${p.n}</h3><p>${p.t}${p.d ? ". " + p.d : ""}</p></div><div>${cost(id)}${add(id)}</div></article>`,
  ),
  work: render(W, ([img, title]) => lens(img, title)),
  faq: faq([
    [
      "How do I place an order?",
      "Review your basket and submit a request. We confirm availability for services, deliveries and deposits before issuing a payment link. Eligible digital orders go straight to checkout.",
    ],
    [
      "How do I receive a digital guide?",
      "We send the link to the email you supply after payment is confirmed. Contact us if you need a new link.",
    ],
    [
      "Can I request a price in dollars?",
      "Yes. Select USD for international offers. The Centrepiece Kit and Lagos kitchen class are available in Lagos and priced in naira only.",
    ],
    [
      "Can I reserve a time with Banke?",
      "Choose a consultation and include your preferred dates and time zone. Your appointment is confirmed separately by our team.",
    ],
    [
      "Do you still plan full events?",
      'Yes. <a href="{{events}}#plan">Tell us about your event</a> to start a planning conversation.',
    ],
    [
      "What is SoulPot?",
      'SoulPot is Banke’s family food brand. Explore her spice blends, sauces and recipe book, The Offering, in <a href="#kitchen">Cook with Banke</a>.',
    ],
  ]),
};
const essential = Object.fromEntries(
  Object.entries(catalogue).map(([id, { n, t, ngn, usd, per }]) => [
    id,
    { n, t, ngn, usd, per },
  ]),
);
const template = (str, data) =>
  str.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in data)) throw Error("Missing slot " + key);
    return data[key];
  });
for (const store of [false, true]) {
  const base = store ? "../" : "";
  const content = store
    ? read("shop.html")
    : read("hero.html") + "\n" + read("events.html");
  const data = store ? shopPage : studio;
  const layout = read("layout.html").replace(
    "{{content}}",
    template(content, dataWithLinks()),
  );
  function dataWithLinks() {
    return {
      ...data,
      events: store ? "../index.html" : "",
      shop: store ? "" : "shop/index.html",
    };
  }
  const html = template(layout, {
    ...dataWithLinks(),
    base,
    canonical: store
      ? "https://dposhevents.com/shop"
      : "https://dposhevents.com/",
    theme: store ? "shop" : "events",
    rev: store ? "" : "-rev",
    title: store
      ? "Shop, consultations & SoulPot | D’Posh Events"
      : "D’Posh Events | Luxury event planning & design",
    description: store
      ? "Explore D’Posh styling guides, consultations with Banke, cooking classes and SoulPot."
      : "Plan weddings, milestones, private dinners and corporate events with D’Posh in Lagos, Dubai and the DMV.",
    mobileCurrency: store
      ? '<div class="menu-currency">Currency<div class="currency" role="group" aria-label="Shop currency"><button data-c="NGN">NGN</button><button data-c="USD">USD</button></div></div>'
      : "",
    currency: store
      ? '<div class="currency" role="group" aria-label="Currency">' +
        render(
          Object.entries(currencyLabels),
          ([k, v]) => `<button data-c="${k}" aria-label="${k}">${v}</button>`,
        ) +
        "</div>"
      : "",
    catalogue: JSON.stringify(
      Object.fromEntries(
        Object.entries(essential).map(([k, p]) => [
          k,
          { n: p.n, t: p.t, nairaOnly: p.usd === null, ngn: null, usd: null },
        ]),
      ),
    ).replaceAll("<", "\\u003c"),
    here: store ? "" : 'aria-current="page"',
    there: store ? 'aria-current="page"' : "",
    home: store ? "../index.html" : "#top",
    storelink: store ? "#top" : "shop/index.html",
  })
    .replaceAll('src="img/', 'src="' + base + "img/")
    .replaceAll('href="../index.html', 'href="/')
    .replaceAll('href="shop/index.html', 'href="/shop')
    .replaceAll('href="index.html', 'href="/');
  writeFileSync("site/" + (store ? "shop/" : "") + "index.html", html);
}
