/*
 * Build a payload for Atlantis "/assembly" endpoint based on:
 *   1. Run outputs coming from the Blackbird "run" service (see +page.svelte)
 *   2. PGD data previously stored into the local Postgres table via /api/db
 *
 * The logic replicates the original Python "assemble.py" script and therefore
 * follows the same mathematics:
 *   • A 4×4 placement matrix is constructed from each item's 2-D geometry
 *     (centroid-based) plus its nominal rotation (0/90/180/270).
 *   • The inverse PGD matrix (World → PGD) is derived from the saved axis
 *     vectors + origin coming from 'csys' table.
 *   • Final transform = placement × inv(PGD)
 *
 * NOTE: The Python implementation this is based on does not apply any additional
 * rotations after the matrix multiplication. The RZ_NEG_90 constant is defined
 * for potential future use but is not currently applied.
 */

import type { PGDEntry, Geometry, RunOutput } from "./types";

// ---------------------------------------------------------------------------
// Generic matrix helpers (row-major 4×4)
// ---------------------------------------------------------------------------
export type Matrix4 = number[]; // length 16, row-major

const EPS = 1e-10;

function clampFloat(x: number): number {
  // Snap to 0 or ±1 when extremely close to kill tiny FP noise
  if (Math.abs(x) < EPS) return 0;
  if (Math.abs(Math.abs(x) - 1) < EPS) return x > 0 ? 1 : -1;
  return x;
}

function normalizeMatrix(m: Matrix4): Matrix4 {
  return m.map(clampFloat);
}

export function multiplyMatrices(A: Matrix4, B: Matrix4): Matrix4 {
  const C = new Array<number>(16).fill(0);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) {
        s += A[i * 4 + k] * B[k * 4 + j];
      }
      C[i * 4 + j] = s;
    }
  }
  return normalizeMatrix(C);
}

export const IDENTITY_MATRIX: Matrix4 = [
  1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
];

// Fixed –90 deg rotation about Z axis (row-major)
const RZ_NEG_90: Matrix4 = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// ---------------------------------------------------------------------------
// Geometry helpers – work with GeoJSON-like structures used by run outputs
// ---------------------------------------------------------------------------

function centroidOfPolygon(coords: number[][]): [number, number] {
  // Drop duplicate closing vertex if present
  const last = coords[coords.length - 1];
  const ring =
    last[0] === coords[0][0] && last[1] === coords[0][1]
      ? coords.slice(0, -1)
      : coords;

  // Standard shoelace formula including closing edge (i,n-1 to 0)
  let area = 0;
  let cx = 0;
  let cy = 0;
  const n = ring.length;

  // Debug: log first few coordinates
  // console.log("Polygon coords (first 3):", ring.slice(0, 3));

  for (let i = 0; i < n; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % n];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  area *= 0.5;
  if (Math.abs(area) < EPS) {
    // Fallback – degenerate polygon
    const xs = ring.map((c) => c[0]);
    const ys = ring.map((c) => c[1]);
    return [
      xs.reduce((a, b) => a + b, 0) / xs.length,
      ys.reduce((a, b) => a + b, 0) / ys.length,
    ];
  }
  cx /= 6 * area;
  cy /= 6 * area;

  // console.log("Calculated centroid:", [cx, cy]);
  console.log(
    `[Centroid] poly vertices=${ring.length}, area=${area.toFixed(
      2
    )}, centroid=(${cx.toFixed(2)}, ${cy.toFixed(2)})`
  );

  const [minX, maxX, minY, maxY] = [
    Math.min(...ring.map((c) => c[0])),
    Math.max(...ring.map((c) => c[0])),
    Math.min(...ring.map((c) => c[1])),
    Math.max(...ring.map((c) => c[1])),
  ];
  console.log(
    `[BBox mid] (${((minX + maxX) / 2).toFixed(2)}, ${(
      (minY + maxY) /
      2
    ).toFixed(2)})`
  );

  return [cx, cy];
}

function centroidOfLine(coords: number[][]): [number, number] {
  const mid = coords[Math.floor(coords.length / 2)];
  return [mid[0], mid[1]];
}

function centroidOfGeometry(geom: Geometry): [number, number] {
  const type = geom.type.toLowerCase();
  if (type === "polygon") {
    return centroidOfPolygon(geom.coordinates[0]); // outer ring
  }
  if (type === "line" || type === "linestring") {
    return centroidOfLine(geom.coordinates);
  }
  if (type === "point") {
    return [geom.coordinates[0], geom.coordinates[1]];
  }
  throw new Error(`Unsupported geometry type: ${geom.type}`);
}

