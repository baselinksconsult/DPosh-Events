import pg from "pg";
import { postgres } from "../lib/store.mjs";
import { vercelApplication } from "../lib/vercel.mjs";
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
      handler = vercelApplication(postgres(pool), env);
    }
    return handler(req);
  },
};
