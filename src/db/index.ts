import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const globalForDb = globalThis as typeof globalThis & { __shelfPool?: Pool };

export const pool =
  globalForDb.__shelfPool ??
  new Pool({
    connectionString: databaseUrl,
    max: 5,
    ssl: /\.supabase\.(co|com)\b/.test(databaseUrl) ? { rejectUnauthorized: false } : undefined,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__shelfPool = pool;
}

export const db = drizzle(pool);

// Idle connections can be closed by the database; log it instead of crashing.
pool.on("error", (error) => console.error(error));