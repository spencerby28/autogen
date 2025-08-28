import type { ComponentOutput } from "./definitions";

export interface ProjectPlan {
  id: string;
  name: string;
  runId: string; // required for selector
  buildingCount: number;
  createdAt?: string;
  status?: string;
}

export interface RunOutput extends ComponentOutput {
  // RunOutput extends ComponentOutput with the same structure
  // This allows the viewer to work with the normalized component data
}

export type ViewType = "channel" | "productGroup";

// New autogen data structure types
export interface AutogenResponse {
  data: {
    cadGeneration: Record<string, ComboAssembly>;
  };
  success: boolean;
}

export interface ComboAssembly {
  comboAssembly: string;
  comboAssemblyName: string;
  productGroups: Record<string, ProductGroupData>;
}

export interface ProductGroupData {
  objects: GeometryObject[];
  madeDecisions: Record<string, string>;
  availableOptions: Record<string, string[]>;
}

export interface GeometryObject {
  id: string;
  geometry: {
    type: string;
    coordinates: number[][][] | number[][];
  };
  properties: {
    story: string;
    rotation?: number;
    length?: number;
    productGroup: {
      name: string;
      filename: string;
      itemId: string;
      itemRevision: string;
      revision: string;
      configName: string;
    };
    priceGroup?: string;
    name: string;
    [key: string]: any; // Allow additional dynamic properties
  };
  style: Record<string, any>;
}

// UI state types for the new sidebar
export interface ComboAssemblyState {
  key: string;
  name: string;
  expanded: boolean;
  visible: boolean;
  productGroups: ProductGroupState[];
  objectCount: number;
}

export interface ProductGroupState {
  key: string;
  name: string;
  visible: boolean;
  objectCount: number;
  decisionCount: number;
  optionCount: number;
}

// New types for UngeneratedParts system
export interface UngeneratedPart {
  id: string;
  name: string;
  description?: string;
  partType: PartType;
  geometry: PartGeometry;
  connectionPoints: ConnectionPoint[];
  placementConstraints: PlacementConstraints;
  systemType: SystemType; // fire, electrical, etc.
  properties: UngeneratedPartProperties;
}

export type PartType =
  | "sprinkler"
  | "tJunction"
  | "rightAngle"
  | "electricalBox"
  | "riser"
  | "connector"
  | "customGeometry"
  | "femaleThreadedAdapter"
  | "miptPlug"
  | "sanitaryTee"
  | "pTrap"
  | "elbow45"
  | "wye"
  | "combi"
  | "elbow90Long"
  | "clampingHanger"
  | "femaleHalfCoupling";
export type SystemType =
  | "fire"
  | "electrical"
  | "hvac"
  | "plumbing"
  | "wasteSupply"
  | "supplyPlumbing"
  | "hvacRefrigerant"
  | "hvacDuct"
  | "hvacCondensate";
export type PlacementMode = "view" | "place" | "route" | "connect";

export interface PartGeometry {
  type: "point" | "line" | "polygon";
  baseSize: { width: number; height: number; depth?: number }; // in mm
  visualRepresentation: "circle" | "rectangle" | "custom";
  /**
   * Optional identifier that maps this part to a predefined custom geometry
   * declared in `$lib/hardcoded/shapes`.
   */
  customShapeId?: string;
  connectableEdges?: [number, number][];
}

export interface ConnectionPoint {
  id: string;
  name: string;
  position: { x: number; y: number; z?: number }; // relative to part center
  connectionType: "input" | "output" | "bidirectional";
  compatibleWith: string[]; // IDs of compatible connection types
  isRequired: boolean;
}

export interface PlacementConstraints {
  snapToGrid: "major" | "minor" | "both" | "none";
  allowedSurfaces: string[]; // e.g., ['ceiling', 'wall', 'floor']
  minimumSpacing?: number; // minimum distance from other objects
  maxConnectionDistance?: number; // max distance for routing connections
}

export interface UngeneratedPartProperties {
  systemType: SystemType;
  manufacturer?: string;
  modelNumber?: string;
  revision?: string;
  specifications?: Record<string, any>;
  requiredConnections: string[]; // IDs of required connection points
}

// Placed part instance (user-placed UngeneratedPart)
export interface PlacedPart {
  id: string;
  ungeneratedPartId: string;
  position: { x: number; y: number; z?: number };
  rotation: number; // in degrees
  /** Horizontal mirror around part center */
  flipX?: boolean;
  /** Vertical mirror around part center */
  flipY?: boolean;
  connections: PartConnection[];
  placedAt: Date;
  isComplete: boolean; // all required connections made
}

export interface PartConnection {
  id: string;
  fromPartId: string;
  fromConnectionPointId: string;
  toPartId?: string; // null if connecting to existing geometry
  toConnectionPointId?: string;
  toGeometryId?: string; // connecting to existing RunOutput
  routePath: RoutePoint[];
  isValid: boolean;
}

export interface RoutePoint {
  x: number;
  y: number;
  z?: number;
  snapType: "grid-major" | "grid-minor" | "geometry" | "free";
  snapTargetId?: string; // ID of snapped element
}

// Grid system for snapping
export interface GridIntersection {
  id: string;
  position: { x: number; y: number };
  gridType: "major" | "minor";
  isOccupied: boolean;
  label?: string; // e.g., "A1", "B2"
}

// Placement session state
export interface PlacementSession {
  mode: PlacementMode;
  selectedPartType?: UngeneratedPart;
  placedParts: PlacedPart[];
  placedTubes?: PlacedTube[];
  activeRouting?: {
    fromPartId: string;
    fromConnectionPointId: string;
    currentPath: RoutePoint[];
  };
  tubeDraft?: { start: { x: number; y: number } };
  gridIntersections: GridIntersection[];
  systemFilter?: SystemType;
  snapToMinor?: boolean; // Toggle for snapping to minor grid vs major only
  /** UI zoom factor for rendering placed parts (1 = 100%) */
  scaleFactor?: number;
}

// Part catalog for different systems
export interface PartCatalog {
  systemType: SystemType;
  parts: UngeneratedPart[];
  connectionRules: ConnectionRule[];
}

export interface ConnectionRule {
  id: string;
  name: string;
  description: string;
  requiredParts: string[]; // UngeneratedPart IDs
  validConfigurations: PartConfiguration[];
}

export interface PartConfiguration {
  parts: { partId: string; position: "start" | "middle" | "end" }[];
  connections: { from: string; to: string }[];
}

export interface PlacedTube {
  id: string;
  start: { x: number; y: number };
  end: { x: number; y: number };
  createdAt: Date;
  startConnectedTo?: { partId: string; connectionPointId: string };
  endConnectedTo?: { partId: string; connectionPointId: string };
}
