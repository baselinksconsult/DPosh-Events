import { application } from "./app.mjs";

// Choose from configured origins only. Never build an allowlist from request headers.
export function vercelApplication(db, env) {
  const preview = env.VERCEL_ENV === "preview";
  const production = env.VERCEL_ENV === "production";
  const origins = new Set();
  const add = (address) => {
    if (!address) return;
    const url = new URL(address);
    if (url.protocol === "https:") origins.add(url.origin);
  };
  const addDomain = (host) => {
    if (host) add("https://" + host);
  };
  if (preview) {
    addDomain(env.VERCEL_URL);
    addDomain(env.VERCEL_BRANCH_URL);
  } else {
    add(env.SITE_URL);
    if (production) addDomain(env.VERCEL_PROJECT_PRODUCTION_URL);
    if (!origins.size) add("https://dposhevents.com");
  }

  // A warm function can serve both the custom domain and the Vercel address.
  // Keep each handler's POST origin, payment callbacks and file links consistent.
  const handlers = new Map();
  for (const origin of origins) {
    handlers.set(
      origin,
      application(db, {
        ...env,
        SITE_URL: origin,
        ...(!production
          ? { ENABLE_PAYMENTS: "false", RESEND_API_KEY: "" }
          : {}),
      }),
    );
  }
  return (req) => {
    const here = new URL(req.url).origin;
    const handler = handlers.get(here);
    if (!handler) {
      // Allow read-only public pages and signed payment events on deployment aliases.
      // Browser writes must use an exact trusted hostname and match the Origin header.
      const route =
        new URL(req.url).searchParams.get("route") ||
        new URL(req.url).pathname.split("/").at(-1);
      if (
        !handlers.size ||
        (req.method === "POST" && !["stripe", "paystack"].includes(route))
      ) {
        return Response.json(
          {
            error: "Open the website at its configured address and try again.",
          },
          { status: 403, headers: { "Cache-Control": "private, no-store" } },
        );
      }
      return handlers.values().next().value(req);
    }
    return handler(req);
  };
}
