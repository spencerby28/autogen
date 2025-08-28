/**
 * Represents the top-level structure of the entire API JSON response.
 */
export interface ApiResponse {
  outputs: (ComponentOutput | WrapperOutput)[];
}

/**
 * A generic base interface for any item in the 'outputs' array.
 */
interface BaseOutput {
  id: string;
  instruction: string;
  channel: Channel;
  properties: Properties;
  warning?: Issue;
  error?: Issue;
}

/**
 * Represents a single, renderable component with its own geometry.
 * Example: A specific beam, a panel, a door.
 */
export interface ComponentOutput extends BaseOutput {
  geometry: Geometry;
}

/**
 * Represents an assembly or a logical grouping of components.
 * It contains other 'ComponentOutput' items in its partRecipe.
 * The geometry for a wrapper is the bounding box of its children.
 */
export interface WrapperOutput extends BaseOutput {
  geometry: PolygonGeometry; // The geometry of a wrapper is its bounding box
  groupedWith: string[];
  partRecipe: PartRecipe;
  absoluteCenterPosition: [number, number];
}

// --- Sub-Interfaces ---

/**
 * Describes the channel, which acts as a primary grouping category.
 */
export interface Channel {
  id: string;
  name: string;
  index: string;
  layer: string;
}

/**
 * Defines the geometry of a component. It can be a Polygon or a Point.
 * This is a discriminated union based on the 'type' property.
 */
export type Geometry = PolygonGeometry | PointGeometry | LineGeometry;

export interface PolygonGeometry {
  type: "polygon";
  /**
   * Coordinates are nested. For a simple polygon, this will be:
   * [ [ [x1, y1], [x2, y2], ... ] ]
   */
  coordinates: number[][][];
}

export interface PointGeometry {
  type: "point";
  coordinates: [number, number]; // A single [x, y] pair
}

export interface LineGeometry {
  type: "line";
  /**
   * Line defined by two endpoints: [[x1, y1], [x2, y2]]
   */
  coordinates: [[number, number], [number, number]];
}

/**
 * Contains the detailed attributes of a component.
 * Many properties are optional (?) because they are specific to certain types of components.
 */
export interface Properties {
  // Common Properties
  story: string;
  rotation: number;
  productGroup: ProductGroup;
  priceGroup: string;
  name: string;

  // Optional Geometric/Physical Properties
  length?: number;
  width?: number;

  // Optional Feature Properties (often string representations of booleans)
  hasLightStrip?: "true" | "false";
  hasDoor?: "true" | "false";
  mirror?: boolean;
  seal?: "true" | "false";

  // Optional Categorical Properties
  shadeType?: string;
  zoneType?: string;
  Handle?: "Left" | "Right";
  Latch?: "Default" | "Mechanical";
  Width?: "Narrow" | "Wide";
  Hinge?: "Right" | "Left";
  swingDirection?: "left" | "right";
  color?: "black" | string; // Assuming 'black' is common, but others exist

  // ... add any other specific properties you identify
  [key: string]: any; // Allows for any other properties not explicitly defined
}

/**
 * Details of the product group an item belongs to.
 */
export interface ProductGroup {
  itemId?: string;
  name?: string;
  configName?: string;
  revision?: string;
  itemRevision?: string;
  filename?: string;
}

/**
 * A recursive structure defining an assembly of child components.
 */
export interface PartRecipe {
  name: string;
  children: ComponentOutput[];
}

/**
 * A generic structure for warnings or errors associated with an item.
 */
export interface Issue {
  id: string;
  message: string;
  name: string | null;
}
