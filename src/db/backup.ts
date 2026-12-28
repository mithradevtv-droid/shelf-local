import { sql } from "drizzle-orm";
import { db } from "@/db";

// Parents first, so rows can be inserted in this order and deleted in reverse.
export const TABLES = ["profiles", "stores", "products", "channels", "stock_entries", "sales", "product_returns"] as const;

const snapshot = () =>
  sql`jsonb_build_object(${sql.join([...TABLES, "activity_log"].map((t) => sql.raw(`'${t}', (select coalesce(jsonb_agg(r), '[]'::jsonb) from ${t} r)`)), sql`, `)})`;

const month = sql`to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM')`;

export const createBackup = (kind: "manual" | "before restore") =>
  db.execute(sql`insert into backups (kind, month, data) select ${kind}, ${month}, ${snapshot()}`);

// Makes one backup per month, the first time the app is opened in that month.
export const monthlyBackup = () =>
  db.execute(sql`insert into backups (kind, month, data) select 'monthly', ${month}, ${snapshot()}
    where not exists (select 1 from backups where kind = 'monthly' and month = ${month}) on conflict do nothing`);

export async function restoreBackup(id: number) {
  const found = await db.execute(sql`select 1 from backups where id = ${id}`);
  if (!found.rows.length) return false;
  await createBackup("before restore");
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.restoring', 'on', true)`);
    for (const table of [...TABLES].reverse()) await tx.execute(sql.raw(`delete from ${table}`));
    for (const table of TABLES) {
      // Columns added after a backup was made get their empty value.
      const defaults = table === "product_returns" ? '{"remark":""}' : "{}";
      await tx.execute(sql`insert into ${sql.raw(table)} select * from jsonb_populate_recordset(null::${sql.raw(table)},
        (select coalesce(jsonb_agg(${defaults}::jsonb || row), '[]'::jsonb) from backups, jsonb_array_elements(data -> ${table}::text) row where id = ${id}))`);
    }
    // History is only brought back into an empty database, so that it is never erased.
    await tx.execute(sql`insert into activity_log select * from jsonb_populate_recordset(null::activity_log, (select data -> 'activity_log' from backups where id = ${id}))
      where not exists (select 1 from activity_log)`);
    for (const table of ["stores", "products", "channels", "stock_entries", "sales", "product_returns", "activity_log"]) {
      await tx.execute(sql.raw(`select setval(pg_get_serial_sequence('${table}', 'id'), coalesce((select max(id) from ${table}), 0) + 1, false)`));
    }
    await tx.execute(sql`insert into activity_log (area, action, details) select 'Backup', 'Restored', 'Backup from ' || to_char(created_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI') from backups where id = ${id}`);
  });
  return true;
}