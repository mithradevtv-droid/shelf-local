import { sql } from "drizzle-orm";
import { db } from "@/db";
import { fail, text } from "@/db/stock";

export const dynamic = "force-dynamic";

const date = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "");

export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    const from = date(query.get("from"));
    const to = date(query.get("to"));
    const q = text(query.get("q"), 100).replace(/[\\%_]/g, "\\$&");
    const where = [sql`true`];
    if (query.get("area") === "stock") where.push(sql`a.area in ('Stock', 'Product', 'Sale')`);
    if (from) where.push(sql`(a.created_at at time zone 'Asia/Kolkata')::date >= ${from}::date`);
    if (to) where.push(sql`(a.created_at at time zone 'Asia/Kolkata')::date <= ${to}::date`);
    if (q) where.push(sql`concat_ws(' ', a.area, a.action, a.details) ilike ${"%" + q + "%"}`);
    const result = await db.execute(sql`select a.id, a.area, a.action, a.details, coalesce(s.name, '') as store, to_json(a.created_at) #>> '{}' as at
      from activity_log a left join stores s on s.id = a.store_id where ${sql.join(where, sql` and `)} order by a.id desc limit 1000`);
    return Response.json({ activity: result.rows });
  } catch (error) {
    console.error(error);
    return fail("Could not load the history. Run: npm run setup", 500);
  }
}
