import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { db } from "$lib/server/db";
import { partsCatalog } from "$lib/server/db/schema";
import { eq, sql } from "drizzle-orm";

// GET - Fetch unique system types
export const GET: RequestHandler = async () => {
  try {
    // Get unique system types from database
    const dbSystemTypes = await db
      .selectDistinct({ systemType: partsCatalog.systemType })
      .from(partsCatalog)
      .where(eq(partsCatalog.active, true))
      .orderBy(partsCatalog.systemType);

    // Hardcoded system types (from existing code)
    const hardcodedSystemTypes = [
      "fire",
      "electrical",
      "hvac",
      "plumbing",
      "wasteSupply",
      "supplyPlumbing",
      "hvacRefrigerant",
      "hvacDuct",
      "hvacCondensate",
    ];

    // Combine and deduplicate
    const allSystemTypes = Array.from(
      new Set([
        ...hardcodedSystemTypes,
        ...dbSystemTypes.map((item) => item.systemType),
      ])
    ).sort();

    // Map to display names (you may want to move this to a config)
    const systemTypeDisplayNames = {
      fire: "Fire Safety",
      electrical: "Electrical",
      hvac: "HVAC",
      plumbing: "Plumbing",
      wasteSupply: "Waste Supply",
      supplyPlumbing: "Supply Plumbing",
      hvacRefrigerant: "HVAC Refrigerant",
      hvacDuct: "HVAC Duct",
      hvacCondensate: "HVAC Condensate",
    };

    const systemTypes = allSystemTypes.map((type) => ({
      value: type,
      label:
        systemTypeDisplayNames[type as keyof typeof systemTypeDisplayNames] ||
        type.charAt(0).toUpperCase() + type.slice(1),
    }));

    return json({
      success: true,
      data: systemTypes,
    });
  } catch (error) {
    console.error("Error fetching system types:", error);
    return json(
      {
        success: false,
        error: "Failed to fetch system types",
      },
      { status: 500 }
    );
  }
};

