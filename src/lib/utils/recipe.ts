import { writable } from "svelte/store";
import { createCenteredAssemblyPayload } from "$lib/combo-assembly-centered";

// ------------------------------------------------------------
// Types lifted from run-output domain (kept loose for MVP)
// ------------------------------------------------------------
export interface RunOutputRaw {
  id: string;
  properties: any;
  geometry: any;
}

export interface ChildPart {
  itemId: string;
  revision: string;
  name: string;
  geometry: any;
  rotation?: number; // degrees – as received from run-output JSON
}

export interface WrapperEntry {
  id: string;
  recipeName: string;
  geometry: any;
  children: ChildPart[];
  properties?: {
    absoluteCenterPosition?: [number, number];
    [key: string]: any;
  };
}

// ------------------------------------------------------------
// Public reactive store collecting parts the user wants to batch-build.
// Each entry becomes an Atlantis part with identity matrix.
// ------------------------------------------------------------
export const batchParts = writable<Array<{ itemId: string; revision: string }>>(
  []
);

export function addPartToBatch(itemId: string, revision: string) {
  batchParts.update((arr) => {
    if (arr.some((p) => p.itemId === itemId && p.revision === revision)) {
      return arr; // already present
    }
    return [...arr, { itemId, revision }];
  });
}

export function removePartFromBatch(itemId: string, revision: string) {
  batchParts.update((arr) =>
    arr.filter((p) => !(p.itemId === itemId && p.revision === revision))
  );
}

// ------------------------------------------------------------
// Parse raw run outputs → wrapper entries
// ------------------------------------------------------------
export function extractWrappers(outputs: RunOutputRaw[]): WrapperEntry[] {
  if (!Array.isArray(outputs)) return [];

  // Map from child ID → raw child (for quick look-up)
  const idToChild = new Map<string, RunOutputRaw>();
  outputs.forEach((o) => idToChild.set(o.id, o));

  const wrappers: WrapperEntry[] = [];

  for (const out of outputs) {
    const pr = out.properties?.partRecipe;
    if (!pr) continue; // not a wrapper

    // Get children from partRecipe.children instead of groupedWith
    const children: ChildPart[] = [];

    // Prefer embedded children list when present, otherwise fall back to
    // the legacy `groupedWith` array of identifiers.
    if (Array.isArray(pr.children) && pr.children.length) {
      pr.children.forEach((child: any) => {
        const pg = child.properties?.productGroup;
        if (pg) {
          children.push({
            itemId: pg.itemId,
            revision: pg.revision,
            name: pg.name,
            geometry: child.geometry,
            rotation: child.properties?.rotation ?? 0,
          });
        }
      });
    } else if (Array.isArray(out.properties?.groupedWith)) {
      out.properties.groupedWith.forEach((childId: string) => {
        const childRaw = idToChild.get(childId);
        if (!childRaw) return; // unmatched – ignore

        const pg = childRaw.properties?.productGroup;
        if (pg) {
          children.push({
            itemId: pg.itemId,
            revision: pg.revision,
            name: pg.name,
            geometry: childRaw.geometry,
            rotation: childRaw.properties?.rotation ?? 0,
          });
        }
      });
    }

    wrappers.push({
      id: out.id,
      recipeName: pr.name,
      geometry: out.geometry,
      children,
      properties: {
        absoluteCenterPosition: out.properties?.absoluteCenterPosition,
        ...out.properties,
      },
    });
  }

  return wrappers;
}

// ------------------------------------------------------------
// Count unique parts and return with count information
// ------------------------------------------------------------
export function countUniqueParts(
  children: ChildPart[]
): Array<ChildPart & { count: number }> {
  const counts = new Map<string, { part: ChildPart; count: number }>();

  children.forEach((child) => {
    const key = child.itemId; // Group by itemId only, ignore revision
    if (counts.has(key)) {
      counts.get(key)!.count++;
    } else {
      counts.set(key, { part: child, count: 1 });
    }
  });

  // Sort by itemId (lowest to highest) for consistent ordering
  return Array.from(counts.values())
    .map(({ part, count }) => ({ ...part, count }))
    .sort((a, b) => a.itemId.localeCompare(b.itemId));
}

