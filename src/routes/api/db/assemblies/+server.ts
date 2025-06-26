import { json } from "@sveltejs/kit";
import { db } from "$lib/server/db";
import { assemblies } from "$lib/server/db/schema";
import { desc, eq, and } from "drizzle-orm";
import type { RequestEvent } from "@sveltejs/kit";

export async function GET({ url }: RequestEvent) {
  try {
    // Get filter parameters
    const productGroup = url.searchParams.get("productGroup");
    const projectId = url.searchParams.get("projectId");
    const configHash = url.searchParams.get("hash");

    // Build where conditions
    const conditions = [];

    if (configHash) {
      // If we have a hash, that's our primary filter - ignore project filters
      // since we want to find matching assemblies across ALL projects
      conditions.push(eq(assemblies.configurationHash, configHash));
    } else {
      // Only apply other filters if we're not doing a hash lookup
      if (productGroup) {
        conditions.push(eq(assemblies.productGroup, productGroup));
      }
      if (projectId) {
        conditions.push(eq(assemblies.projectId, projectId));
      }
    }

    // Execute query based on conditions
    let results;
    if (conditions.length > 0) {
      results = await db
        .select()
        .from(assemblies)
        .where(and(...conditions))
        .orderBy(desc(assemblies.createdAt))
        .limit(500);
    } else {
      // If no filters, get 500 most recent assemblies
      results = await db
        .select()
        .from(assemblies)
        .orderBy(desc(assemblies.createdAt))
        .limit(500);
    }

    return json(results);
  } catch (error) {
    console.error("Error fetching assemblies:", error);
    return json({ error: "Failed to fetch assemblies" }, { status: 500 });
  }
}

export async function POST({ request }) {
  try {
    const body = await request.json();
    const result = await db
      .insert(assemblies)
      .values({
        productGroup: body.productGroup,
        teamcenterID: body.teamcenterID,
        revision: body.revision,
        data: body.data,
        projectId: body.projectId,
        notes: body.notes,
        configurationHash: body.configurationHash,
      })
      .returning();

    return json(result[0]);
  } catch (error) {
    console.error("Error creating assembly:", error);
    return json({ error: "Failed to create assembly" }, { status: 500 });
  }
}

export async function DELETE({ request }: RequestEvent) {
  try {
    const body = await request.json();
    const id = body.id;

    if (!id) {
      return json({ error: "Missing 'id' in request body" }, { status: 400 });
    }

    // Get the current assembly
    const [assembly] = await db
      .select()
      .from(assemblies)
      .where(eq(assemblies.id, id));

    if (!assembly) {
      return json({ error: "Assembly not found" }, { status: 404 });
    }

    // Update the projectId to add -DEP suffix
    await db
      .update(assemblies)
      .set({
        projectId: `${assembly.projectId}-DEP`,
      })
      .where(eq(assemblies.id, id));

    return json({ success: true });
  } catch (error) {
    console.error("Error deprecating assembly:", error);
    return json({ error: "Failed to deprecate assembly" }, { status: 500 });
  }
}
