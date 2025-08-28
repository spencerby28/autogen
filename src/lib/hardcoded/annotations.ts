export interface Annotation {
  text: string;
  fontSize?: number; // Base font size (will be scaled based on zoom)
  fontFamily?: string;
  color?: string;
  fontWeight?: string | number;
  textAnchor?: "start" | "middle" | "end";
  dominantBaseline?:
    | "auto"
    | "text-bottom"
    | "alphabetic"
    | "ideographic"
    | "middle"
    | "central"
    | "mathematical"
    | "hanging"
    | "text-top";
}

export interface AnnotationMappings {
  productGroups: Record<string, Annotation>;
  comboAssemblies: Record<string, Annotation>;
}

// Default annotation style
const DEFAULT_ANNOTATION: Partial<Annotation> = {
  fontSize: 128,
  fontFamily: "Berkeley Mono, monospace",
  color: "#1F2937", // Dark gray
  fontWeight: "bold",
  textAnchor: "middle",
  dominantBaseline: "central",
};

// Hardcoded annotation mappings for specific product groups
export const PRODUCT_GROUP_ANNOTATIONS: Record<string, Annotation> = {
  "Kitchen Assembly": {
    text: "KITCHEN",
    ...DEFAULT_ANNOTATION,
    color: "#DC2626",
  },
  "Bathroom Assembly": {
    text: "BATH",
    ...DEFAULT_ANNOTATION,
    color: "#059669",
  },
  // Common variations
  "Kitchen Asm": {
    text: "KITCHEN",
    ...DEFAULT_ANNOTATION,
    color: "#DC2626",
  },
  "Bathroom Asm": {
    text: "BATH",
    ...DEFAULT_ANNOTATION,
    color: "#059669",
  },
  // Test with other common assembly names
  "HPanel Roof Assembly": {
    text: "ROOF",
    ...DEFAULT_ANNOTATION,
    color: "#3B82F6",
  },
  "Light Fixture Assembly": {
    text: "LIGHTING",
    ...DEFAULT_ANNOTATION,
    color: "#F59E0B",
  },
};

// Hardcoded annotation mappings for specific combo assemblies
export const COMBO_ASSEMBLY_ANNOTATIONS: Record<string, Annotation> = {
  kitchenCombo: {
    text: "KITCHEN",
    ...DEFAULT_ANNOTATION,
    color: "#DC2626",
  },
  bathroomCombo: {
    text: "BATH",
    ...DEFAULT_ANNOTATION,
    color: "#059669",
  },
  // Based on your actual data
  "KITCHEN COMBO ASM": {
    text: "KITCHEN",
    ...DEFAULT_ANNOTATION,
    color: "#DC2626",
    fontSize: 128,
  },
  "BATH COMBO ASM": {
    text: "BATH",
    ...DEFAULT_ANNOTATION,
    color: "#059669",
    fontSize: 128,
  },
};

// Combined annotation mappings
export const ANNOTATION_MAPPINGS: AnnotationMappings = {
  productGroups: PRODUCT_GROUP_ANNOTATIONS,
  comboAssemblies: COMBO_ASSEMBLY_ANNOTATIONS,
};

/**
 * Get annotation for a key, checking hardcoded mappings
 * @param key - The identifier (product group name, combo assembly key, etc.)
 * @param type - Whether to check 'productGroup' or 'comboAssembly' hardcoded mappings
 * @returns Annotation object or null if not found
 */
export function getAnnotationForKey(
  key: string,
  type: "productGroup" | "comboAssembly" | "auto" = "auto"
): Annotation | null {
  // Check hardcoded mappings first
  if (type === "productGroup" && PRODUCT_GROUP_ANNOTATIONS[key]) {
    return PRODUCT_GROUP_ANNOTATIONS[key];
  }

  if (type === "comboAssembly" && COMBO_ASSEMBLY_ANNOTATIONS[key]) {
    return COMBO_ASSEMBLY_ANNOTATIONS[key];
  }

  // For auto type, check both mappings
  if (type === "auto") {
    if (PRODUCT_GROUP_ANNOTATIONS[key]) {
      return PRODUCT_GROUP_ANNOTATIONS[key];
    }
    if (COMBO_ASSEMBLY_ANNOTATIONS[key]) {
      return COMBO_ASSEMBLY_ANNOTATIONS[key];
    }
  }

  return null;
}

/**
 * Calculate the centroid (center point) of a bounding box
 * @param components - Array of components to calculate centroid for
 * @returns Centroid coordinates {x, y} or null if no valid components
 */