// Transform wrapper to centered assembly format and compute hash
export async function transformWrapperToCentered(
  wrapper: WrapperEntry,
  csysData: any[] = []
): Promise<{
  hash: string;
  payload: any;
  hashInput: any; // The pure input that gets hashed
  parts: Array<{
    itemId: string;
    revision: string;
    name: string;
    count: number;
    csysRevision?: string;
  }>;
}> {
  console.log(`[DEBUG] transformWrapperToCentered for: ${wrapper.recipeName}`);
  console.log(`[DEBUG] CSYS data available:`, csysData.length, "entries");
  console.log(
    `[DEBUG] Children:`,
    wrapper.children.map((c) => ({
      itemId: c.itemId,
      revision: c.revision,
      name: c.name,
    }))
  );

  // Helper to increment revision (from combo-centered workflow)
  const inc = (rev: string): string => {
    if (!rev) return rev;
    const paddingLength = rev.length;
    const n = parseInt(rev, 10);
    if (isNaN(n)) return rev;
    const next = n + 1;
    return String(next).padStart(paddingLength, "0");
  };

  // Track CSYS revisions for each part for display purposes
  const partCSYSInfo = new Map<string, string>();

  // FIRST: Always populate CSYS info for all children before any logic branches
  // This ensures children show their CSYS status regardless of parent status
  wrapper.children.forEach((child) => {
    if (Array.isArray(csysData)) {
      const entriesForItem = csysData.filter((e) => e.itemId === child.itemId);
      if (entriesForItem.length > 0) {
        const latestEntry = entriesForItem.reduce((latest, current) => {
          const latestRev = parseInt(latest.revision, 10) || 0;
          const currentRev = parseInt(current.revision, 10) || 0;
          return currentRev > latestRev ? current : latest;
        });
        partCSYSInfo.set(child.itemId, latestEntry.revision);
        console.log(
          `[DEBUG] Found CSYS for child ${child.itemId}: rev ${latestEntry.revision}`
        );
      }
    }
  });

  // ------------------------------------------------------------
  // Parent selection logic
  // ------------------------------------------------------------
  // 1) Prefer a part whose name includes "casing" (legacy fenestration flow)
  // 2) Otherwise use the first polygon-geometry child **with** CSYS data (e.g. Technical Track)
  // 3) Finally fall back to the wrapper itself with an identity CSYS
  // ------------------------------------------------------------

  const casingChild = wrapper.children.find((child) =>
    child.name.toLowerCase().includes("casing")
  );

  let parentOutput: any;
  let mainItemId: string;

  if (casingChild) {
    // ------------------------------
    // Case 1 – Casing-based parent
    // ------------------------------
    console.log(
      `[DEBUG] Found casing child: ${casingChild.name} (${casingChild.itemId})`
    );

    // Look up CSYS for the casing
    let casingCSYS: any | null = null;
    if (Array.isArray(csysData)) {
      const entries = csysData.filter((e) => e.itemId === casingChild.itemId);
      if (entries.length > 0) {
        const latest = entries.reduce((latest, current) => {
          const latestRev = parseInt(latest.revision, 10) || 0;
          const currentRev = parseInt(current.revision, 10) || 0;
          return currentRev > latestRev ? current : latest;
        });
        casingCSYS = latest.data;
        console.log(
          `[DEBUG] Using CSYS for casing ${casingChild.itemId}: rev ${latest.revision}`
        );
      }
    }

    if (!casingCSYS) {
      const uniqueParts = countUniquePartsWithCSYS(
        wrapper.children,
        partCSYSInfo
      );
      return {
        hash: "NEEDS_CSYS",
        payload: null,
        hashInput: null,
        parts: uniqueParts,
      };
    }

    parentOutput = {
      geometry: casingChild.geometry,
      properties: {
        name: casingChild.name,
        filename: "CASING_PARENT",
        rotation: casingChild.rotation ?? 0,
        itemId: casingChild.itemId,
        revision: casingChild.revision,
        csys: casingCSYS,
      },
    };
    mainItemId = casingChild.itemId;
  } else {
    // ------------------------------
    // Case 2/3 – Polygon child fallback or wrapper-identity
    // ------------------------------
    const polygonParent = wrapper.children.find(
      (c) => c.geometry?.type?.toLowerCase() === "polygon"
    );

    let polygonCSYS: any | null = null;
    if (polygonParent && Array.isArray(csysData)) {
      const entries = csysData.filter((e) => e.itemId === polygonParent.itemId);
      if (entries.length > 0) {
        const latest = entries.reduce((latest, current) => {
          const latestRev = parseInt(latest.revision, 10) || 0;
          const currentRev = parseInt(current.revision, 10) || 0;
          return currentRev > latestRev ? current : latest;
        });
        polygonCSYS = latest.data;
        console.log(
          `[DEBUG] Using polygon child ${polygonParent.itemId} as parent (CSYS rev ${latest.revision})`
        );
      }
    }

    if (polygonParent && polygonCSYS) {
      // Promote polygon child to parent
      parentOutput = {
        geometry: polygonParent.geometry,
        properties: {
          name: polygonParent.name,
          filename: "POLYGON_PARENT",
          rotation: polygonParent.rotation ?? 0,
          itemId: polygonParent.itemId,
          revision: polygonParent.revision,
          csys: polygonCSYS,
        },
      };
      mainItemId = polygonParent.itemId;
    } else {
      console.log(
        `[DEBUG] No suitable polygon child found – falling back to wrapper with identity CSYS`
      );

      const parentCSYS = {
        name: "WRAPPER_ORIGIN",
        origin: { X: 0, Y: 0, Z: 0 },
        xAxis: { X: 1, Y: 0, Z: 0 },
        yAxis: { X: 0, Y: 1, Z: 0 },
        zAxis: { X: 0, Y: 0, Z: 1 },
      };

      parentOutput = {
        geometry: wrapper.geometry,
        properties: {
          name: wrapper.recipeName,
          filename: "WRAPPER",
          rotation: 0,
          itemId: wrapper.id,
          revision: "00",
          csys: parentCSYS,
        },
      };
      mainItemId = wrapper.id;
    }
  }

  // ------------------------------------------------------------
  // Build child outputs, excluding the selected parent
  // ------------------------------------------------------------
  const childOutputs = wrapper.children
    .filter((child) => child.itemId !== mainItemId)
    .map((child) => {
      // Look up CSYS data - always use most recent revision
      let csysEntry: any | null = null;
      if (Array.isArray(csysData)) {
        const entriesForItem = csysData.filter(
          (e) => e.itemId === child.itemId
        );
        if (entriesForItem.length > 0) {
          const latestEntry = entriesForItem.reduce((latest, current) => {
            const latestRev = parseInt(latest.revision, 10) || 0;
            const currentRev = parseInt(current.revision, 10) || 0;
            return currentRev > latestRev ? current : latest;
          });
          csysEntry = latestEntry.data;
          console.log(
            `[DEBUG] Using CSYS for ${child.itemId}: rev ${latestEntry.revision}`
          );
        }
      }

      return {
        geometry: child.geometry,
        properties: {
          name: child.name,
          filename: "CHILD",
          rotation: child.rotation ?? 0,
          itemId: child.itemId,
          revision: child.revision,
          csys: csysEntry,
        },
      };
    });

  const allOutputs = [parentOutput, ...childOutputs];

  // Check if any children have CSYS
  const childrenWithCSYS = childOutputs.filter(
    (c) => c.properties.csys !== null
  );
  console.log(
    `[DEBUG] Children with CSYS: ${childrenWithCSYS.length}/${childOutputs.length}`
  );

  try {
    // Increment revision numbers to match what would be built (from combo-centered workflow)
    const outputsWithIncrementedRevisions = allOutputs.map((out) => ({
      ...out,
      properties: {
        ...out.properties,
        revision: inc(out.properties.revision),
      },
    }));

    console.log(`[DEBUG] Attempting to create centered payload...`);
    // Build centered payload (this creates the normalized coordinates)
    const payload = createCenteredAssemblyPayload(
      outputsWithIncrementedRevisions as any,
      {
        mainItemId: mainItemId,
      }
    );

    console.log(`[DEBUG] Payload created successfully, computing hash...`);
    // Compute exact hash using the same logic as combo-centered workflow
    const { hash, hashInput } = await computePureHashWithInput(payload.parts);
    console.log(`[DEBUG] Generated hash: ${hash}`);

    // Count unique parts for display with CSYS info
    const uniqueParts = countUniquePartsWithCSYS(
      wrapper.children,
      partCSYSInfo
    );

    return { hash, payload, hashInput, parts: uniqueParts };
  } catch (err) {
    console.log(`[DEBUG] Error creating centered payload:`, err);
    // If CSYS missing, return basic info
    const uniqueParts = countUniquePartsWithCSYS(
      wrapper.children,
      partCSYSInfo
    );
    return {
      hash: "NEEDS_CSYS",
      payload: null,
      hashInput: null,
      parts: uniqueParts,
    };
  }
}

