import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { fail, text } from "@/db/stock";

export const dynamic = "force-dynamic";

const product = sql`concat_ws(' · ', p.name, nullif(p.variant, ''))`;
const rows = async (query: SQL) => (await db.execute(query)).rows;

// Every typed word must appear somewhere in the record. All stores are searched.
export async function GET(request: Request) {
  try {
    const words = text(new URL(request.url).searchParams.get("q"), 100).split(/\s+/).filter(Boolean);
    if (!words.length) return Response.json({ products: [], sales: [], returns: [], stock: [], activity: [] });
    const match = (...columns: SQL[]) =>
      sql.join(words.map((w) => sql`concat_ws(' ', ${sql.join(columns, sql`, `)}) ilike ${"%" + w.replace(/[\\%_]/g, "\\$&") + "%"}`), sql` and `);
    const [products, sales, returns, stock, activity] = await Promise.all([
      rows(sql`select p.id, ${product} as product, p.sku,
        coalesce((select sum(quantity) from stock_entries where product_id = p.id), 0)::int - coalesce((select sum(quantity) from sales where product_id = p.id), 0)::int as "onHand",
        coalesce((select sum(quantity) from sales where product_id = p.id), 0)::int as sold,
        coalesce((select sum(quantity) from product_returns where product_id = p.id), 0)::int as returned,
        coalesce((select sum(quantity) from sales where product_id = p.id), 0)::int - coalesce((select sum(quantity) from product_returns where product_id = p.id and kind <> 'exchange'), 0)::int as net
        from products p where ${match(sql`p.name`, sql`p.variant`, sql`p.sku`, sql`p.id::text`)} order by p.name limit 100`),
      rows(sql`select s.id, st.name as store, ${product} as product, p.sku, c.name as channel, s.order_id as "orderId", s.awb, s.quantity, to_json(s.created_at) #>> '{}' as at
        from sales s join products p on p.id = s.product_id join channels c on c.id = s.channel_id join stores st on st.id = s.store_id
        where ${match(sql`p.name`, sql`p.variant`, sql`p.sku`, sql`c.name`, sql`s.order_id`, sql`s.awb`, sql`st.name`)} order by s.created_at desc limit 200`),
      rows(sql`select r.id, st.name as store, ${product} as product, p.sku, c.name as channel, r.order_id as "orderId", r.rmp_number as awb, r.kind, r.remark, r.quantity, to_json(r.created_at) #>> '{}' as at
        from product_returns r join products p on p.id = r.product_id join channels c on c.id = r.channel_id join stores st on st.id = r.store_id
        where ${match(sql`p.name`, sql`p.variant`, sql`p.sku`, sql`c.name`, sql`r.order_id`, sql`r.rmp_number`, sql`r.kind`, sql`r.remark`, sql`st.name`)} order by r.created_at desc limit 200`),
      rows(sql`select e.id, ${product} as product, p.sku, e.quantity, e.note, to_json(e.created_at) #>> '{}' as at
        from stock_entries e join products p on p.id = e.product_id
        where ${match(sql`p.name`, sql`p.variant`, sql`p.sku`, sql`e.note`)} order by e.created_at desc limit 200`),
      rows(sql`select id, area, action, details, to_json(created_at) #>> '{}' as at from activity_log
        where ${match(sql`area`, sql`action`, sql`details`)} order by id desc limit 100`),
    ]);
    return Response.json({ products, sales, returns, stock, activity });
  } catch (error) {
    console.error(error);
    return fail("Could not search.", 500);
  }
}