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