// Exact hash computation from combo-centered workflow - returns both hash and input
async function computePureHashWithInput(
  parts: any[]
): Promise<{ hash: string; hashInput: any }> {
  // Import the same logic from comboTitleAsync but only return the hash part
  const { sortParts, canonicalise, stableStringify } = await import(
    "$lib/combo-parts"
  );

  // Remove revisions from parts to make hash revision-agnostic
  const partsWithoutRevisions = parts.map((p) => ({
    itemId: p.itemId,
    revision: "00",
    xform: p.xform,
  }));

  // Use canonicalise with 0.001 tolerance for 3 decimal places
  const canon = sortParts(canonicalise(partsWithoutRevisions));
  const str = stableStringify(canon);

  // Check if we're in a browser environment with crypto support
  const isBrowser = typeof window !== "undefined";
  const hasCrypto = isBrowser && window.crypto && window.crypto.subtle;

  let hash: string;
  if (hasCrypto) {
    // Browser path - use Web Crypto API
    const data = new TextEncoder().encode(str);
    const digest = await window.crypto.subtle.digest("SHA-256", data);
    const hashHex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 8)
      .toUpperCase();
    hash = hashHex; // Return only the hash, not CMB_parent_hash
  } else {
    // SSR path - use simple hash
    let hashNum = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hashNum = (hashNum << 5) - hashNum + char;
      hashNum = hashNum & hashNum; // Convert to 32-bit integer
    }
    hash = Math.abs(hashNum).toString(16).slice(0, 8).toUpperCase();
  }

  return {
    hash,
    hashInput: {
      originalParts: parts,
      canonicalized: canon,
      stringified: str,
    },
  };
}

