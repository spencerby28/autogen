import type {
  ApiResponse,
  ComponentOutput,
  WrapperOutput,
  Channel,
  Properties,
  ProductGroup,
  PartRecipe,
  Issue,
} from "../types/definitions";
import type {
  RunOutput,
  AutogenResponse,
  ComboAssembly,
  GeometryObject,
  ComboAssemblyState,
  ProductGroupState,
  GridIntersection,
} from "../types/viewer.types";

// Helper to check if an output is a Wrapper
function isWrapper(
  output: ComponentOutput | WrapperOutput
): output is WrapperOutput {
  return "partRecipe" in output && output.partRecipe != null;
}

/**
 * Flattens the API response, extracting all nested components from wrappers.
 * This creates a single list of renderable components.
 * @param response The raw API response.
 * @returns A flattened array of all ComponentOutputs.
 */
export function flattenApiResponse(response: any): ComponentOutput[] {
  const allComponents: ComponentOutput[] = [];

  // Correctly access the nested 'outputs' array (handle multiple nesting variants)
  const outputs =
    response?.data?.outputs ?? // Case: { data: { outputs: [...] }}
    response?.data?.data?.outputs ?? // Case: { data: { data: { outputs: [...] }}}
    response?.outputs; // Fallback (already flattened)

  if (!outputs || !Array.isArray(outputs)) {
    console.error(
      "LOG: [FATAL] 'outputs' array not found in the expected path. Response:",
      response
    );
    return allComponents;
  }

  for (const output of outputs) {
    if (isWrapper(output)) {
      // It's a wrapper, so we process its children.
      if (output.partRecipe && output.partRecipe.children) {
        for (const child of output.partRecipe.children) {
          allComponents.push(child);
        }
      }
    } else {
      // It's a standalone component, so we add it to our list.
      allComponents.push(output);
    }
  }

  return allComponents;
}

/**
 * Groups a flat list of components by a given key (e.g., channel name or product group name).
 * @param components A flat array of ComponentOutput.
 * @param key A function that returns the grouping key for a component.
 * @returns An object where keys are group names and values are arrays of components.
 */
export function groupComponents(
  components: ComponentOutput[],
  key: (component: ComponentOutput) => string
): { [key: string]: ComponentOutput[] } {
  return components.reduce((acc, component) => {
    const groupKey = key(component);
    if (!acc[groupKey]) {
      acc[groupKey] = [];
    }
    acc[groupKey].push(component);
    return acc;
  }, {} as { [key: string]: ComponentOutput[] });
}

// You can create specific grouping functions for convenience.
export function groupComponentsByChannel(components: ComponentOutput[]) {
  return groupComponents(
    components,
    (c) => c.channel?.name || "Unknown Channel"
  );
}

export function groupComponentsByProductGroup(components: ComponentOutput[]) {
  return groupComponents(
    components,
    (c) => c.properties?.productGroup?.name || "Unknown"
  );
}

/**
 * Normalizes the raw API response from a run into an array of RunOutput objects.
 * This uses the existing flattening logic and converts ComponentOutputs to RunOutputs.
 * @param response The raw API response from the run endpoint
 * @returns Array of normalized RunOutput objects
 */
export function normalizeRunOutputs(response: any): RunOutput[] {
  // Check if this is the new autogen format (handle nested data.data structure)
  if (response?.data?.data?.cadGeneration || response?.data?.cadGeneration) {
    return normalizeAutogenResponse(response as AutogenResponse);
  }

  // Use existing flattenApiResponse to get ComponentOutputs for legacy format
  const components = flattenApiResponse(response);

  // Convert ComponentOutputs to RunOutputs (they're the same structure)
  return components as RunOutput[];
}

/**
 * Normalizes the new autogen response format into RunOutput objects
 * @param response The autogen API response
 * @returns Array of normalized RunOutput objects
 */
