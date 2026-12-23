import pg from "pg";
import { postgres } from "../lib/store.mjs";
import { application } from "../lib/app.mjs";
let handler;
export default {
  async fetch(req) {
    const env = process.env;
    if (!handler) {
      if (
        !env.DATABASE_URL ||
        !(env.ADMIN_PASSWORD?.trim().length >= 16) ||
        env.ADMIN_PASSWORD.length > 128 ||
        env.ADMIN_PASSWORD !== env.ADMIN_PASSWORD.trim()
      )
        return Response.json(
          {
            error:
              "Studio setup incomplete. Configure the database and admin password.",
          },
          { status: 503 },
        );
      const host =
        env.VERCEL_ENV === "preview"
          ? "https://" + env.VERCEL_URL
          : env.SITE_URL || "https://dposhevents.com";
      const pool = new pg.Pool({
        connectionString: env.DATABASE_URL,
        max: 3,
        connectionTimeoutMillis: 9000,
        idleTimeoutMillis: 8000,
        allowExitOnIdle: true,
      });
      pool.on("error", (err) =>
        console.error("Database connection closed", err.code),
      );
      handler = application(postgres(pool), {
        ...env,
        SITE_URL: new URL(host).origin,
        ...(env.VERCEL_ENV !== "production"
          ? { ENABLE_PAYMENTS: "false", RESEND_API_KEY: "" }
          : {}),
      });
    }
    return handler(req);
  },
};