// Exact hash computation from combo-centered workflow (backwards compatibility)
async function computePureHash(parts: any[]): Promise<string> {
  const { hash } = await computePureHashWithInput(parts);
  return hash;
}

// Count unique parts and return with count and CSYS revision information
function countUniquePartsWithCSYS(
  children: ChildPart[],
  partCSYSInfo: Map<string, string>
): Array<ChildPart & { count: number; csysRevision?: string }> {
  const counts = new Map<string, { part: ChildPart; count: number }>();

  children.forEach((child) => {
    const key = child.itemId; // Group by itemId only, ignore revision
    if (counts.has(key)) {
      counts.get(key)!.count++;
    } else {
      counts.set(key, { part: child, count: 1 });
    }
  });

  // Sort by itemId (lowest to highest) for consistent ordering
  return Array.from(counts.values())
    .map(({ part, count }) => ({
      ...part,
      count,
      csysRevision: partCSYSInfo.get(part.itemId),
    }))
    .sort((a, b) => a.itemId.localeCompare(b.itemId));
}

// Client-side build function that handles the complete build process
export async function buildRecipe(
  payload: any,
  recipeName: string,
  hash: string,
  projectId?: string
): Promise<{
  success: boolean;
  message: string;
  atlantisResult?: any;
  dbRecord?: any;
  error?: string;
}> {
  try {
    console.log(
      `[BUILD] Starting build for recipe: ${recipeName}, hash: ${hash}, project: ${
        projectId || "none"
      }`
    );

    // Step 1: Send build request to Atlantis
    const atlantisResponse = await fetch("/api/atlantis/assembly", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!atlantisResponse.ok) {
      const error = await atlantisResponse.text();
      console.error(`[BUILD] Atlantis build failed:`, error);
      return {
        success: false,
        message: `Atlantis build failed: ${error}`,
        error,
      };
    }

    const atlantisResult = await atlantisResponse.json();
    console.log(`[BUILD] Atlantis build successful:`, atlantisResult);

    // Step 2: Save to assemblies database
    const teamcenterID = atlantisResult.data?.itemId || null;
    const revision = atlantisResult.data?.revisionId || "01";
    const dbProjectId = projectId || null; // Use passed project ID

    const dbPayload = {
      productGroup: recipeName,
      projectId: dbProjectId,
      teamcenterID: teamcenterID,
      revision: revision,
      notes: `Built from recipe: ${recipeName}`,
      configurationHash: hash,
      data: {
        originalPayload: payload,
        atlantisResponse: atlantisResult,
        assemblyName: payload.assemblyName,
        assemblyDescription: payload.assemblyDescription,
        partsCount: payload.parts?.length || 0,
      },
    };

    console.log(`[BUILD] Database payload:`, {
      ...dbPayload,
      data: { ...dbPayload.data, originalPayload: "[PAYLOAD_OMITTED]" },
    });

    const dbResponse = await fetch("/api/db/assemblies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dbPayload),
    });

    if (!dbResponse.ok) {
      const dbError = await dbResponse.text();
      console.error(`[BUILD] Database save failed:`, dbError);
      return {
        success: false,
        message: `Build succeeded but database save failed: ${dbError}`,
        atlantisResult,
        error: dbError,
      };
    }

    const dbRecord = await dbResponse.json();
    console.log(`[BUILD] Saved to database:`, dbRecord);

    return {
      success: true,
      message: `Build completed for ${recipeName}`,
      atlantisResult,
      dbRecord,
    };
  } catch (error) {
    console.error("[BUILD] Build request failed:", error);
    return {
      success: false,
      message: `Build request failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
