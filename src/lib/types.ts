// Core data types for the Product Group Editor

export interface Vector3D {
  x: number;
  y: number;
  z: number;
}

export interface CoordinateSystem {
  name: string;
  origin: Vector3D;
  xAxis: Vector3D;
  yAxis: Vector3D;
  zAxis: Vector3D;
}

export interface DatumData {
  engValidated: boolean;
  softwareValidated: boolean;
  name: string;
  origin: Vector3D;
  xAxis: Vector3D;
  yAxis: Vector3D;
  zAxis: Vector3D;
}

export interface ConfigurationProperties {
  itemId: string;
  revision: string;
  configName: string;
  name: string;
}

export interface ProductGroupConfiguration {
  name: string;
  parameterValues: Record<string, string>;
  properties: ConfigurationProperties;
  configuration?: Record<string, string>;
  derived?: {
    datum?: DatumData;
  };
}

export interface Parameter {
  values: string[];
  description: string;
  nxParameterName: string;
}

export interface MediaFile {
  url: string;
  filename: string;
}

export interface ProductGroup {
  description?: string;
  media?: MediaFile;
  system: string;
  prefix: string;
  importedFrom?: string[];
  parameters: Record<string, Parameter>;
  configurations: Record<string, ProductGroupConfiguration>;
}

export interface ProductGroupDocument {
  // Direct properties for easier access
  description?: string;
  system?: string;
  prefix?: string;
  parameters?: ProductGroupParameter[];
  configurations?: ProductGroupConfiguration[];

  // Legacy structure for backward compatibility
  content: ProductGroup;
  properties: {
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    updatedBy: string;
  };
}

export interface PartFamilyRow {
  DB_PART_NO: string;
  DB_PART_NAME: string;
  DB_PART_DESC?: string;
  [key: string]: any; // For dynamic parameters
}

export interface PartFamilyResponse {
  data: {
    partFamilyTables: Record<string, PartFamilyRow[]>;
  };
  family_tables?: FamilyTable[];
  success: boolean;
}

export interface CoverItemProperties {
  itemId: string;
  revision: string;
  itemRevision: string;
  name: string;
  partCode?: string;
  purchaseTypeName?: string;
  release?: {
    releaseType: string;
  };
}

export interface CoverItem {
  properties: CoverItemProperties;
  quantity: number;
  unitCost?: number;
  children: CoverItem[];
}

export interface CoverItemTreeResponse {
  data: CoverItem[];
}

export interface DatumCsysResponse {
  data: {
    success: boolean;
    data?: Record<string, CoordinateSystem[]>;
    message?: string;
  };
  success: boolean;
}

export interface ApiRequest {
  itemId: string;
  revision: string;
}

// UI State types
export interface LoadingState {
  partFamily: boolean;
  coverItems: boolean;
  datum: boolean;
}

export interface ErrorState {
  partFamily: string | null;
  coverItems: string | null;
  datum: string | null;
}

// Product Group types
export interface ProductGroupParameter {
  name: string;
  description: string;
  values: string[];
}

// Family table types for API processing
export interface FamilyTableColumn {
  name: string;
  description?: string;
}

export interface FamilyTableRow {
  name: string;
  values: any[];
}

export interface FamilyTable {
  columns: FamilyTableColumn[];
  rows: FamilyTableRow[];
}

// Basic GeoJSON-like geometry used in run outputs
export interface Geometry {
  type: "Polygon" | "Line" | "LineString" | "Point" | string;
  // For Polygon => number[][][] (ring array), Line/String => number[][], Point => number[]
  coordinates: any;
}

// PGD entry coming from /api/db (csys table)
export interface PGDEntry {
  name: string; // typically "PGD"
  origin: { X: number; Y: number; Z: number };
  xAxis: { X: number; Y: number; Z: number };
  yAxis: { X: number; Y: number; Z: number };
  zAxis: { X: number; Y: number; Z: number };
}

// Slice of run output relevant for assembly
export interface RunOutput {
  itemId: string;
  revision: string;
  filename?: string;
  rotation?: number; // degrees
  geometry?: Geometry;
  properties?: any;
  [key: string]: any; // allow extra fields
}