function placementMatrixFromItem(item: RunOutput): Matrix4 | null {
  if (!item.geometry) return null;

  // Check for explicit center position override
  let cx: number, cy: number;
  if (
    item.properties?.absoluteCenterPosition &&
    Array.isArray(item.properties.absoluteCenterPosition) &&
    item.properties.absoluteCenterPosition.length >= 2
  ) {
    // Use the provided absolute center position
    cx = item.properties.absoluteCenterPosition[0];
    cy = item.properties.absoluteCenterPosition[1];
    console.log(
      `[Placement] ${
        item.properties?.name ?? item.itemId
      } – using absoluteCenterPosition=(${cx}, ${cy})`
    );
  } else {
    // Calculate centroid from geometry
    [cx, cy] = centroidOfGeometry(item.geometry as Geometry);
    console.log(
      `[Placement] ${
        item.properties?.name ?? item.itemId
      } – calculated centroid=(${cx.toFixed(2)}, ${cy.toFixed(2)})`
    );
  }

  // Extract rotation (degrees) from multiple possible locations
  const rawRotation = item.rotation ?? item.properties?.rotation ?? 0;
  // console.log("Raw rotation value:", rawRotation);

  // Subtract 90 degrees from the rotation as per legacy requirement
  let thetaDeg = rawRotation - 90;
  // console.log("Adjusted rotation (after -90):", thetaDeg);

  const thetaRad = (thetaDeg * Math.PI) / 180;
  const cos = Math.cos(thetaRad);
  const sin = Math.sin(thetaRad);

  // Standard 2D rotation matrix in homogeneous coordinates
  // [cos  -sin  0  tx]
  // [sin   cos  0  ty]
  // [0     0    1  0 ]
  // [0     0    0  1 ]
  const m: Matrix4 = [
    cos,
    -sin,
    0,
    cx,
    sin,
    cos,
    0,
    cy,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    1,
  ];

  console.log(`Rotation matrix for ${thetaDeg}°:`, [
    `[${cos.toFixed(2)}, ${(-sin).toFixed(2)}, 0, ${cx.toFixed(1)}]`,
    `[${sin.toFixed(2)}, ${cos.toFixed(2)}, 0, ${cy.toFixed(1)}]`,
  ]);

  return normalizeMatrix(m);
}

// ---------------------------------------------------------------------------
// Generic 4×4 inversion (row-major). Ported from MESA implementation so we do
// not rely on orthonormal assumption – gives parity with Python/NumPy.
// ---------------------------------------------------------------------------

