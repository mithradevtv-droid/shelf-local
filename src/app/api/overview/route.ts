import { monthStart } from "@/db/month";
import { currentStore } from "@/db/store";
import { OWNER } from "@/db/owner";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { fail } from "@/db/stock";

export const dynamic = "force-dynamic";

type Row = { label: string; units: number; n: number };
const rows = async (query: ReturnType<typeof sql>) => (await db.execute(query)).rows as unknown as Row[];
const label = sql`concat(p.name, case when p.variant <> '' then ' · ' || p.variant else '' end)`;

// Last 30 days.
export async function GET(request: Request) {
  const ownerId = OWNER;
  try {
    const storeId = (await currentStore(request, ownerId)).id;
    const [salesByChannel, salesByProduct, returnsByChannel, returnsByProduct, orders, low, netByChannel, netByProduct] = await Promise.all([
      rows(sql`select c.name as label, sum(s.quantity)::int as units, count(*)::int as n from sales s join channels c on c.id = s.channel_id where s.store_id = ${storeId} and s.created_at > ${monthStart} group by c.name order by units desc`),
      rows(sql`select ${label} as label, sum(s.quantity)::int as units, count(*)::int as n from sales s join products p on p.id = s.product_id where s.store_id = ${storeId} and s.created_at > ${monthStart} group by p.id order by units desc limit 8`),
      rows(sql`select c.name as label, sum(r.quantity)::int as units, count(*)::int as n from product_returns r join channels c on c.id = r.channel_id where r.store_id = ${storeId} and r.created_at > ${monthStart} group by c.name order by units desc`),
      rows(sql`select ${label} as label, sum(r.quantity)::int as units, count(*)::int as n from product_returns r join products p on p.id = r.product_id where r.store_id = ${storeId} and r.created_at > ${monthStart} group by p.id order by units desc limit 8`),
      rows(sql`select 'orders' as label, count(distinct order_id)::int as units, 0 as n from sales where store_id = ${storeId} and created_at > ${monthStart}`),
      rows(sql`select 'low' as label, count(*)::int as units, 0 as n from products p where p.owner_id = ${ownerId} and (coalesce((select sum(quantity) from stock_entries where product_id = p.id), 0) - coalesce((select sum(quantity) from sales where product_id = p.id), 0)) <= 5`),
      rows(sql`select c.name as label, sum(m.q)::int as units, sum(m.o)::int as n from (select channel_id, quantity as q, 1 as o from sales where store_id = ${storeId} and created_at > ${monthStart} union all select channel_id, -quantity, 0 from product_returns where kind <> 'exchange' and store_id = ${storeId} and created_at > ${monthStart}) m join channels c on c.id = m.channel_id group by c.name order by units desc`),
      rows(sql`select ${label} as label, sum(m.q)::int as units, sum(m.o)::int as n from (select product_id, quantity as q, 1 as o from sales where store_id = ${storeId} and created_at > ${monthStart} union all select product_id, -quantity, 0 from product_returns where kind <> 'exchange' and store_id = ${storeId} and created_at > ${monthStart}) m join products p on p.id = m.product_id group by p.id order by units desc limit 8`),
    ]);
    const sum = (list: Row[]) => list.reduce((total, row) => total + Number(row.units), 0);
    return Response.json({
      soldUnits: sum(salesByChannel),
      orders: Number(orders[0]?.units ?? 0),
      returnedUnits: sum(returnsByChannel),
      lowStock: Number(low[0]?.units ?? 0),
      netUnits: sum(netByChannel), netByChannel, netByProduct,
      salesByChannel, salesByProduct, returnsByChannel, returnsByProduct,
    });
  } catch (error) {
    console.error(error);
    return fail("Could not load the overview.", 500);
  }
}