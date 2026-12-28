// Creates the database (if missing) and its tables.
import { existsSync, readFileSync } from "node:fs";
import { config } from "dotenv";
import pg from "pg";

if (!existsSync(".env.local")) {
  console.error("Copy .env.example to .env.local and put your PostgreSQL password in it.");
  process.exit(1);
}
config({ path: ".env.local", quiet: true });

const url = new URL(process.env.DATABASE_URL);
const name = decodeURIComponent(url.pathname.slice(1));
const admin = new URL(url);
admin.pathname = "/postgres";

async function run(connectionString, work) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await work(client);
  } finally {
    await client.end();
  }
}

await run(admin.href, async (client) => {
  const found = await client.query("select 1 from pg_database where datname = $1", [name]);
  if (!found.rowCount) await client.query(`create database "${name.replace(/"/g, '""')}"`);
});
await run(url.href, (client) => client.query(readFileSync("local.sql", "utf8")));
console.log("Database ready.");
