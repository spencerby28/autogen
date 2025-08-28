/**
 * Simple TC ID generator - creates a new assembly with a single component at world origin
 */

import { IDENTITY_MATRIX } from "./assembly";

export interface TCGeneratorPayload {
  assemblyName: string;
  assemblyDescription: string;
  parts: {
    itemId: string;
    revision: string;
    xform: number[];
  }[];
  documentType?: string;
}

export async function createSingleComponentAssembly(
  assemblyName: string,
  assemblyDescription: string,
  componentItemId: string,
  componentRevision: string
): Promise<Response> {
  const payload: TCGeneratorPayload = {
    assemblyName,
    assemblyDescription,
    parts: [
      {
        itemId: componentItemId,
        revision: componentRevision,
        xform: IDENTITY_MATRIX, // Places component at world origin (0,0,0)
      },
    ],
    documentType: "C",
  };

  console.log("[TC Generator] Creating assembly with payload:", payload);

  const response = await fetch("/api/atlantis/assembly", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  // Record in database if successful
  if (response.ok) {
    try {
      const result = await response.json();
      if (result.success) {
        await fetch("/api/db/assemblies", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productGroup: "_tc_generator_",
            teamcenterID: result.data.itemId,
            revision: result.data.revisionId,
            projectId: null,
            data: {
              uid: result.data.uid,
              assemblyName: result.data.assemblyName,
              warnings: result.data.warnings,
              originalPayload: payload,
            },
            notes: `Generated assembly containing ${componentItemId}:${componentRevision} at world origin`,
          }),
        });
      }
      // Attach result data for caller access
      (response as any).resultData = result;
    } catch (err) {
      console.error("[TC Generator] Failed to record assembly:", err);
    }
  }

  return response;
}