function invertMatrix4(m: Matrix4): Matrix4 | null {
  const inv = new Array<number>(16);

  inv[0] =
    m[5] * m[10] * m[15] -
    m[5] * m[11] * m[14] -
    m[9] * m[6] * m[15] +
    m[9] * m[7] * m[14] +
    m[13] * m[6] * m[11] -
    m[13] * m[7] * m[10];

  inv[4] =
    -m[4] * m[10] * m[15] +
    m[4] * m[11] * m[14] +
    m[8] * m[6] * m[15] -
    m[8] * m[7] * m[14] -
    m[12] * m[6] * m[11] +
    m[12] * m[7] * m[10];

  inv[8] =
    m[4] * m[9] * m[15] -
    m[4] * m[11] * m[13] -
    m[8] * m[5] * m[15] +
    m[8] * m[7] * m[13] +
    m[12] * m[5] * m[11] -
    m[12] * m[7] * m[9];

  inv[12] =
    -m[4] * m[9] * m[14] +
    m[4] * m[10] * m[13] +
    m[8] * m[5] * m[14] -
    m[8] * m[6] * m[13] -
    m[12] * m[5] * m[10] +
    m[12] * m[6] * m[9];

  inv[1] =
    -m[1] * m[10] * m[15] +
    m[1] * m[11] * m[14] +
    m[9] * m[2] * m[15] -
    m[9] * m[3] * m[14] -
    m[13] * m[2] * m[11] +
    m[13] * m[3] * m[10];

  inv[5] =
    m[0] * m[10] * m[15] -
    m[0] * m[11] * m[14] -
    m[8] * m[2] * m[15] +
    m[8] * m[3] * m[14] +
    m[12] * m[2] * m[11] -
    m[12] * m[3] * m[10];

  inv[9] =
    -m[0] * m[9] * m[15] +
    m[0] * m[11] * m[13] +
    m[8] * m[1] * m[15] -
    m[8] * m[3] * m[13] -
    m[12] * m[1] * m[11] +
    m[12] * m[3] * m[9];

  inv[13] =
    m[0] * m[9] * m[14] -
    m[0] * m[10] * m[13] -
    m[8] * m[1] * m[14] +
    m[8] * m[2] * m[13] +
    m[12] * m[1] * m[10] -
    m[12] * m[2] * m[9];

  inv[2] =
    m[1] * m[6] * m[15] -
    m[1] * m[7] * m[14] -
    m[5] * m[2] * m[15] +
    m[5] * m[3] * m[14] +
    m[13] * m[2] * m[7] -
    m[13] * m[3] * m[6];

  inv[6] =
    -m[0] * m[6] * m[15] +
    m[0] * m[7] * m[14] +
    m[4] * m[2] * m[15] -
    m[4] * m[3] * m[14] -
    m[12] * m[2] * m[7] +
    m[12] * m[3] * m[6];

  inv[10] =
    m[0] * m[5] * m[15] -
    m[0] * m[7] * m[13] -
    m[4] * m[1] * m[15] +
    m[4] * m[3] * m[13] +
    m[12] * m[1] * m[7] -
    m[12] * m[3] * m[5];

  inv[14] =
    -m[0] * m[5] * m[14] +
    m[0] * m[6] * m[13] +
    m[4] * m[1] * m[14] -
    m[4] * m[2] * m[13] -
    m[12] * m[1] * m[6] +
    m[12] * m[2] * m[5];

  inv[3] =
    -m[1] * m[6] * m[11] +
    m[1] * m[7] * m[10] +
    m[5] * m[2] * m[11] -
    m[5] * m[3] * m[10] -
    m[9] * m[2] * m[7] +
    m[9] * m[3] * m[6];

  inv[7] =
    m[0] * m[6] * m[11] -
    m[0] * m[7] * m[10] -
    m[4] * m[2] * m[11] +
    m[4] * m[3] * m[10] +
    m[8] * m[2] * m[7] -
    m[8] * m[3] * m[6];

  inv[11] =
    -m[0] * m[5] * m[11] +
    m[0] * m[7] * m[9] +
    m[4] * m[1] * m[11] -
    m[4] * m[3] * m[9] -
    m[8] * m[1] * m[7] +
    m[8] * m[3] * m[5];

  inv[15] =
    m[0] * m[5] * m[10] -
    m[0] * m[6] * m[9] -
    m[4] * m[1] * m[10] +
    m[4] * m[2] * m[9] +
    m[8] * m[1] * m[6] -
    m[8] * m[2] * m[5];

  let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];

  if (Math.abs(det) < EPS) return null;

  det = 1.0 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return normalizeMatrix(inv as Matrix4);
}

// ---------------------------------------------------------------------------
// PGD helpers – derive inverse PGD matrix from csys entry using full inversion
// ---------------------------------------------------------------------------

function matrixFromPG(entry: PGDEntry): Matrix4 {
  const { origin: T, xAxis: X, yAxis: Y, zAxis: Z } = entry;
  return [
    X.X,
    Y.X,
    Z.X,
    T.X,
    X.Y,
    Y.Y,
    Z.Y,
    T.Y,
    X.Z,
    Y.Z,
    Z.Z,
    T.Z,
    0,
    0,
    0,
    1,
  ];
}

function inversePGMatrix(entry: PGDEntry): Matrix4 {
  const full = matrixFromPG(entry);
  const inv = invertMatrix4(full);
  return inv ?? IDENTITY_MATRIX;
}

// ---------------------------------------------------------------------------
// Public – Build final transform for a single item
// ---------------------------------------------------------------------------

