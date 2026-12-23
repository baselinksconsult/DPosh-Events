import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
process.env.DPOSH_TEST = "1";
process.env.LOCAL_ADMIN_PASSWORD = randomUUID();
process.env.PORT = "43176";
const { server } = await import("../preview.mjs");
const base = "http://127.0.0.1:43176";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({
  viewport: { width: 1340, height: 900 },
  reducedMotion: "reduce",
});
try {
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) console.error(r.url(), r.status());
  });
  page.setDefaultTimeout(4200);
  await page.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(base + "/")
      ? r.continue()
      : r.abort(),
  );
  const go = async (path) => {
    await page.goto(base + path);
    await page.evaluate(() => document.fonts.ready);
  };
  const click = (s) => page.locator(s).first().click();
  const fill = (s, v) => page.fill(s, v);
  const wait = (s) => page.waitForSelector(s);
  const save = async () => {
    await click("#edit button[value=save]");
    await page.waitForSelector("#editor", { state: "hidden" });
    await page.waitForTimeout(250);
  };
  const shot = async (n) =>
    page.screenshot({ path: "checks/" + n + ".jpg", quality: 83 });
  await go("/admin/");
  await fill("#password", process.env.LOCAL_ADMIN_PASSWORD);
  await click("#authButton");
  await wait(".metrics");
  await click('[href="#plans"]');
  await click("#create");
  await fill("[name=title]", "Private rehearsal");
  await fill("[name=client]", "Confidential guest");
  await fill("[name=date]", "2027-08-21");
  await fill("[name=budget]", "Private note");
  await save();
  await wait("text=Confidential guest");
  await click('tbody tr:has-text("Confidential guest")');
  await click("#createRelated");
  assert.equal(await page.inputValue("[name=date]"), "2027-08-21");
  assert.equal(await page.inputValue("[name=title]"), "");
  assert.equal(await page.isChecked("[name=active]"), false);
  assert.doesNotMatch(
    await page.innerHTML("#edit"),
    /Confidential guest|Private note/,
  );
  await page.keyboard.press("Escape");
  await click('[href="#events"]');
  await click("#create");
  await fill("[name=title]", "A candlelit evening");
  await fill("[name=caption]", "Wedding dinner");
  await fill("[name=city]", "Lagos");
  await fill("[name=venue]", "Garden terrace");
  await fill("[name=story]", "A long table for family and friends.");
  await page.setInputFiles("#uploads", [
    "site/img/table.webp",
    "site/img/entrance.webp",
  ]);
  await wait("#photoList img");
  await shot("add-event");
  await save();
  const cat = async () =>
    JSON.stringify(
      await (await page.request.get(base + "/api/catalogue")).json(),
    );
  assert.doesNotMatch(
    await cat(),
    /Confidential guest|A candlelit evening|Private note/,
  );
  await click('tbody tr:has-text("A candlelit evening")');
  await page.check("[name=active]");
  await save();
  await shot("gallery-admin");
  assert.match(await cat(), /A candlelit evening/);
  await go("/#world");
  await wait('#grid figure:has-text("A candlelit evening")');
  await click('#grid figure:has-text("A candlelit evening") summary');
  await shot("gallery");
  await click("#grid .photo");
  await wait("#lightbox img");
  await page.keyboard.press("ArrowRight");
  assert.match(await page.textContent("#lightbox span"), /2 \/ 2/);
  await page.keyboard.press("Escape");
  await fill("#name", "Preview guest");
  await fill("#email", "guest@example.test");
  await click("#f button");
  await click("#sendLocal");
  await page.waitForFunction(() =>
    document.querySelector("#localResult").textContent.includes("received"),
  );
  await page.keyboard.press("Escape");
  await click('nav a[href="/shop"]');
  await click('[data-add="ask-banke"]:enabled');
  await click(".bag");
  await fill("#customer", "Test shopper");
  await click("#basketForm button");
  await fill("[name=email]", "person@example.test");
  await fill("[name=day]", "2028-08-10");
  await fill("[name=time]", "10am Lagos");
  await click("#sendLocal");
  await page.waitForFunction(() =>
    document.querySelector("#localResult").textContent.includes("received"),
  );
  await go("/admin/#orders");
  await wait("tbody tr");
  await click("tbody tr");
  await wait("#editor");
  await fill("[name=day]", "2035-05-10");
  await click("[value=schedule]");
  await page.waitForSelector("#editor", { state: "hidden" });
  await click('[href="#bookings"]');
  await wait('tbody tr:has-text("Test shopper")');
  await click('[href="#enquiries"]');
  await wait("tbody tr");
  await click("tbody tr");
  await fill("[name=note]", "Call on Monday");
  await save();
  await click("tbody tr");
  await click("#createRelated");
  assert.equal(await page.inputValue("[name=client]"), "Preview guest");
  await page.keyboard.press("Escape");
  await click('[href="#products"]');
  await click('[data-id="ask-banke"]');
  await page.check("[name=approved]");
  await save();
  await click('[href="#outbox"]');
  await wait("tbody tr");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("#toggle");
  await click('[href="#plans"]');
  await wait("tbody tr");
  await shot("mobile");
  await go("/shop");
  await page.waitForFunction(() =>
    document
      .querySelector('[data-price="ask-banke"]')
      .textContent.includes("50,000"),
  );
  await go("/");
  await wait("#grid figure");
  assert.equal(await page.locator("#grid figure").count(), 13);
  await page.waitForTimeout(350);
  assert.equal(
    await page.evaluate(() =>
      Array.from(document.querySelectorAll("video")).every((v) => v.paused),
    ),
    true,
  );
  assert.equal(
    await page.getAttribute("#rotate", "aria-label"),
    "Play slideshow",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await go("/");
  await page.waitForTimeout(1250);
  await shot("home-motion");
  assert.equal(
    await page.getAttribute("#rotate", "aria-label"),
    "Pause slideshow",
  );
  await page.waitForFunction(
    () => document.querySelector("#active").textContent === "02",
    null,
    { timeout: 9500 },
  );
  await click("#rotate");
  for (const id of ["real", "film", "build"]) {
    const v = page.locator("#" + id + " video");
    await v.evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    await page.waitForFunction(
      (s) => {
        const el = document.querySelector(s);
        return (
          !el.paused &&
          el.currentTime > 0.1 &&
          el.muted &&
          el.loop &&
          el.playsInline
        );
      },
      "#" + id + " video",
      { timeout: 9000 },
    );
    if (id === "real") {
      await v.evaluate((el) => el.pause());
      await page.waitForTimeout(120);
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await page.waitForTimeout(260);
      await v.evaluate((el) =>
        el.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      await page.waitForTimeout(300);
      assert.equal(await v.evaluate((el) => el.paused), true);
    }
  }
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(400);
  assert.equal(
    await page.evaluate(() =>
      Array.from(document.querySelectorAll("video")).every((v) => v.paused),
    ),
    true,
  );
  await page.setViewportSize({ width: 1380, height: 860 });
  await go("/shop");
  await click('[data-c="USD"]:visible:enabled');
  assert.ok((await page.textContent("#fxRate")).includes("1,400.27"));
  assert.equal(await page.textContent('[data-price="ask-banke"]'), "$35.71");
  await page.waitForTimeout(1400);
  await shot("shop-motion");
  await click(".bag");
  await wait("#basket[open]");
  await wait("#currencyNote");
  assert.ok((await page.textContent("#currencyNote")).includes("1,400.27"));
  assert.deepEqual(errors, []);
  console.log(
    "Passed USD pricing, slideshow, autoplay, manual pause, reduced motion, viewport pause.",
  );
  console.log(
    "Passed admin login, private planning, gallery uploads and publishing, mobile, storefront, pricing, quote, lead and outbox checks.",
  );
} catch (err) {
  console.error(
    page.url(),
    (await page.locator("body").innerText()).slice(-650),
  );
  await page.screenshot({ path: "checks/fail.jpg" });
  throw err;
} finally {
  await browser.close();
  server.close();
}