export function calculateCentroid(
  components: any[]
): { x: number; y: number } | null {
  if (!components || components.length === 0) return null;

  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  let hasValidGeometry = false;

  for (const component of components) {
    if (
      component.geometry?.type === "polygon" &&
      component.geometry.coordinates?.[0]
    ) {
      hasValidGeometry = true;
      for (const [x, y] of component.geometry.coordinates[0]) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    } else if (
      component.geometry?.type === "point" &&
      component.geometry.coordinates
    ) {
      hasValidGeometry = true;
      const [x, y] = component.geometry.coordinates;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }

  if (!hasValidGeometry || minX === Infinity) return null;

  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
  };
}

/**
 * Calculate the distance between two points
 */
function calculateDistance(
  point1: { x: number; y: number },
  point2: { x: number; y: number }
): number {
  return Math.sqrt(
    Math.pow(point2.x - point1.x, 2) + Math.pow(point2.y - point1.y, 2)
  );
}

/**
 * Get the bounding box center for a component
 */
function getComponentCenter(component: any): { x: number; y: number } | null {
  const centroid = calculateCentroid([component]);
  return centroid;
}

/**
 * Cluster components spatially to identify separate zones
 * @param components - Array of components to cluster
 * @param maxDistance - Maximum distance between components to be considered in the same cluster
 * @returns Array of component clusters
 */
export function clusterComponentsSpatially(
  components: any[],
  maxDistance: number = 1500
): any[][] {
  if (!components || components.length === 0) return [];
  if (components.length === 1) return [components];

  // Calculate centers for all components
  const componentCenters = components
    .map((component, index) => ({
      component,
      center: getComponentCenter(component),
      index,
    }))
    .filter((item) => item.center !== null);

  if (componentCenters.length === 0) return [];
  if (componentCenters.length === 1) return [components];

  // Simple clustering algorithm using distance threshold
  const clusters: any[][] = [];
  const visited = new Set<number>();

  for (let i = 0; i < componentCenters.length; i++) {
    if (visited.has(i)) continue;

    const cluster = [componentCenters[i].component];
    visited.add(i);

    // Find all components within distance threshold
    const queue = [i];
    while (queue.length > 0) {
      const currentIndex = queue.shift()!;
      const currentCenter = componentCenters[currentIndex].center!;

      for (let j = 0; j < componentCenters.length; j++) {
        if (visited.has(j)) continue;

        const otherCenter = componentCenters[j].center!;
        const distance = calculateDistance(currentCenter, otherCenter);

        if (distance <= maxDistance) {
          cluster.push(componentCenters[j].component);
          visited.add(j);
          queue.push(j);
        }
      }
    }

    clusters.push(cluster);
  }

  return clusters;
}

/**
 * Create annotations for spatially clustered zones
 * @param groupedComponents - Components grouped by type
 * @param annotationType - Type of annotation to look up
 * @param clusterDistance - Maximum distance for spatial clustering
 * @returns Array of annotation objects with spatial clustering
 */
export function createSpatiallyClusteredAnnotations(
  groupedComponents: { [key: string]: any[] },
  annotationType: "productGroup" | "comboAssembly" | "auto" = "auto",
  clusterDistance: number = 1500
): Array<{
  key: string;
  annotation: Annotation;
  centroid: { x: number; y: number };
  clusterIndex: number;
}> {
  const annotations: Array<{
    key: string;
    annotation: Annotation;
    centroid: { x: number; y: number };
    clusterIndex: number;
  }> = [];

  for (const [groupKey, groupComponents] of Object.entries(groupedComponents)) {
    const annotation = getAnnotationForKey(groupKey, annotationType);

    if (annotation && groupComponents.length > 0) {
      // Spatially cluster components of this type
      const clusters = clusterComponentsSpatially(
        groupComponents,
        clusterDistance
      );

      // Create an annotation for each spatial cluster
      clusters.forEach((cluster, clusterIndex) => {
        const centroid = calculateCentroid(cluster);
        if (centroid) {
          annotations.push({
            key: groupKey,
            annotation,
            centroid,
            clusterIndex,
          });
        }
      });
    }
  }

  return annotations;
}

/**
 * Get scaled font size based on current zoom level
 * @param baseFontSize - Base font size in pixels
 * @param viewBoxWidth - Current viewBox width
 * @param svgWidth - Current SVG element width in pixels
 * @returns Scaled font size
 */
export function getScaledFontSize(
  baseFontSize: number,
  viewBoxWidth: number,
  svgWidth: number
): number {
  // Calculate scale factor (higher scale = more zoomed in)
  const scaleFactor = svgWidth / viewBoxWidth;

  // Apply inverse scaling so text stays readable
  // At high zoom levels, reduce font size; at low zoom levels, increase it
  const scaledSize = baseFontSize / Math.max(0.3, Math.min(scaleFactor, 4.0));

  // Ensure minimum and maximum font sizes for readability with larger base sizes
  return Math.max(24, Math.min(scaledSize, 200));
}

export default ANNOTATION_MAPPINGS;
