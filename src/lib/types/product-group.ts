// --- Top-Level Response Structure ---

/**
 * Represents the overall API response.
 */
export interface ApiResponse {
  success: boolean;
  data: ResponseData;
}

/**
 * Contains the main data payload of the API response.
 */
export interface ResponseData {
  datatypes: DataTypes;
  fileCount: number;
  verifier: string | null; // Assuming it could be a string if not null
  tagId: string | null; // Assuming it could be a string if not null
  createdAt: string | null; // Assuming ISO date string if not null
}

// --- DataTypes and ProductGroup ---

/**
 * Holds the different types of data, primarily product groups.
 */
export interface DataTypes {
  productGroup: ProductGroupMap;
}

/**
 * A map where keys are product group names (e.g., "Curtain Track Assembly")
 * and values are the details for that product group.
 */
export interface ProductGroupMap {
  [groupName: string]: ProductGroupDetail;
}

/**
 * Detailed information about a specific product group.
 */
export interface ProductGroupDetail {
  content: ProductGroupContent;
  properties: ProductGroupProperties;
  revisionNumber: number;
  createdAt: string; // ISO date string
  createdBy: string;
  revisionComment: string;
  deprecated: boolean;
}

/**
 * Specific properties associated with a product group. Can vary.
 */
export interface ProductGroupProperties {
  group?: string; // e.g., "round 2"
  createdBy?: string; // e.g., "anthony", "unknown"
  createdAt?: string; // ISO date string
  approvers?: Record<string, string>; // e.g., { "software": "jemuel" }
}

// --- ProductGroupContent and its Sub-structures ---

/**
 * The core content of a product group, including its description,
 * parameters, configurations, and system information.
 */
export interface ProductGroupContent {
  description: string;
  system: string; // e.g., "ceiling", "hSystem", "facade"
  prefix?: string; // Optional, e.g., "CT", "IT"
  parameters?: ParametersMap;
  configurations?: ConfigurationsMap;
  _submitter?: string; // Optional, e.g., "jemuel"
  _approvals?: ApprovalsMap;
  media?: MediaInfo;
  importedFrom?: string[]; // Optional, e.g. ["009890/05"]
}

// --- Parameters ---

/**
 * A map where keys are parameter names (e.g., "length", "type")
 * and values are the details for that parameter.
 */
export interface ParametersMap {
  [paramName: string]: ParameterDetail;
}

/**
 * Details for a specific parameter within a product group.
 */
export interface ParameterDetail {
  values: string[]; // Array of possible string values for the parameter
  description: string;
  nxParameterName?: string; // Optional, e.g., "assemblyWidth"
  /**
   * Optional properties often seen for 'length' or similar parameters,
   * providing metadata like ranking or penalty for specific values.
   * The keys of this record are the parameter values themselves (e.g. "480", "1110").
   */
  properties?: Record<string, ParameterValueProperties>;
}

/**
 * Properties associated with a specific value of a parameter.
 * (e.g. "length" parameter might have properties for its value "480")
 */
export interface ParameterValueProperties {
  rank?: string | number;
  penalty?: number;
}

// --- Configurations ---

/**
 * A map where keys are configuration IDs (e.g., "028135\\00", "017226\\02")
 * and values are the details for that specific configuration.
 */
export interface ConfigurationsMap {
  [configId: string]: ConfigurationInstance;
}

/**
 * Represents a single configuration instance of a product group.
 */
export interface ConfigurationInstance {
  /**
   * Key-value pairs defining the specific parameter settings for this configuration.
   * Keys are parameter names, values are the chosen string values.
   */
  configuration: Record<string, string>; // e.g., { "length": "1050" } or {}
  properties: ConfigurationInstanceProperties;
}

/**
 * Properties of a specific configuration instance.
 */
export interface ConfigurationInstanceProperties {
  configName: string;
  name?: string; // Optional, as seen in some "Fenestration Casing" entries
  itemId?: string; // Optional, as not present in all configurations (e.g., "Closet Door Asm, Right Handle Narrow")
  revision?: string;
  itemRevision?: string; // Optional, e.g. "009431\00"
  isBuildToStock?: boolean; // Optional
}

// --- Approvals ---

/**
 * A map where keys are approver names (e.g., "jemuel")
 * and values are the approval details.
 */
export interface ApprovalsMap {
  [approverName: string]: ApprovalDetail;
}

/**
 * Details of an approval.
 */
export interface ApprovalDetail {
  approved: boolean;
  updatedAt: Timestamp;
}

/**
 * Timestamp structure often used in Firebase or similar systems.
 */
export interface Timestamp {
  seconds: number;
  nanoseconds: number;
}

// --- Media ---

/**
 * Information about associated media, like images.
 */
export interface MediaInfo {
  s3Key: string;
  type: string; // e.g., "png"
  name: string;
}

// --- Example Usage (for an agent to understand how to access data) ---
/*
function processProductData(response: ApiResponse) {
  if (response.success) {
    const productGroups = response.data.datatypes.productGroup;

    for (const groupName in productGroups) {
      console.log(`Product Group: ${groupName}`);
      const detail = productGroups[groupName];
      console.log(`  Description: ${detail.content.description}`);
      console.log(`  System: ${detail.content.system}`);
      console.log(`  Revision: ${detail.revisionNumber} by ${detail.createdBy} on ${detail.createdAt}`);

      if (detail.content.parameters) {
        console.log("  Parameters:");
        for (const paramName in detail.content.parameters) {
          const param = detail.content.parameters[paramName];
          console.log(`    - ${paramName}: ${param.description} (Values: ${param.values.join(', ')})`);
        }
      }

      if (detail.content.configurations) {
        console.log("  Configurations:");
        for (const configId in detail.content.configurations) {
          const config = detail.content.configurations[configId];
          console.log(`    - ID: ${configId}`);
          console.log(`      Config Name: ${config.properties.configName}`);
          if (config.properties.itemId) {
            console.log(`      Item ID: ${config.properties.itemId} Rev: ${config.properties.revision}`);
          }
          console.log(`      Settings: ${JSON.stringify(config.configuration)}`);
        }
      }
      console.log("---");
    }
    console.log(`Total Files: ${response.data.fileCount}`);
  } else {
    console.error("API request failed.");
  }
}
*/