export function buildFinalTransform(
  item: RunOutput,
  itemId: string,
  revision: string,
  pgMap: Record<string, PGDEntry>,
  useIncrementedRevision: boolean = false
): Matrix4 | null {
  const placement = placementMatrixFromItem(item);
  if (!placement) return null;

  // For CSYS lookup, use incremented revision if requested
  const lookupRevision = useIncrementedRevision
    ? String(Number(revision) + 1).padStart(2, "0")
    : revision;

  const key = `${itemId}:${lookupRevision}`;
  let invPg: Matrix4 = IDENTITY_MATRIX;
  let pgEntry: PGDEntry | null = null;

  if (key in pgMap) {
    pgEntry = pgMap[key];
    invPg = inversePGMatrix(pgEntry);
  }

  // Fallback: if exact revision not found, use highest available revision for this itemId
  if (!pgEntry) {
    const candidates = Object.entries(pgMap)
      .filter(([k, _]) => k.startsWith(`${itemId}:`))
      .map(([k, v]) => ({
        rev: parseInt(k.split(":")[1] ?? "0", 10),
        entry: v,
      }));
    if (candidates.length) {
      const best = candidates.reduce((a, b) => (b.rev > a.rev ? b : a));
      pgEntry = best.entry;
      invPg = inversePGMatrix(pgEntry);
      console.log(
        `[buildFinalTransform] Using fallback PGD rev ${best.rev
          .toString()
          .padStart(2, "0")} for item ${itemId}`
      );
    }
  }

  // Debug logging
  // console.log(`\n=== Transform Debug for ${itemId}:${revision} ===`);
  // console.log("Item name:", item.properties?.name);
  // console.log(
  //   "Item rotation (before -90):",
  //   item.rotation ?? item.properties?.rotation ?? 0
  // );
  // console.log(
  //   "Item rotation (after -90):",
  //   (item.rotation ?? item.properties?.rotation ?? 0) - 90
  // );
  // console.log("Geometry type:", item.geometry?.type);
  if (
    item.geometry?.type?.toLowerCase() === "polygon" &&
    item.geometry.coordinates?.[0]
  ) {
    const coords = item.geometry.coordinates[0];
    console.log("Polygon coordinates:", coords);

    // Calculate bounding box
    const xs = coords.map((c: number[]) => c[0]);
    const ys = coords.map((c: number[]) => c[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    console.log("Bounding box:", {
      minX,
      maxX,
      minY,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    });
  }
  console.log("Placement matrix:", placement);
  console.log("CSYS lookup key:", key);
  console.log("Has PGD entry:", pgEntry !== null);
  if (pgEntry) {
    console.log("PGD origin:", pgEntry.origin);
    console.log("PGD axes:", {
      x: pgEntry.xAxis,
      y: pgEntry.yAxis,
      z: pgEntry.zAxis,
    });
  }
  console.log("Inverse PG matrix:", invPg);

  const world = multiplyMatrices(placement, invPg);
  console.log("Final transform:", world);
  console.log("=== End Transform Debug ===\n");

  return world;
}

// ---------------------------------------------------------------------------
// High-level payload builder
// ---------------------------------------------------------------------------

export interface AssemblyRequestPayload {
  assemblyName: string;
  assemblyDescription: string;
  parts: {
    itemId: string;
    revision: string;
    xform: number[];
  }[];
  documentType?: string;
}

export async function buildAndSendAssembly(
  assemblyName: string,
  assemblyDescription: string,
  productGroupFilename: string,
  runOutputs: RunOutput[],
  csysEntries: { itemId: string; revision: string; data: PGDEntry }[],
  options?: { revisionMap?: Map<string, string> },
  projectNumber?: string,
  overwriteFilename?: boolean
): Promise<Response> {
  // Build PG map keyed by "itemId:revision"
  const pgMap: Record<string, PGDEntry> = {};
  csysEntries.forEach((e) => {
    pgMap[`${e.itemId}:${e.revision}`] = e.data;
  });

  // If overwriteFilename is true, transform the assemblyName according to the rules
  if (overwriteFilename && projectNumber) {
    // Extract the base name without "Assembly" and convert to uppercase
    const baseName = productGroupFilename
      .replace(/\s*Assembly\s*$/i, "")
      .trim()
      .toUpperCase();
    // Add "ASM" and project number with CS prefix if needed
    const projectId = projectNumber.toLowerCase().startsWith("cs")
      ? projectNumber.toUpperCase()
      : `CS${projectNumber}`;
    assemblyName = `${baseName} COMBO ASM, ${projectId}`;
  }

  const parts: AssemblyRequestPayload["parts"] = [];

  for (const output of runOutputs) {
    // Debug log the output structure
    // console.log("\n=== Processing output ===");
    // console.log("Output structure:", {
    //   hasRootProductGroup: !!output.productGroup,
    //   hasPropertiesProductGroup: !!output.properties?.productGroup,
    //   rootProductGroup: output.productGroup,
    //   rotation: output.rotation,
    //   geometry: output.geometry?.type,
    // });

    // Get product group data - prefer root level, fallback to properties
    const productGroup = output.productGroup || output.properties?.productGroup;

    // Only include items belonging to the chosen product-group filename
    if (productGroup?.filename !== productGroupFilename) {
      // console.log(
      //   `Skipping - filename mismatch: ${productGroup?.filename} !== ${productGroupFilename}`
      // );
      continue;
    }

    // ------------------------------------------------------------------
    // Derive itemId / revision – favour the reliable itemRevision string
    // ------------------------------------------------------------------

    let itemId: string | undefined;
    let revision: string | undefined;

    // 1) Attempt to parse `itemRevision` (e.g. "009494\02" or "009494:02")
    const itemRevision = productGroup?.itemRevision;
    if (itemRevision) {
      console.log("Parsing itemRevision:", itemRevision);
      const match = itemRevision.match(/^(\d+)[:\\](\d+)$/);
      if (match) {
        itemId = match[1];
        revision = match[2];
        console.log(
          "Parsed from itemRevision - itemId:",
          itemId,
          "revision:",
          revision
        );
      } else {
        console.warn("Could not parse itemRevision:", itemRevision);
      }
    }

    // 2) Fallbacks if parse failed
    if (!itemId) {
      itemId = output.itemId || productGroup?.itemId;
    }
    if (!revision) {
      revision = output.revision || productGroup?.revision;
    }

    console.log(
      "Resolved identifiers - itemId:",
      itemId,
      "revision:",
      revision
    );
    // Check if we have a custom revision for this item
    const customRevision = options?.revisionMap?.get(itemId ?? "");
    if (customRevision) {
      console.log(`Using custom revision for ${itemId}: ${customRevision}`);
      revision = customRevision;
    }

    // Guard against unresolved identifiers
    if (!itemId || !revision) {
      console.warn("Skipping output - missing itemId/revision:", output);
      continue;
    }

    const xform = buildFinalTransform(output, itemId, revision, pgMap);
    if (!xform) continue;

    console.table({
      itemId,
      revision,
      rotation: output.rotation ?? output.properties?.rotation ?? 0,
      hasPg: `${itemId}:${revision}` in pgMap,
      usedAltKey:
        `${itemId}:${String(Number(revision) + 1).padStart(2, "0")}` in pgMap &&
        !(`${itemId}:${revision}` in pgMap),
      geometryType: output.geometry?.type,
      xform_sample: `[${xform[0].toFixed(1)}, ${xform[1].toFixed(
        1
      )}, ${xform[3].toFixed(1)}, ${xform[4].toFixed(1)}, ${xform[5].toFixed(
        1
      )}, ${xform[7].toFixed(1)}...]`,
    });

    parts.push({
      itemId,
      revision,
      xform,
    });
  }

  const payload: AssemblyRequestPayload = {
    assemblyName,
    assemblyDescription,
    parts,
    documentType: "C",
  };

  const response = await fetch("/api/atlantis/assembly", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  let resultData: any = null;

  if (response.ok) {
    resultData = await response.json();
    if (resultData.success) {
      // Record the assembly in our database
      const dbResponse = await fetch("/api/db/assemblies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productGroup: productGroupFilename,
          teamcenterID: resultData.data.itemId,
          revision: resultData.data.revisionId,
          projectId: projectNumber || null,
          data: {
            uid: resultData.data.uid,
            assemblyName: resultData.data.assemblyName,
            warnings: resultData.data.warnings,
            originalPayload: payload,
          },
        }),
      });

      if (!dbResponse.ok) {
        console.error(
          "Failed to record assembly in database:",
          await dbResponse.text()
        );
      }
    }
  }

  // Expose parsed JSON result for callers (non-standard property)
  try {
    // NOTE: Only works because we already consumed response.json() above.
    // We clone the object we parsed (resultData) so external code can inspect it.
    (response as any).resultData = resultData;
  } catch (_) {
    /* swallow */
  }

  return response;
}