export function normalizeAutogenResponse(
  response: AutogenResponse
): RunOutput[] {
  const outputs: RunOutput[] = [];

  // Handle nested data.data.cadGeneration or data.cadGeneration
  const cadGeneration =
    response?.data?.data?.cadGeneration || response?.data?.cadGeneration;
  if (!cadGeneration) {
    return outputs;
  }

  // Iterate through combo assemblies
  Object.entries(cadGeneration).forEach(([comboKey, combo]) => {
    // Iterate through product groups within each combo
    Object.entries(combo.productGroups).forEach(([pgKey, pg]) => {
      // Convert each geometry object to a RunOutput
      pg.objects.forEach((obj: GeometryObject) => {
        const runOutput: RunOutput = {
          id: obj.id,
          geometry: obj.geometry,
          properties: {
            ...obj.properties,
            // Add combo assembly context to properties
            comboAssembly: combo.comboAssembly,
            comboAssemblyName: combo.comboAssemblyName,
            productGroupKey: pgKey,
          },
          style: obj.style,
          // Create a synthetic channel based on combo assembly for compatibility
          channel: {
            name: combo.comboAssemblyName,
            color: getComboAssemblyColor(combo.comboAssembly),
          },
        };
        outputs.push(runOutput);
      });
    });
  });

  // Ingest grid data if present
  const gridData = response?.data?.data?.grid || (response as any)?.data?.grid;
  if (Array.isArray(gridData)) {
    gridData.forEach((obj: GeometryObject) => {
      outputs.push({
        id: obj.id,
        geometry: obj.geometry,
        properties: { ...obj.properties },
        style: obj.style,
        channel: { name: "grid", color: "" },
      } as RunOutput);
    });
  }
  return outputs;
}

/**
 * Builds combo assembly state for the new sidebar from autogen response
 * @param response The autogen API response
 * @returns Array of combo assembly states for UI
 */
export function buildComboAssemblyStates(
  response: AutogenResponse
): ComboAssemblyState[] {
  // Handle nested data.data.cadGeneration or data.cadGeneration
  const cadGeneration =
    response?.data?.data?.cadGeneration || response?.data?.cadGeneration;
  if (!cadGeneration) {
    return [];
  }

  return Object.entries(cadGeneration).map(([comboKey, combo]) => {
    const productGroups: ProductGroupState[] = Object.entries(
      combo.productGroups
    ).map(([pgKey, pg]) => ({
      key: pgKey,
      name: pgKey,
      visible: true, // Start with all visible
      objectCount: pg.objects.length,
      decisionCount: Object.keys(pg.madeDecisions).length,
      optionCount: Object.keys(pg.availableOptions).length,
    }));

    const totalObjects = productGroups.reduce(
      (sum, pg) => sum + pg.objectCount,
      0
    );

    return {
      key: comboKey,
      name: combo.comboAssemblyName,
      expanded: false, // Start collapsed
      visible: true, // Start visible
      productGroups,
      objectCount: totalObjects,
    };
  });
}

/**
 * Gets a consistent color for a combo assembly key
 * @param comboKey The combo assembly key
 * @returns A hex color string
 */
