import { sql } from "drizzle-orm";
import { db } from "@/db";
import { createBackup, restoreBackup, TABLES } from "@/db/backup";
import { fail } from "@/db/stock";

export const dynamic = "force-dynamic";

// Without ?id: the list. With ?id: that backup as a file to download.
export async function GET(request: Request) {
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    if (!id) {
      const list = await db.execute(sql`select id, kind, to_json(created_at) #>> '{}' as at,
        jsonb_array_length(data -> 'products') as products, jsonb_array_length(data -> 'sales') as sales, jsonb_array_length(data -> 'product_returns') as returns
        from backups order by id desc`);
      return Response.json({ backups: list.rows });
    }
    const found = await db.execute(sql`select data::text as data, to_char(created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD-HH24MI') as stamp from backups where id = ${id}`);
    const row = found.rows[0] as { data: string; stamp: string } | undefined;
    if (!row) return fail("Backup not found.", 404);
    return new Response(row.data, {
      headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="shelf-backup-${row.stamp}.json"` },
    });
  } catch (error) {
    console.error(error);
    return fail("Could not load backups. Run local.sql on the database.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const id = Number(body?.id) || 0;
    if (body?.action === "create") await createBackup("manual");
    else if (body?.action === "delete") await db.execute(sql`delete from backups where id = ${id}`);
    else if (body?.action === "restore") {
      if (!(await restoreBackup(id))) return fail("Backup not found.", 404);
    } else if (body?.action === "upload") {
      if (!TABLES.every((t) => Array.isArray(body.data?.[t]))) return fail("This is not a Shelf backup file.");
      await db.execute(sql`insert into backups (kind, month, data) values ('uploaded', to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM'), ${JSON.stringify(body.data)}::jsonb)`);
    } else return fail("Unknown action.");
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Backup action failed. Nothing was changed.", 500);
  }
}
