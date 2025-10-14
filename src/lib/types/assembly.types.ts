export type AssemblyNode = {
  id: string;
  name: string;
  description: string;
  parentFile: string;
  childFiles: string[];
  subAssemblies?: AssemblyNode[];
  buildOrder?: number;
};

export type AssemblyBuildResult = {
  itemId: string;
  revision: string;
  hash: string;
  originalCoordinates: any; // Store original position data
  children: AssemblyBuildResult[];
};

export type AssemblyBuildState = {
  built: Map<string, AssemblyBuildResult>;
  inProgress: Set<string>;
  buildOrder: string[];
};

// Track the state of each assembly in the build process
export type AssemblyStatus = {
  id: string;
  status: "pending" | "building" | "complete" | "error";
  result?: AssemblyBuildResult;
  error?: string;
  dependencies: string[];
};

// Canonical assembly-pipeline types shared by UI pages and build API

export interface SimplifiedOutput {
  geometry: {
    type: string;
    coordinates: any; // GeoJSON coordinate payloads (Point | Polygon | …)
  };
  properties: {
    name: string;
    filename: string;
    rotation: number; // degrees, 0/90/180/270
    itemId: string;
    revision: string; // two-digit string
    csys?: any;
    csysRevision?: string;
    [key: string]: any; // allow future diagnostic flags
  };
}

// ===== Assembly V3 API Contract Types =====

export interface ProcessFullRequest {
  data: {
    cadGeneration: {
      [comboName: string]: {
        comboAssembly: string;
        comboAssemblyName: string;
        wrappedAssemblies: {
          [assemblyName: string]: {
            parent: {
              id: string;
              geometry: {
                type: string;
                coordinates?: number[][];
              };
              properties: {
                itemId: string;
                name: string;
                productGroup: string;      // ← String reference to datatypes
                productGroupRecipe?: string; // ← String reference to datatypes
                rotation?: number;
                [key: string]: any;
              };
            };
            productGroups: Array<{
              id: string;
              geometry: { type: string; coordinates?: number[][]; };
              properties: {
                itemId: string;
                name: string;
                productGroup: string;      // ← String reference
                [key: string]: any;
              };
            }>;
          };
        };
      };
    };
    datatypes: {
      productGroup: {
        [productGroupName: string]: {
          content: any; // Full product group data
        };
      };
      productGroupRecipe: {
        [recipeName: string]: {
          content: any; // Full recipe data
        };
      };
    };
  };
  success: boolean;
}

export interface AssemblyConfiguration {
  configHash: string;           // ← Unique hash for deduplication
  assemblyName: string;         // ← Original wrapped assembly name
  assemblyDescription: string;  // ← Generated description
  parentItemId: string;         // ← Parent TC item ID
  parentName: string;           // ← Parent component name
  buildStatus: "pending" | "building" | "built" | "failed";
  atlantisItemId: string | null; // ← Created assembly ID (when built)
  atlantisRevision: string | null; // ← Assembly revision
  createdAt: string;            // ← ISO timestamp
  updatedAt: string;            // ← ISO timestamp
  comboSource: string;          // ← Which combo this came from
}

export interface ProcessFullResponse {
  data: {
    processedAssemblies: AssemblyConfiguration[];
    existingAssemblies: AssemblyConfiguration[];
    buildJobsCreated: number;
    totalPartsProcessed: number;
    comboStats: { [comboName: string]: number };
    totalCombos: number;
    totalExtracted: number;
  };
  success: boolean;
}

export interface ConfigurationListParams {
  build_status?: "pending" | "building" | "built" | "failed";
  limit?: number;     // Default: 100, max: 1000
  offset?: number;    // Default: 0
}

export interface ConfigurationListResponse {
  data: AssemblyConfiguration[];
  success: boolean;
}

export interface ConfigurationStatusResponse {
  data: {
    configHash: string;
    exists: boolean;
    buildStatus?: string;
    atlantisItemId?: string;
    atlantisRevision?: string;
    partsCount?: number;
  };
  success: boolean;
}
