import type { PGDEntry } from "./types";
import type { SimplifiedOutput } from "./combo-assembly";

// ------------------------------------------------------------
// Matrix helpers (row-major 4 × 4)
// ------------------------------------------------------------

export type Matrix4 = number[]; // length-16 array, row-major
const EPS = 1e-10;

function clampFloat(x: number): number {
  if (Math.abs(x) < EPS) return 0;
  if (Math.abs(Math.abs(x) - 1) < EPS) return x > 0 ? 1 : -1;
  return parseFloat(x.toPrecision(12));
}

function normalizeMatrix(m: Matrix4): Matrix4 {
  return m.map(clampFloat);
}

function multiplyMatrices(A: Matrix4, B: Matrix4): Matrix4 {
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

// ------------------------------------------------------------
// Geometry helpers
// ------------------------------------------------------------

type Point = [number, number];

function centroidOfPolygon(coords: number[][]): Point {
  let area = 0;
  let cx = 0;
  let cy = 0;
  const n = coords.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = coords[i];
    const [x1, y1] = coords[(i + 1) % n];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  area *= 0.5;
  if (Math.abs(area) < EPS) {
    // Degenerate polygon – fallback to average of points
    const xs = coords.map((c) => c[0]);
    const ys = coords.map((c) => c[1]);
    return [
      xs.reduce((a, b) => a + b, 0) / xs.length,
      ys.reduce((a, b) => a + b, 0) / ys.length,
    ];
  }
  cx /= 6 * area;
  cy /= 6 * area;
  return [cx, cy];
}

function centroidOfPoint(coords: number[]): Point {
  return [coords[0], coords[1]];
}

function centroidOfGeometry(output: SimplifiedOutput): Point {
  const type = output.geometry.type.toLowerCase();
  const coords: any = output.geometry.coordinates;
  if (type === "polygon") {
    // Expect number[][] (outer ring) or number[][][] (GeoJSON [[ring]])
    if (Array.isArray(coords[0]) && typeof coords[0][0] === "number") {
      return centroidOfPolygon(coords as number[][]);
    }
    // If [[ring]] structure
    if (
      Array.isArray(coords[0]) &&
      Array.isArray(coords[0][0]) &&
      typeof coords[0][0][0] === "number"
    ) {
      return centroidOfPolygon(coords[0] as number[][]);
    }
    throw new Error("Unsupported polygon coordinates structure");
  }
  if (type === "point") {
    return centroidOfPoint(coords as number[]);
  }
  throw new Error(`Unsupported geometry type: ${output.geometry.type}`);
}

// ------------------------------------------------------------
// Matrix inversion (generic 4 × 4)
// ------------------------------------------------------------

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

// ------------------------------------------------------------
// CSYS helpers
// ------------------------------------------------------------

function matrixFromCSYS(csys: PGDEntry): Matrix4 {
  const { origin: T, xAxis: X, yAxis: Y, zAxis: Z } = csys;
  return normalizeMatrix([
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
  ]);
}

function inverseCSYSMatrix(csys: PGDEntry): Matrix4 {
  const full = matrixFromCSYS(csys);
  const inv = invertMatrix4(full);
  return inv ?? IDENTITY_MATRIX;
}

// ------------------------------------------------------------
// Placement matrix (where the item's CSYS should land)
// ---------------------------------------------------------------------------
//  Historical coordinate-system quirk
//  ---------------------------------
//  • Blackbird/Sketch world coordinates use +X to the right and +Y *up* (mathematically
//    standard).
//  • PGD/Teamcenter data – and therefore the CSYS origin we need to match – use +X to the
//    right but +Y *down* (screen space).  To reconcile the two systems every imported
//    part must be rotated –90° about Z before any additional user-specified rotation is
//    applied.  We therefore store the authoring-time angle in `item.properties.rotation`
//    and apply it here as:
//        θ_effective = (rotation_from_JSON) – 90°
//
//  The subsequent `normalizeMatrix` call snaps the resulting cos/sin values to exactly
//  –1, 0, or +1 where floating-point noise would otherwise yield 1 e-16 etc.
// ---------------------------------------------------------------------------
function placementMatrixFromItem(item: SimplifiedOutput): Matrix4 {
  const [cx, cy] = centroidOfGeometry(item);
  const thetaDeg = item.properties.rotation - 90; // legacy offset
  const thetaRad = (thetaDeg * Math.PI) / 180;
  const cos = Math.cos(thetaRad);
  const sin = Math.sin(thetaRad);

  return normalizeMatrix([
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
  ]);
}

// ------------------------------------------------------------
// World transform builder per item
// ------------------------------------------------------------

// ------------------------------------------------------------
// Custom error for missing CSYS data
// ------------------------------------------------------------

export class MissingCSYSError extends Error {
  public readonly itemId: string;
  public readonly itemName: string;

  constructor(item: SimplifiedOutput) {
    super(
      `Missing CSYS data for item ${item.properties.itemId} (${item.properties.name}). ` +
        "Please create a CSYS for this part/item before building an assembly."
    );
    this.name = "MissingCSYSError";
    this.itemId = item.properties.itemId;
    this.itemName = item.properties.name;
  }
}

function calculateItemOriginToWorld(item: SimplifiedOutput): Matrix4 | null {
  // Ensure CSYS data is present – if not, throw a descriptive error that can
  // be surfaced to the UI layer instead of causing an unhandled TypeError.
  if (!(item as any).properties?.csys) {
    throw new MissingCSYSError(item);
  }

  const placement = placementMatrixFromItem(item);
  const partOriginToCSYS = inverseCSYSMatrix(
    (item as any).properties.csys as PGDEntry
  );
  return multiplyMatrices(placement, partOriginToCSYS);
}

// ------------------------------------------------------------
// Public API
// ------------------------------------------------------------

export interface AssemblyPartXform {
  itemId: string;
  revision: string;
  xform: number[];
}

export interface CenteredAssemblyPayload {
  assemblyName: string;
  assemblyDescription: string;
  parts: AssemblyPartXform[];
  documentType: string;
}

export interface CenteredAssemblyOptions {
  mainItemId?: string; // explicit main object itemId; if omitted uses first polygon item or first element
  assemblyBaseName?: string; // prefix for assemblyName
}

// New export for handling standalone parts with CSYS
export function calculateStandalonePartTransform(
  item: SimplifiedOutput
): Matrix4 | null {
  // This uses the same logic as calculateItemOriginToWorld but is exposed for standalone parts
  return calculateItemOriginToWorld(item);
}

export function createCenteredAssemblyPayload(
  items: SimplifiedOutput[],
  options: CenteredAssemblyOptions = {}
): CenteredAssemblyPayload {
  if (items.length === 0) {
    throw new Error("No items supplied for assembly generation");
  }

  // Determine main object
  let mainObject: SimplifiedOutput | undefined;
  if (options.mainItemId) {
    mainObject = items.find(
      (it) => it.properties.itemId === options.mainItemId
    );
  }
  if (!mainObject) {
    // fallback: first polygon-type item else first item
    mainObject =
      items.find((it) => it.geometry.type.toLowerCase() === "polygon") ||
      items[0];
  }
  if (!mainObject)
    throw new Error("Failed to identify main object for assembly");

  // 1. T_mainOrigin_to_world
  const T_main_origin_world = calculateItemOriginToWorld(mainObject);
  if (!T_main_origin_world) {
    throw new Error("Could not compute main object world transform");
  }

  // 2. T_mainCSYS_to_mainOrigin
  const T_main_csys_to_origin = matrixFromCSYS(
    (mainObject as any).properties.csys as PGDEntry
  );

  // 3. T_assembly_origin_world = T_main_origin_world * T_main_csys_to_origin
  const T_assembly_origin_world = multiplyMatrices(
    T_main_origin_world,
    T_main_csys_to_origin
  );

  // 4. inv
  const inv_T_assembly_world = invertMatrix4(T_assembly_origin_world);
  if (!inv_T_assembly_world) {
    throw new Error("Assembly origin transform not invertible");
  }

  const parts: AssemblyPartXform[] = [];

  for (const item of items) {
    const T_item_origin_world = calculateItemOriginToWorld(item);
    if (!T_item_origin_world) {
      console.warn(`Skipping item ${item.properties.name} – transform failed`);
      continue;
    }
    const T_item_local = multiplyMatrices(
      inv_T_assembly_world,
      T_item_origin_world
    );
    parts.push({
      itemId: item.properties.itemId,
      revision: item.properties.revision,
      xform: T_item_local,
    });
  }

  // Use the main object's name directly
  const assemblyName = mainObject.properties.name;
  const assemblyDescription = `Centered assembly relative to ${
    mainObject.properties.itemId
  } CSYS ${(mainObject as any).properties.csys.name}`;

  return {
    assemblyName,
    assemblyDescription,
    parts,
    documentType: "C",
  };
}
