// NGN per USD. Never trust a browser-provided rate or a dollar price from the catalogue seed.
export const snapshot = {
  base: "USD",
  quote: "NGN",
  date: "2026-12-22",
  rate: 1400.27,
};
const day = 86400000;
export const cents = (amount) => Math.round(amount * 100);
export function validRate(x, now = Date.now()) {
  if (
    !x ||
    x.base !== "USD" ||
    x.quote !== "NGN" ||
    !Number.isFinite(x.rate) ||
    x.rate <= 0 ||
    !/^\d{4}-\d\d-\d\d$/.test(x.date)
  )
    return false;
  const age = now - Date.parse(x.date);
  return age >= 0 && age < day * 5;
}
export function dollarPrice(p, fx) {
  if (p.nairaOnly || p.usd === null) return null;
  if (!p.ngn) return 0;
  if (!fx) return null;
  const amount = Math.round((p.ngn * 100) / fx.rate);
  return Number.isSafeInteger(amount) && amount > 0 ? amount / 100 : null;
}
export function rateService(db, fixture) {
  let next = 0,
    current = null,
    pending;
  async function get() {
    const now = Date.now();
    const saved = await db.read((d) => d.get("meta", "usd-ngn"));
    let best = validRate(saved?.fx, now)
      ? saved.fx
      : validRate(snapshot, now)
        ? snapshot
        : null;
    next = now + 300000;
    if (saved?.checked > now - 3600000 && best) next = saved.checked + 3600000;
    else {
      try {
        const r = await fetch(
          "https://api.frankfurter.dev/v2/rates?base=USD&quotes=NGN",
          { signal: AbortSignal.timeout(3200) },
        );
        if (!r.ok) throw Error("Unavailable");
        const [raw] = await r.json();
        if (validRate(raw, now) && (!best || best.date <= raw.date)) {
          const { base, quote, date, rate } = raw;
          best = { base, quote, date, rate };
          await db.write(async (d) => {
            const previous = await d.get("meta", "usd-ngn");
            if (validRate(previous?.fx, now) && previous.fx.date > date)
              best = previous.fx;
            else await d.put("meta", { id: "usd-ngn", checked: now, fx: best });
          });
          next = now + 3600000;
        }
      } catch {
        /* Use a recent verified quote only. NGN remains available. */
      }
    }
    current = best;
    return best;
  }
  return async () => {
    if (typeof fixture === "function") return fixture();
    if (pending) return pending;
    if (Date.now() < next) return validRate(current) ? current : null;
    pending = get().finally(() => {
      pending = undefined;
    });
    return pending;
  };
}
