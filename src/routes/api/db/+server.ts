import { json } from "@sveltejs/kit";
import { db } from "$lib/server/db";
import { csys } from "$lib/server/db/schema";
import type { RequestEvent } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

export async function GET({ url }: RequestEvent) {
  try {
    const itemId = url.searchParams.get("itemId");
    const revision = url.searchParams.get("revision");

    let results;

    if (itemId || revision) {
      const conditions = [] as any[];
      if (itemId) conditions.push(eq(csys.itemId, itemId));
      if (revision) conditions.push(eq(csys.revision, revision));

      results = await db
        .select()
        .from(csys)
        .where(conditions.length === 1 ? conditions[0] : and(...conditions));
    } else {
      results = await db.select().from(csys);
    }

    return json(results);
  } catch (error) {
    return json({ error: "Failed to fetch data" }, { status: 500 });
  }
}

export async function PATCH({ request }: RequestEvent) {
  try {
    const body = await request.json();
    const { id } = body;

    if (!id) {
      return json({ error: "Missing required id field" }, { status: 400 });
    }

    await db
      .update(csys)
      .set({
        finalized: true,
        updatedAt: new Date(),
      })
      .where(eq(csys.id, id));

    return json({ success: true, message: "Record finalized" });
  } catch (error) {
    console.error("Database error:", error);
    return json({ error: "Failed to finalize record" }, { status: 500 });
  }
}

export async function POST({ request }: RequestEvent) {
  try {
    const body = await request.json();
    const { itemId, revision, data } = body;

    if (!itemId || !revision || !data) {
      return json({ error: "Missing required fields" }, { status: 400 });
    }

    // Check if record exists
    const existing = await db
      .select()
      .from(csys)
      .where(and(eq(csys.itemId, itemId), eq(csys.revision, revision)));

    if (existing.length > 0) {
      // Update existing record
      await db
        .update(csys)
        .set({
          data,
          updatedAt: new Date(),
        })
        .where(and(eq(csys.itemId, itemId), eq(csys.revision, revision)));

      return json({ success: true, message: "Record updated" });
    } else {
      // Insert new record
      await db.insert(csys).values({
        itemId,
        revision,
        data,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      return json({ success: true, message: "Record created" });
    }
  } catch (error) {
    console.error("Database error:", error);
    return json({ error: "Failed to save data" }, { status: 500 });
  }
}
