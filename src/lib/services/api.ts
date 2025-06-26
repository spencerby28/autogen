import type {
  ApiRequest,
  PartFamilyResponse,
  DatumCsysResponse,
  CoverItemTreeResponse,
  FamilyTable,
  ProductGroupParameter,
  ProductGroupConfiguration,
} from "../types.js";
import { authToken } from "../stores/auth.js";
import { get } from "svelte/store";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "https://cover-platform-api.buildcover.com";

// Get API URLs for different services
function getApiUrls() {
  return {
    atlantis: API_BASE_URL,
    hyper: API_BASE_URL,
  };
}

// Get auth token from store
async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = get(authToken);

  if (!token) {
    throw new Error("Authentication required");
  }

  return {
    "Content-Type": "application/json",
    Authorization: `${token}`,
  };
}

// Generic API request function
async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = await getAuthHeaders();

  const response = await fetch(url, {
    headers: {
      ...headers,
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Authentication failed. Please sign in again.");
    }
    throw new Error(`API Error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

// Generic API call wrapper with authentication
async function apiCall<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = await getAuthHeaders();

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    headers: {
      ...headers,
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Authentication failed. Please sign in again.");
    }
    throw new Error(`API Error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

// Part Family API (original version)
export async function fetchPartFamily(
  itemId: string,
  revision: string
): Promise<PartFamilyResponse> {
  const request: ApiRequest = { itemId, revision };

  return apiCall<PartFamilyResponse>("/api/part-family", {
    method: "POST",
    body: JSON.stringify(request),
  });
}

// Cover Items API
export async function fetchCoverItems(
  itemId: string,
  revision: string
): Promise<CoverItemTreeResponse> {
  const request: ApiRequest = { itemId, revision };

  return apiCall<CoverItemTreeResponse>("/api/cover-items", {
    method: "POST",
    body: JSON.stringify(request),
  });
}

// Health check endpoint
export async function checkApiHealth(): Promise<{
  status: string;
  timestamp: string;
}> {
  return apiCall<{ status: string; timestamp: string }>("/api/health", {
    method: "GET",
  });
}

// Export helper for manual token refresh if needed
export { getAuthHeaders };

// Cache for API responses to avoid duplicate requests
const apiCache = new Map<string, any>();

const formQuery = (params: Record<string, any>): string => {
  return Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
    .join("&");
};

// Parse part family ID to extract family ID and table name
export const parsePartFamilyId = (
  partFamilyId: string
): { familyId: string; tableName: string } => {
  const parts = partFamilyId.split("/");
  if (parts.length === 2) {
    return { familyId: parts[0], tableName: parts[1] };
  }
  // Default to table "00" if no table specified
  return { familyId: partFamilyId, tableName: "00" };
};

// Fetch part families from Atlantis API
export const fetchPartFamilies = async (
  familyId: string,
  tableName: string = "00"
): Promise<PartFamilyResponse> => {
  const cacheKey = `part-families:${familyId}:${tableName}`;

  if (apiCache.has(cacheKey)) {
    return apiCache.get(cacheKey);
  }

  const { atlantis } = getApiUrls();
  const url = `${atlantis}/api/part-family`;

  const response = await apiRequest<PartFamilyResponse>(url, {
    method: "POST",
    body: JSON.stringify({ itemId: familyId, revision: tableName }),
  });

  apiCache.set(cacheKey, response);
  return response;
};

// Fetch datum coordinate system data from Atlantis API
export const fetchDatumCsys = async (
  objects: ApiRequest[],
  system: string,
  prefix: string
): Promise<DatumCsysResponse> => {
  const cacheKey = `datum-csys:${formQuery({ objects, system, prefix })}`;

  if (apiCache.has(cacheKey)) {
    return apiCache.get(cacheKey);
  }

  const { atlantis } = getApiUrls();
  const url = `${atlantis}/api/datum-csys`;

  const response = await apiRequest<DatumCsysResponse>(url, {
    method: "POST",
    body: JSON.stringify({ objects, system, prefix }),
  });

  apiCache.set(cacheKey, response);
  return response;
};

// Fetch cover item trees from Hyper API
export const fetchCoverItemTrees = async (
  familyId: string,
  tableName: string
): Promise<CoverItemTreeResponse> => {
  const cacheKey = `cover-item-trees:${familyId}:${tableName}`;

  if (apiCache.has(cacheKey)) {
    return apiCache.get(cacheKey);
  }

  const { hyper } = getApiUrls();
  const url = `${hyper}/api/cover-items`;

  const response = await apiRequest<CoverItemTreeResponse>(url, {
    method: "POST",
    body: JSON.stringify({ itemId: familyId, revision: tableName }),
  });

  apiCache.set(cacheKey, response);
  return response;
};

// Process part family data to create parameters
export const processPartFamilyParameters = (
  data: PartFamilyResponse
): ProductGroupParameter[] => {
  if (!data.family_tables || data.family_tables.length === 0) {
    return [];
  }

  const familyTable = data.family_tables[0];
  const parameters: ProductGroupParameter[] = [];

  // Process all columns (parameters) from the family table
  familyTable.columns.forEach((column, index) => {
    if (column.name === "Name") return; // Skip the Name column

    // Collect unique values from all rows
    const values = new Set<string>();
    familyTable.rows.forEach((row) => {
      const value = row.values[index];
      if (value !== null && value !== undefined && value !== "") {
        values.add(String(value));
      }
    });

    if (values.size > 0) {
      parameters.push({
        name: column.name,
        description: column.description || "",
        values: Array.from(values).sort(),
      });
    }
  });

  return parameters;
};

// Process part family data to create configurations
export const processPartFamilyConfigurations = (
  data: PartFamilyResponse
): ProductGroupConfiguration[] => {
  if (!data.family_tables || data.family_tables.length === 0) {
    return [];
  }

  const familyTable = data.family_tables[0];
  const configurations: ProductGroupConfiguration[] = [];

  familyTable.rows.forEach((row) => {
    const parameterValues: Record<string, string> = {};

    // Map each column value to parameter name
    familyTable.columns.forEach((column, index) => {
      if (column.name !== "Name") {
        const value = row.values[index];
        if (value !== null && value !== undefined && value !== "") {
          parameterValues[column.name] = String(value);
        }
      }
    });

    configurations.push({
      name: row.name || `Configuration ${configurations.length + 1}`,
      parameterValues,
      properties: {
        itemId: "unknown",
        revision: "unknown",
        configName: row.name || `Config ${configurations.length + 1}`,
        name: row.name || `Configuration ${configurations.length + 1}`,
      },
    });
  });

  return configurations;
};

// Clear API cache (useful for development or when switching environments)
export const clearApiCache = () => {
  apiCache.clear();
};

// Deprecated functions - kept for backward compatibility but should not be used
/** @deprecated Use Firebase authentication instead */
export const setJwtToken = (token: string) => {
  console.warn(
    "setJwtToken is deprecated. Use Firebase authentication instead."
  );
};

/** @deprecated Use Firebase authentication instead */
export const getJwtToken = () => {
  console.warn(
    "getJwtToken is deprecated. Use Firebase authentication instead."
  );
  return get(authToken);
};