// ---------------------------------------------------------------------------
// Batch-build helper ---------------------------------------------------------
// ---------------------------------------------------------------------------

// Lightweight interface for manual parts supplied directly by the user
export interface ManualPartSpec {
  itemId: string;
  revision: string; // two-digit string, e.g. "00", "01"
}

export interface BatchBuildOptions {
  /**
   * Parts that should be forced into the final assembly with an identity
   * transform (e.g. pre-existing Teamcenter assembly IDs).
   */
  manualParts?: ManualPartSpec[];

  /**
   * Optional descriptive notes that will be saved alongside the *final* (top-level) assembly.
   */
  notes?: string;
}

/**
 * Convenience wrapper that – given a list of product-group filenames –
 *
 *   1. Builds each product-group assembly in parallel (Promise.all).
 *   2. Collects the returned Teamcenter ID / revision for every successful build.
 *   3. Issues a *second* Atlantis `/assembly` request whose parts array contains
 *      every built assembly **and** any `manualParts`, each positioned with the
 *      identity matrix.  This yields a single top-level assembly that references
 *      all sub-assemblies at world-zero.
 *
 * Returns the `Response` object for the final (top-level) assembly request.
 */
export async function buildBatchAssembly(
  assemblyName: string,
  assemblyDescription: string,
  productGroupFilenames: string[],
  runOutputs: RunOutput[],
  csysEntries: { itemId: string; revision: string; data: PGDEntry }[],
  options: BatchBuildOptions = {},
  projectNumber?: string,
  overwriteFilename: boolean = true
): Promise<Response> {
  // First build every selected product-group in parallel — keep the original
  // per-group revision behaviour by re-using buildAndSendAssembly.
  const perGroupPromises = productGroupFilenames.map((pgFilename) =>
    buildAndSendAssembly(
      pgFilename, // use filename as assembly name, too, for sub-assemblies
      assemblyDescription,
      pgFilename,
      runOutputs,
      csysEntries,
      undefined, // no revision map for sub-assemblies
      projectNumber,
      overwriteFilename
    )
  );

  const perGroupResponses = await Promise.allSettled(perGroupPromises);
  console.log("perGroupResponses", perGroupResponses);

  const builtParts: { itemId: string; revision: string }[] = [];
  const failures: string[] = [];

  perGroupResponses.forEach((res, idx) => {
    const filename = productGroupFilenames[idx];
    if (res.status === "fulfilled") {
      const r: any = res.value as any;
      const jsonData: any = (r as any).resultData; // patched below in buildAndSendAssembly
      if (jsonData?.success) {
        builtParts.push({
          itemId: jsonData.data.itemId,
          revision: jsonData.data.revisionId,
        });
      } else {
        failures.push(filename);
      }
    } else {
      failures.push(filename);
    }
  });

  if (failures.length) {
    console.warn(
      "[BatchBuild] Some product-group assemblies failed:",
      failures
    );
  }

  // Append any manual parts the caller supplied
  if (options.manualParts && options.manualParts.length) {
    builtParts.push(...options.manualParts);
  }

  if (builtParts.length === 0) {
    throw new Error("No parts available to build final batch assembly");
  }

  // Build the final top-level payload (all parts at identity)
  const topLevelPayload: AssemblyRequestPayload = {
    assemblyName,
    assemblyDescription,
    parts: builtParts.map((p) => ({
      itemId: p.itemId,
      revision: p.revision,
      xform: IDENTITY_MATRIX,
    })),
    documentType: "C",
  };

  const finalResp = await fetch("/api/atlantis/assembly", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(topLevelPayload),
  });

  // Optionally record this top-level build in Postgres, mimicking the logic in
  // buildAndSendAssembly, but only if the call succeeded.
  try {
    if (finalResp.ok) {
      const resultJson = await finalResp.clone().json();
      if (resultJson?.success) {
        await fetch("/api/db/assemblies", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productGroup: "_batch_", // sentinel value – not tied to a single PG
            teamcenterID: resultJson.data.itemId,
            revision: resultJson.data.revisionId,
            projectId: projectNumber || null,
            data: {
              uid: resultJson.data.uid,
              assemblyName: resultJson.data.assemblyName,
              warnings: resultJson.data.warnings,
              originalPayload: topLevelPayload,
            },
            notes: options.notes ?? assemblyDescription,
          }),
        });
      }
      // Attach parsed JSON for callers (symmetry with patch below)
      (finalResp as any).resultData = resultJson;
    }
  } catch (err) {
    console.error("[BatchBuild] failed to persist final assembly:", err);
  }

  return finalResp;
}
