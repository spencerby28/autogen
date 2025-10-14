import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { db } from "$lib/server/db";
import { partsCatalog } from "$lib/server/db/schema";
import { eq, and, or, ilike } from "drizzle-orm";

// GET - Fetch parts catalog with filtering
export const GET: RequestHandler = async ({ url }) => {
  try {
    const systemType = url.searchParams.get("systemType");
    const search = url.searchParams.get("search");
    const source = url.searchParams.get("source"); // "hardcoded", "user", or "all"

    let query = db
      .select()
      .from(partsCatalog)
      .where(eq(partsCatalog.active, true));

    // Apply filters
    if (systemType) {
      query = query.where(eq(partsCatalog.systemType, systemType));
    }

    if (source && source !== "all") {
      query = query.where(eq(partsCatalog.source, source));
    }

    if (search) {
      const searchTerm = `%${search}%`;
      query = query.where(
        or(
          ilike(partsCatalog.name, searchTerm),
          ilike(partsCatalog.description, searchTerm),
          ilike(partsCatalog.tcId, searchTerm),
          ilike(partsCatalog.manufacturer, searchTerm),
          ilike(partsCatalog.modelNumber, searchTerm)
        )
      );
    }

    const parts = await query.orderBy(
      partsCatalog.systemType,
      partsCatalog.name
    );

    return json({
      success: true,
      data: parts,
    });
  } catch (error) {
    console.error("Error fetching parts catalog:", error);
    return json(
      {
        success: false,
        error: "Failed to fetch parts catalog",
      },
      { status: 500 }
    );
  }
};

// POST - Add new part
export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    const {
      tcId,
      name,
      systemType,
      description,
      manufacturer,
      modelNumber,
      createdBy,
      notes,
    } = body;

    // Validate required fields
    if (!tcId || !name || !systemType) {
      return json(
        {
          success: false,
          error: "TC ID, name, and system type are required",
        },
        { status: 400 }
      );
    }

    // Check if TC ID already exists
    const existing = await db
      .select()
      .from(partsCatalog)
      .where(and(eq(partsCatalog.tcId, tcId), eq(partsCatalog.active, true)))
      .limit(1);

    if (existing.length > 0) {
      return json(
        {
          success: false,
          error: `Part with TC ID ${tcId} already exists`,
        },
        { status: 409 }
      );
    }

    // Insert new part
    const [newPart] = await db
      .insert(partsCatalog)
      .values({
        tcId,
        name,
        systemType,
        description,
        manufacturer,
        modelNumber,
        createdBy,
        source: "user",
        notes,
      })
      .returning();

    return json({
      success: true,
      data: newPart,
    });
  } catch (error) {
    console.error("Error adding part:", error);
    return json(
      {
        success: false,
        error: "Failed to add part",
      },
      { status: 500 }
    );
  }
};

// PUT - Update existing part
export const PUT: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    const {
      id,
      tcId,
      name,
      systemType,
      description,
      manufacturer,
      modelNumber,
      notes,
    } = body;

    if (!id) {
      return json(
        {
          success: false,
          error: "Part ID is required",
        },
        { status: 400 }
      );
    }

    // Check if part exists and is user-created (can't edit hardcoded parts)
    const existing = await db
      .select()
      .from(partsCatalog)
      .where(
        and(
          eq(partsCatalog.id, id),
          eq(partsCatalog.source, "user"),
          eq(partsCatalog.active, true)
        )
      )
      .limit(1);

    if (existing.length === 0) {
      return json(
        {
          success: false,
          error: "Part not found or cannot be edited",
        },
        { status: 404 }
      );
    }

    // Update part
    const [updatedPart] = await db
      .update(partsCatalog)
      .set({
        tcId,
        name,
        systemType,
        description,
        manufacturer,
        modelNumber,
        notes,
        updatedAt: new Date(),
      })
      .where(eq(partsCatalog.id, id))
      .returning();

    return json({
      success: true,
      data: updatedPart,
    });
  } catch (error) {
    console.error("Error updating part:", error);
    return json(
      {
        success: false,
        error: "Failed to update part",
      },
      { status: 500 }
    );
  }
};

// DELETE - Soft delete part (set active = false)
export const DELETE: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    const { id } = body;

    if (!id) {
      return json(
        {
          success: false,
          error: "Part ID is required",
        },
        { status: 400 }
      );
    }

    // Check if part exists and is user-created
    const existing = await db
      .select()
      .from(partsCatalog)
      .where(
        and(
          eq(partsCatalog.id, id),
          eq(partsCatalog.source, "user"),
          eq(partsCatalog.active, true)
        )
      )
      .limit(1);

    if (existing.length === 0) {
      return json(
        {
          success: false,
          error: "Part not found or cannot be deleted",
        },
        { status: 404 }
      );
    }

    // Soft delete
    await db
      .update(partsCatalog)
      .set({
        active: false,
        updatedAt: new Date(),
      })
      .where(eq(partsCatalog.id, id));

    return json({
      success: true,
      message: "Part deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting part:", error);
    return json(
      {
        success: false,
        error: "Failed to delete part",
      },
      { status: 500 }
    );
  }
};

