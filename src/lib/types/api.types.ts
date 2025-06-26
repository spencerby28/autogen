import type { PGDEntry } from "../types";

export interface Timestamp {
  seconds: number;
  nanoseconds: number;
}

export interface Media {
  s3Key: string;
  type: string; // e.g., 'png'
  name: string;
}

// --- Product Group Types (from revs_file_content) ---

export interface ProductGroupConfigurationProperty {
  configName: string;
  name: string;
  itemId: string; // Item ID from properties
  revision: string; // Revision from properties
  // Potentially other dynamic properties
  [key: string]: any;
}

export interface ProductGroupConfiguration {
  configuration: Record<string, string>; // key/value pairs, e.g., { "length": "1890" }
  properties: ProductGroupConfigurationProperty;
}

export interface ProductGroupParameterValueProperties {
  rank?: string | number;
  penalty?: number;
  [key: string]: any;
}

export interface ProductGroupParameter {
  values: string[];
  description: string;
  nxParameterName?: string;
  properties?: Record<string, ProductGroupParameterValueProperties>;
}

export interface ProductGroupContent {
  prefix?: string;
  description: string;
  system: string;
  parameters?: Record<string, ProductGroupParameter>;
  configurations?: Record<string, ProductGroupConfiguration>; // Key is "ItemID\\Revision"
  _submitter?: string;
  _approvals?: Record<string, { approved: boolean; updatedAt: Timestamp }>;
  media?: Media;
  importedFrom?: string[];
  [key: string]: any;
}

export interface ProductGroup {
  content: ProductGroupContent;
  properties: Record<string, any>;
  revisionNumber: number;
  createdAt: string; // ISO Date string
  createdBy: string;
  revisionComment: string;
  deprecated: boolean;
}

export interface ProductGroupsApiResponse {
  datatypes?: {
    productGroup: Record<string, ProductGroup>;
  };
  fileCount?: number;
  verifier?: string | null;
  tagId?: string | null;
  createdAt?: string | null;
  error?: any;
}

// --- RunData Types (from CoverApi.Bob.run) ---

export interface RunOutputChannel {
  id: string;
  name: string;
  index: string;
}

export interface RunOutputProductGroupInfo {
  configName: string;
  revision: string;
  itemId: string;
  name: string;
  itemRevision: string; // "ItemID\\Revision"
  filename: string;
  [key: string]: any;
}

export interface RunOutputProperties {
  productGroup: RunOutputProductGroupInfo;
  name: string;
  priceGroup?: string;
  [key: string]: any;
}

export interface RunOutputGeometry {
  type: string;
  coordinates: number[][][] | number[][][][];
}

export interface RunOutput {
  id: string;
  channel: RunOutputChannel;
  instruction: string;
  error: string | null;
  warning: string | null;
  properties: RunOutputProperties;
  geometry: RunOutputGeometry;
  productGroup: RunOutputProductGroupInfo;
}

export interface RunDataPayload {
  outputs: RunOutput[];
  [key: string]: any;
}

export interface RunApiResponse {
  data?: {
    data?: RunDataPayload;
  };
  error?: any;
}

// --- CSYS Data Types (from /api/db) ---

export interface CsysEntry {
  itemId: string;
  revision: string;
  data: PGDEntry; // must include name, origin, axes as expected by assembly builder
  finalized?: boolean;
  id?: number;
  [key: string]: any;
}

// --- Assemblies Data Types (from /api/db/assemblies) ---
export interface AssemblyOriginalPayload {
  [key: string]: any;
}

export interface AssemblyInstanceData {
  assemblyName: string;
  uid: string;
  warnings?: string[];
  originalPayload: AssemblyOriginalPayload;
  [key: string]: any;
}

export interface AssemblyEntry {
  productGroup: string;
  teamcenterID: string;
  revision: string;
  createdAt: string;
  data: AssemblyInstanceData;
  [key: string]: any;
}

// --- Modal Item Types ---
export interface ModalOperationItem {
  itemId: string;
  name: string;
  currentRevision: string;
  newRevision?: string;
  useNextRevision?: boolean;
}

// Add SimplifiedOutput type for geometry handling
export type SimplifiedOutput = {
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
    csys?: any | null;
    csysRevision?: string | null;
    originalConfig?: string | null;
    originalName?: string | null;
  };
};