// Combo Parts types for hash-based assembly reuse
export interface TransformationRule {
  sourceCoordSystem: string;
  targetCoordSystem: string;
  transformMatrix?: number[][]; // 4x4 transformation matrix
  rotationOrder?: string; // e.g., "XYZ", "ZYX"
  scaleFactor?: number;
}

export interface ComboPartConfiguration {
  hash: string;
  itemId: string;
  revision?: string;
  createdAt: string;
  usageCount: number;
  geometryHash?: string; // Additional hash for geometry validation
}

export interface ComboPart {
  id: number;
  comboId: string; // Unique string identifier
  name: string;
  description?: string;

  // Assembly structure
  parent: string; // Parent filename
  includeParent: boolean;
  children: string[]; // Array of child filenames
  includedAsm?: string[]; // Array of other combo assembly IDs

  // Hash-based configuration mapping
  configurations: Record<string, string>; // hash -> itemId mapping

  // Coordinate transformation
  transformationRules?: TransformationRule[];

  // Metadata
  lastUsedAt?: string;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
  active: boolean;
  notes?: string;
  tags?: string[];
}

export interface ComboPartInput {
  comboId: string;
  name: string;
  description?: string;
  parent: string;
  includeParent?: boolean;
  children: string[];
  includedAsm?: string[];
  transformationRules?: TransformationRule[];
  notes?: string;
  tags?: string[];
}

// For hash generation and lookup
export interface ComboPartHashInput {
  parent: string;
  children: string[];
  coordinateTransforms: Record<string, Vector3D>; // filename -> world coordinates
  geometryHashes?: Record<string, string>; // filename -> geometry hash
}

export interface ComboPartLookupResult {
  found: boolean;
  comboPart?: ComboPart;
  hash: string;
  suggestedItemId?: string;
  confidence?: number; // 0-1 score for hash match quality
}

// Assembly Template Types
export interface AssemblyDefinition {
  name: string; // e.g., "AC ELECTRICAL COMBO ASM"
  type: "combo" | "unit" | "overall"; // Assembly type
  parent?: string; // Parent assembly name for hierarchy
  templateSuffix?: string; // Optional suffix to append (e.g., "CS446")
  children?: string[]; // Child assembly names
  gridTemplateId?: string; // Optional grid template override
}

export interface AssemblyTemplate {
  id: number;
  templateId: string;
  name: string;
  description?: string;
  assemblyDefinitions: AssemblyDefinition[];
  gridTemplateId?: string;
  hierarchyRules?: HierarchyRule[];
  createdAt: string;
  updatedAt: string;
  active: boolean;
  notes?: string;
  tags?: string[];
}

export interface HierarchyRule {
  parentType: string;
  childTypes: string[];
  nestingOrder?: number;
}

export interface GeneratedAssembly {
  id: number; // Database ID
  name: string;
  teamcenterID: string;
  revision: string;
  type: "combo" | "unit" | "overall";
  parentId?: number; // Reference to parent assembly
  children?: number[]; // References to child assemblies
  createdAt: string;
}

export interface TemplateProject {
  id: number;
  projectId: string;
  templateId: string;
  instanceName: string;
  gridTemplateId: string;
  projectPlanId?: string;
  generatedAssemblies: GeneratedAssembly[];
  creationStatus: "pending" | "in_progress" | "completed" | "failed";
  creationProgress?: TemplateCreationProgress;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export interface TemplateCreationProgress {
  currentStep: string;
  totalSteps: number;
  completedSteps: number;
  errors?: string[];
  warnings?: string[];
  startTime: string;
  estimatedCompletion?: string;
}

// Template creation request
export interface CreateTemplateProjectRequest {
  instanceName: string; // e.g., "CS446"
  gridTemplateId: string;
  templateId?: string; // Optional, defaults to standard template
  projectId?: string; // Optional, will create if not provided
  projectPlanId?: string; // Optional, for run-based filtering
  notes?: string;
}
