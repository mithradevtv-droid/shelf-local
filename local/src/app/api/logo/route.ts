import { eq } from "drizzle-orm";
import { db } from "@/db";
import { OWNER } from "@/db/owner";
import { stores } from "@/db/schema";
import { currentStore } from "@/db/store";
import { fail } from "@/db/stock";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ownerId = OWNER;
  return Response.json({ logo: (await currentStore(request, ownerId)).logo });
}

export async function PUT(request: Request) {
  const ownerId = OWNER;
  const logo = String((await request.json())?.logo ?? "");
  if (logo.length > 80000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(logo)) return fail("Choose a small image.");
  const store = await currentStore(request, ownerId);
  await db.update(stores).set({ logo }).where(eq(stores.id, store.id));
  return Response.json({ ok: true });
}
