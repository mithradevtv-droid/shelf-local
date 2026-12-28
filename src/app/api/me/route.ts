import { eq } from "drizzle-orm";
import { db } from "@/db";
import { monthlyBackup } from "@/db/backup";
import { OWNER } from "@/db/owner";
import { profiles, stores } from "@/db/schema";
import { fail, text } from "@/db/stock";
import { currentStore } from "@/db/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const [row] = await db.select().from(profiles).where(eq(profiles.ownerId, OWNER));
    const store = await currentStore(request, OWNER);
    // A failed backup must not stop the app from opening.
    await monthlyBackup().catch(console.error);
    return Response.json({ profile: { name: row?.name ?? "", phone: row?.phone ?? "", storeName: store.name } });
  } catch (error) {
    console.error(error);
    return fail("Could not open the database. Check DATABASE_URL and run: npm run setup", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const values = { name: text(body?.name, 80), phone: text(body?.phone, 20) };
    const storeName = text(body?.storeName, 120);
    if (!values.name) return fail("Enter your name.");
    const store = await currentStore(request, OWNER);
    await db.insert(profiles).values({ ownerId: OWNER, ...values }).onConflictDoUpdate({ target: profiles.ownerId, set: values });
    if (storeName) await db.update(stores).set({ name: storeName }).where(eq(stores.id, store.id));
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not save the profile.", 500);
  }
}