function getComboAssemblyColor(comboKey: string): string {
  // Simple hash-based color generation for consistency
  let hash = 0;
  for (let i = 0; i < comboKey.length; i++) {
    hash = comboKey.charCodeAt(i) + ((hash << 5) - hash);
  }

  // Convert to a pleasant color
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 65%, 50%)`;
}

// New utilities for grid snapping system

/**
 * Extracts grid intersections from the run outputs for placement snapping
 * @param outputs Array of RunOutput objects including grid lines
 * @returns Array of grid intersections with major/minor classification
 */
export function extractGridIntersections(
  outputs: RunOutput[]
): GridIntersection[] {
  const intersections: GridIntersection[] = [];
  const gridLines = outputs.filter(
    (output) =>
      output.properties?.type === "grid" ||
      output.properties?.type === "subgrid"
  );

  // Group lines by orientation (horizontal/vertical)
  const horizontalLines: RunOutput[] = [];
  const verticalLines: RunOutput[] = [];

  gridLines.forEach((line) => {
    if (line.geometry.type === "line") {
      const [[x1, y1], [x2, y2]] = line.geometry.coordinates;
      if (Math.abs(y1 - y2) < Math.abs(x1 - x2)) {
        // Horizontal line (wider than it is tall)
        horizontalLines.push(line);
      } else {
        // Vertical line
        verticalLines.push(line);
      }
    }
  });

  // Find intersections between horizontal and vertical lines
  horizontalLines.forEach((hLine) => {
    verticalLines.forEach((vLine) => {
      const intersection = calculateLineIntersection(hLine, vLine);
      if (intersection) {
        const gridType = getGridType(hLine, vLine);
        intersections.push({
          id: `intersection-${hLine.id}-${vLine.id}`,
          position: intersection,
          gridType,
          isOccupied: false,
          label: generateGridLabel(intersection, gridType),
        });
      }
    });
  });

  return intersections;
}

/**
 * Calculates the intersection point between two line segments
 * @param line1 First line (RunOutput with line geometry)
 * @param line2 Second line (RunOutput with line geometry)
 * @returns Intersection point or null if lines don't intersect
 */
function calculateLineIntersection(
  line1: RunOutput,
  line2: RunOutput
): { x: number; y: number } | null {
  if (line1.geometry.type !== "line" || line2.geometry.type !== "line") {
    return null;
  }

  const [[x1, y1], [x2, y2]] = line1.geometry.coordinates;
  const [[x3, y3], [x4, y4]] = line2.geometry.coordinates;

  const denominator = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);

  // Lines are parallel
  if (Math.abs(denominator) < 0.0001) {
    return null;
  }

  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denominator;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denominator;

  // Check if intersection is within both line segments
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    const x = x1 + t * (x2 - x1);
    const y = y1 + t * (y2 - y1);
    return { x, y };
  }

  return null;
}

/**
 * Determines if intersection is on major or minor grid
 * @param line1 First intersecting line
 * @param line2 Second intersecting line
 * @returns Grid type classification
 */
function getGridType(line1: RunOutput, line2: RunOutput): "major" | "minor" {
  // If either line is major grid, intersection is major
  if (line1.properties?.type === "grid" || line2.properties?.type === "grid") {
    return "major";
  }
  return "minor";
}

/**
 * Generates a human-readable label for grid intersections
 * @param position The intersection position
 * @param gridType Whether it's major or minor grid
 * @returns Grid label like "A1" or "A1.5"
 */
function generateGridLabel(
  position: { x: number; y: number },
  gridType: "major" | "minor"
): string {
  // This is a simplified labeling system
  // In practice, you'd want to use the actual grid spacing and origin
  const xIndex = Math.round(position.x / 1000); // Assuming 1000mm major grid
  const yIndex = Math.round(position.y / 1000);

  const xLabel = String.fromCharCode(65 + Math.abs(xIndex % 26)); // A, B, C...
  const yLabel = Math.abs(yIndex) + 1;

  if (gridType === "minor") {
    return `${xLabel}${yLabel}.5`;
  }

  return `${xLabel}${yLabel}`;
}

/**
 * Finds the nearest grid intersection to a given point
 * @param point The target point
 * @param intersections Available grid intersections
 * @param maxDistance Maximum snapping distance
 * @returns Nearest intersection or null if none within range
 */
export function findNearestGridIntersection(
  point: { x: number; y: number },
  intersections: GridIntersection[],
  maxDistance: number = 50
): GridIntersection | null {
  let nearest: GridIntersection | null = null;
  let minDistance = maxDistance;

  intersections.forEach((intersection) => {
    const distance = Math.sqrt(
      Math.pow(point.x - intersection.position.x, 2) +
        Math.pow(point.y - intersection.position.y, 2)
    );

    if (distance < minDistance) {
      minDistance = distance;
      nearest = intersection;
    }
  });

  return nearest;
}

/**
 * Checks if a grid intersection is suitable for part placement
 * @param intersection The grid intersection to check
 * @param partConstraints The part's placement constraints
 * @returns Whether the intersection is valid for placement
 */
export function isValidPlacementLocation(
  intersection: GridIntersection,
  partConstraints: import("../types/viewer.types").PlacementConstraints
): boolean {
  // Check if intersection is already occupied
  if (intersection.isOccupied) {
    return false;
  }

  // Check grid type constraints
  const { snapToGrid } = partConstraints;
  if (snapToGrid === "major" && intersection.gridType !== "major") {
    return false;
  }
  if (snapToGrid === "minor" && intersection.gridType !== "minor") {
    return false;
  }
  if (snapToGrid === "none") {
    return false; // Part doesn't want to snap to grid
  }

  return true;
}
