import type { PGDEntry } from "./types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ComboAssemblyOptions {
  revisionMap?: Map<string, string>;
}

export interface SimplifiedOutput {
  geometry: {
    type: string;
    coordinates: number[] | number[][] | number[][][] | number[][][][];
  };
  properties: {
    name: string;
    filename: string;
    rotation: number;
    itemId: string;
    revision: string;
  };
}

// ---------------------------------------------------------------------------
// Matrix helpers (row-major 4×4)
// ---------------------------------------------------------------------------

type Matrix4 = number[]; // length 16, row-major
const EPS = 1e-10;

function clampFloat(x: number): number {
  if (Math.abs(x) < EPS) return 0;
  if (Math.abs(Math.abs(x) - 1) < EPS) return x > 0 ? 1 : -1;
  return x;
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

const IDENTITY_MATRIX: Matrix4 = [
  1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
];

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

function centroidOfPolygon(coords: number[][]): [number, number] {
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
    // Fallback for degenerate polygon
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

function centroidOfPoint(coords: number[]): [number, number] {
  return [coords[0], coords[1]];
}

function getCentroid(output: SimplifiedOutput): [number, number] {
  const type = output.geometry.type.toLowerCase();
  const coords = output.geometry.coordinates;

  if (type === "polygon") {
    // For polygon, coordinates should be number[][]
    if (
      Array.isArray(coords) &&
      Array.isArray(coords[0]) &&
      typeof coords[0][0] === "number"
    ) {
      return centroidOfPolygon(coords as unknown as number[][]);
    }
    throw new Error(`Invalid polygon coordinates structure`);
  }
  if (type === "point") {
    // For point, coordinates should be number[]
    if (Array.isArray(coords) && typeof coords[0] === "number") {
      return centroidOfPoint(coords as number[]);
    }
    throw new Error(`Invalid point coordinates structure`);
  }
  throw new Error(`Unsupported geometry type: ${type}`);
}

// ---------------------------------------------------------------------------
// Matrix inversion (row-major 4×4)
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
// PGD helpers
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
// Transform builder
// ---------------------------------------------------------------------------

function buildTransform(
  output: SimplifiedOutput,
  pgMap: Record<string, PGDEntry>,
  revisionForCsys: string
): Matrix4 | null {
  // Get centroid and rotation
  const [cx, cy] = getCentroid(output);
  const rawRotation = output.properties.rotation;

  // Subtract 90 degrees from rotation as per legacy requirement
  const thetaDeg = rawRotation - 90;
  const thetaRad = (thetaDeg * Math.PI) / 180;
  const cos = Math.cos(thetaRad);
  const sin = Math.sin(thetaRad);

  // Build placement matrix
  const placement: Matrix4 = [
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

  // Debug logging
  console.log(`[Transform] Matrix for ${output.properties.name}:`, {
    rotation: thetaDeg,
    centroid: [cx, cy],
    matrix: [
      `[${cos.toFixed(2)}, ${(-sin).toFixed(2)}, 0, ${cx.toFixed(1)}]`,
      `[${sin.toFixed(2)}, ${cos.toFixed(2)}, 0, ${cy.toFixed(1)}]`,
    ],
  });

  // Use the provided incremented revision for CSYS lookup
  const key = `${output.properties.itemId}:${revisionForCsys}`;
  let invPg: Matrix4 = IDENTITY_MATRIX;

  // Validation: Check if CSYS lookup is working correctly
  const hasCsysEntry = key in pgMap;
  console.log(`[CSYS Lookup] ${output.properties.itemId}: ${hasCsysEntry}`);
  console.log(pgMap);

  if (key in pgMap) {
    invPg = inversePGMatrix(pgMap[key]);
  }

  return multiplyMatrices(normalizeMatrix(placement), invPg);
}

// ---------------------------------------------------------------------------
// Assembly builder
// ---------------------------------------------------------------------------

export async function buildAndSendComboAssembly(
  assemblyName: string,
  assemblyDescription: string,
  outputs: SimplifiedOutput[],
  csysEntries: { itemId: string; revision: string; data: PGDEntry }[],
  options?: ComboAssemblyOptions
): Promise<Response> {
  // Build PGD map
  const pgMap: Record<string, PGDEntry> = {};
  csysEntries.forEach((e) => {
    pgMap[`${e.itemId}:${e.revision}`] = e.data;
  });

  const parts: {
    itemId: string;
    revision: string;
    xform: number[];
  }[] = [];

  // Process each output
  for (const output of outputs) {
    const { itemId } = output.properties;

    // Apply custom revision if provided
    const revision =
      options?.revisionMap?.get(itemId) ?? output.properties.revision;

    if (!itemId || !revision) {
      console.warn("[Assembly] Skipping output - missing identifiers:", output);
      continue;
    }

    const xform = buildTransform(output, pgMap, revision);
    if (!xform) {
      console.warn("[Assembly] Failed to build transform for:", output);
      continue;
    }

    parts.push({ itemId, revision, xform });
  }

  // Build and send payload
  const payload = {
    assemblyName,
    assemblyDescription,
    parts,
  };

  const response = await fetch("/api/atlantis/assembly", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (response.ok) {
    const result = await response.json();
    if (result.success) {
      await fetch("/api/db/assemblies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productGroup: "combo",
          teamcenterID: result.data.itemId,
          revision: result.data.revisionId,
          data: {
            uid: result.data.uid,
            assemblyName: result.data.assemblyName,
            warnings: result.data.warnings,
            originalPayload: payload,
          },
        }),
      });
    }
  }

  return response;
}
