import type { RunOutput } from "../types/viewer.types";

/**
 * Helper function to check if a point is inside a polygon using ray casting algorithm
 */
function pointInPolygon(
  point: [number, number],
  polygon: [number, number][]
): boolean {
  const [x, y] = point;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];

    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }

  return inside;
}

/**
 * Helper function to check if any hole positions would land on IBeam geometries
 */
function wouldHolesHitIBeam(
  holePositions: [number, number][],
  ibeamGeometries: [number, number][][]
): boolean {
  for (const holePos of holePositions) {
    for (const ibeamCoords of ibeamGeometries) {
      if (pointInPolygon(holePos, ibeamCoords)) {
        return true; // Found a hole that would land on an IBeam
      }
    }
  }
  return false;
}

/**
 * Helper function to calculate hole positions for a given HPanel
 */
function calculateHolePositions(
  coords: [number, number][],
  useSubGrid: boolean
): [number, number][] {
  const GRID = 630; // mm
  const SUBGRID = 315; // mm

  // Determine bounding box
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  coords.forEach(([x, y]) => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  });

  const lengthX = Math.abs(maxX - minX);
  const lengthY = Math.abs(maxY - minY);

  // Decide primary axis (length) & orthogonal axis (width)
  const alongX = lengthX >= lengthY;

  const start = alongX ? minX : minY;
  const end = alongX ? maxX : maxY;

  // Edges: two parallel lines along the orthogonal axis
  const edge1 = alongX ? minY : minX;
  const edge2 = alongX ? maxY : maxX;

  const totalLength = Math.abs(end - start);
  if (totalLength < GRID * 3) return []; // too small -> skip

  const lastHolePos = totalLength - GRID; // position of final hole (630 mm from end)

  // Build list of offsets from the start edge
  const offsets: number[] = [];
  // First two mandatory holes
  offsets.push(GRID, GRID * 2);

  if (useSubGrid) {
    let next = GRID * 2 + SUBGRID; // 1260mm + 315mm
    while (lastHolePos - next >= GRID) {
      offsets.push(next);
      next += SUBGRID; // Sub-grid spacing
    }
  } else {
    let next = GRID * 3; // 1890mm (skip sub-grid, go to next grid)
    while (lastHolePos - next >= GRID) {
      offsets.push(next);
      next += GRID; // Only grid spacing
    }
  }

  // Ensure final hole at lastHolePos (avoid duplicate)
  if (offsets[offsets.length - 1] !== lastHolePos) {
    offsets.push(lastHolePos);
  }

  // Convert offsets to actual hole positions
  const holePositions: [number, number][] = [];
  for (const off of offsets) {
    const primary = start + off;
    if (alongX) {
      holePositions.push([primary, edge1]);
      holePositions.push([primary, edge2]);
    } else {
      holePositions.push([edge1, primary]);
      holePositions.push([edge2, primary]);
    }
  }

  return holePositions;
}

/**
 * Generates additional point geometry representing joist-routing holes for every
 * «HPanel Roof Assembly» polygon found in the provided outputs.
 *
 *  – Hole diameter: 215 mm (represented as a SVG circle via RunVisualization)
 *  – Positioning logic (grid = 630 mm, sub-grid = 315 mm):
 *      • Skip the first grid from either end → first hole at +630 mm
 *      • Second hole at +1 260 mm (two grids)
 *      • Thereafter step every 315 mm until <630 mm remain to the far end.
 *      • When any hole would land on IBeam Assembly, only use grid spacing (630mm)
 *
 * NOTE  The function is intentionally heuristic; it assumes the longest edge of
 *       the rectangle represents the panel length.  Hole centres are placed
 *       along that axis at the mid-point of the perpendicular axis.
 */
export function addHPanelJoistHoles(outputs: RunOutput[]): RunOutput[] {
  const HOLE_DIAMETER = 215; // mm – visualised as point size downstream

  const newOutputs: RunOutput[] = [];

  // Helper to build a RunOutput representing a hole
  const buildHole = (
    base: RunOutput,
    holeId: string,
    x: number,
    y: number
  ): RunOutput => ({
    id: `${base.id}-hole-${holeId}`,
    geometry: { type: "point", coordinates: [x, y] },
    properties: {
      ...base.properties,
      type: "joistHole",
      diameter: HOLE_DIAMETER,
    },
    instruction: base.instruction ?? "",
    channel: base.channel, // keep same colour grouping
  });

  // Collect all IBeam Assembly geometries first
  const ibeamGeometries: [number, number][][] = [];
  outputs.forEach((output) => {
    const pgName = output.properties?.productGroup?.filename ?? "";
    if (output.geometry.type === "polygon" && pgName === "IBeam Assembly") {
      // Type guard to ensure we have polygon geometry
      if (
        output.geometry.coordinates &&
        Array.isArray(output.geometry.coordinates[0])
      ) {
        ibeamGeometries.push(
          output.geometry.coordinates[0] as [number, number][]
        );
      }
    }
  });

  outputs.forEach((output) => {
    const pgName = output.properties?.productGroup?.filename ?? "";
    if (
      output.geometry.type !== "polygon" ||
      pgName !== "HPanel Roof Assembly"
    ) {
      return;
    }

    // Type guard to ensure we have polygon geometry with proper coordinates
    if (
      !output.geometry.coordinates ||
      !Array.isArray(output.geometry.coordinates[0])
    ) {
      return;
    }

    const coords = output.geometry.coordinates[0] as [number, number][];
    if (!coords || coords.length < 4) return;

    // First, calculate hole positions with sub-grid spacing (normal case)
    const potentialHolePositions = calculateHolePositions(coords, true);

    // Check if any of these hole positions would hit an IBeam
    const holesHitIBeam = wouldHolesHitIBeam(
      potentialHolePositions,
      ibeamGeometries
    );

    // If holes would hit IBeam, recalculate with grid-only spacing
    const finalHolePositions = holesHitIBeam
      ? calculateHolePositions(coords, false)
      : potentialHolePositions;

    // Create hole outputs
    let holeIdx = 0;
    for (const [x, y] of finalHolePositions) {
      const holeId =
        holeIdx % 2 === 0
          ? `${Math.floor(holeIdx / 2)}-e0`
          : `${Math.floor(holeIdx / 2)}-e1`;
      newOutputs.push(buildHole(output, holeId, x, y));
      holeIdx++;
    }
  });

  return [...outputs, ...newOutputs];
}
