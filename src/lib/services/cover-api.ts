import { get } from "svelte/store";
import {
  selectedEnvironment,
  serviceEnvironmentOverrides,
  type ServiceName,
} from "$lib/stores/environment.js";
import { authToken } from "$lib/stores/auth.js";
import type {
  IntersectionResult,
  ComboPartRecipe,
} from "$lib/types/poseidon.types";

// ===== TYPE DEFINITIONS =====

// Generic API response type
export interface ApiResponse<T = any> {
  data: T | null;
  error: string | null;
  pending: boolean;
}

// API method options
export interface ApiOptions {
  params?: Record<string, any>;
  body?: any;
  query?: Record<string, any>;
}

// Utility type to create API method signatures from endpoint definitions
type CreateApiMethods<T extends Record<string, string | string[]>> = {
  // Regular methods (return ApiResponse)
  [K in keyof T]: (options?: ApiOptions) => Promise<ApiResponse>;
} & {
  // $-prefixed methods (return data directly, throw on error)
  [K in keyof T as `$${string & K}`]: (options?: ApiOptions) => Promise<any>;
};

// ===== ENDPOINT DEFINITIONS =====

// Postgres API endpoints
const postgresEndpoints = {
  eve_event: ["post", "delete"] as string[],
  eve_delete: "post",
  geo_parcels_list: "get",
  geo_parcels_schema: "get",
  project: "get",
  project_list: "get",
  project_phases: "get",
  referral: ["post", "put"] as string[],
  revs_file_commit: "post",
  revs_file_content: "get",
  revs_file_content_latest: "post",
  revs_file_deprecate: "post",
  revs_file_revisions: "get",
  revs_tag_list: "get",
  revs_tag_summary: "get",
  revs_file_list: "get",
  revs_tag: "post",
  tables_list: "get",
  tables_schema: "get",
  tables_which: "get",
} as const;

// Atlantis API endpoints
const atlantisEndpoints = {
  part_families: "get",
  part_family_details: "get",
  datum_coordinate_systems: "get",
  assembly: "patch",
} as const;

// Hyper API endpoints
const hyperEndpoints = {
  cover_items: "get",
  "cover-items/tree": "get",
  bom_data: "get",
} as const;

const bobEndpoints = {
  cmds: "get",
  help: "get",
  run: ["post", "get"] as string[],
} as const;

// ===== NEW: Poseidon API Endpoints =====
const poseidonEndpoints = {
  intersections: "post",
} as const;

// ===== TYPE EXPORTS =====

// Generated API types
export type PostgresApi = CreateApiMethods<typeof postgresEndpoints> & {
  $fetchProductGroups: (datatype?: string) => Promise<any>;
};

export type AtlantisApi = CreateApiMethods<typeof atlantisEndpoints>;

export type HyperApi = CreateApiMethods<typeof hyperEndpoints>;

export type BobApi = CreateApiMethods<typeof bobEndpoints>;

export type PoseidonApi = CreateApiMethods<typeof poseidonEndpoints>;

// ===== IMPLEMENTATION =====

// Utility function to convert snake_case to kebab-case for URLs
const kebab = (input: string) =>
  input.replace(/_/g, "/").replace(/-(?=\d)/, "");

// Get the correct base URL for API calls
function getBaseUrl(): string {
  // In browser environment, use the current origin
  if (typeof window !== "undefined") {
    return window.location.origin;
  }

  // Fallback for server-side rendering or testing
  return "http://localhost:5173";
}

// Get headers with authentication if available
function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  // Add Firebase authentication token if available
  const token = get(authToken);
  if (token) {
    // Use Bearer format for authorization header
    headers.Authorization = `${token}`;
    console.log(`[API] Including auth token: ${token.substring(0, 20)}...`);
  } else {
    console.warn(`[API] No auth token available`);
  }

  return headers;
}

// Get environment considering per-service override (falls back to global selection)
function getEffectiveEnvironment(service: string): string {
  const overrides = get(serviceEnvironmentOverrides);
  const overrideEnv = overrides[service as ServiceName];
  const env = overrideEnv ?? get(selectedEnvironment);

  switch (env) {
    case "local":
      return "local";
    case "prod":
      return "production";
    case "dev":
    default:
      return "development";
  }
}

// Build API function - creates methods for each endpoint
function buildApi<T extends Record<string, string | string[]>>(
  service: string,
  endpoints: T
): CreateApiMethods<T> {
  const api: any = {};

  for (const [endpointName, method] of Object.entries(endpoints)) {
    const methods = Array.isArray(method) ? method : [method];

    for (const httpMethod of methods) {
      // Determine URL path conversion per service
      let urlPath: string;
      if (service === "hyper") {
        // Hyper API: if endpoint already contains slashes, use as-is, otherwise convert underscores to hyphens
        urlPath = endpointName.includes("/")
          ? endpointName
          : endpointName.replace(/_/g, "-");
      } else {
        // Other services keep existing kebab logic (snake_case -> slash)
        urlPath = kebab(endpointName);
      }

      // Create regular method (reactive, for components)
      api[endpointName] = async (options: ApiOptions = {}) => {
        const { params = {}, body, query = {} } = options;

        // Use proxy route instead of direct API calls
        const baseUrl = `/api/${service}`;
        const fullUrl = `${baseUrl}/${urlPath}`;

        // Build URL with query parameters using dynamic base URL
        const url = new URL(fullUrl, getBaseUrl());

        // Add path parameters (for REST-style URLs like /api/users/{id})
        // Note: Currently our proxy doesn't use path params, but params get added as query params
        Object.entries(params).forEach(([key, value]) => {
          url.searchParams.append(key, String(value));
        });

        // Add query parameters (for filtering, pagination, etc.)
        Object.entries(query).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            url.searchParams.append(key, String(value));
          }
        });

        // Add environment parameter for the proxy to use (service-specific)
        const currentEnv = getEffectiveEnvironment(service);
        url.searchParams.append("_env", currentEnv);

        const headers = getHeaders();

        const fetchOptions: RequestInit = {
          method: httpMethod.toUpperCase(),
          headers,
        };

        if (
          body &&
          ["POST", "PUT", "PATCH"].includes(httpMethod.toUpperCase())
        ) {
          fetchOptions.body = JSON.stringify(body);
        }

        try {
          const response = await fetch(url.toString(), fetchOptions);

          console.log(`[API] ${httpMethod.toUpperCase()} ${url.toString()}`);
          console.log(`[API] Headers sent:`, fetchOptions.headers);
          console.log(`[API] Response status: ${response.status}`);

          if (!response.ok) {
            throw new Error(
              `API Error: ${response.status} ${response.statusText}`
            );
          }

          const data = await response.json();
          return { data, error: null, pending: false };
        } catch (error) {
          console.error(`API call failed for ${endpointName}:`, error);
          return {
            data: null,
            error: error instanceof Error ? error.message : "Unknown error",
            pending: false,
          };
        }
      };

      // Create $-prefixed method (promise-based, for stores)
      api[`$${endpointName}`] = async (options: ApiOptions = {}) => {
        const result = await api[endpointName](options);
        if (result.error) {
          throw new Error(result.error);
        }
        return result.data;
      };
    }
  }

  return api as CreateApiMethods<T>;
}

// ===== API INSTANCES =====

// Define postgres/revs API endpoints
export const Postgres = buildApi("postgres", postgresEndpoints) as PostgresApi;

// Add convenience method for fetching product groups
Postgres.$fetchProductGroups = async (datatype: string = "productGroup") => {
  return Postgres.$revs_file_content({
    params: { datatype },
  });
};

// Example of how to add more services
export const Atlantis = buildApi("atlantis", atlantisEndpoints);

export const Hyper = buildApi("hyper", hyperEndpoints);

export const Bob = buildApi("bob", bobEndpoints);

export const Poseidon = buildApi("poseidon", poseidonEndpoints) as PoseidonApi;

// Main API object
export const CoverApi = {
  Postgres,
  Atlantis,
  Hyper,
  Bob,
  Poseidon,
};

// Helper functions for common operations
export const ApiHelpers = {
  // Helper to get product group content
  async getProductGroupContent(datatype: string, filename: string) {
    return CoverApi.Postgres.$revs_file_content({
      params: { datatype, filename },
    });
  },

  // Helper to commit product group changes
  async commitProductGroup(
    datatype: string,
    filename: string,
    content: any,
    message: string
  ) {
    return CoverApi.Postgres.$revs_file_commit({
      body: {
        datatype,
        filename,
        content,
        commitMessage: message,
      },
    });
  },

  // Helper to list product groups
  async listProductGroups(datatype: string = "productGroup") {
    return CoverApi.Postgres.$revs_file_content({
      params: { datatype },
    });
  },

  // Helper to get revision history
  async getRevisionHistory(datatype: string, filename: string) {
    return CoverApi.Postgres.$revs_file_revisions({
      params: { datatype, filename },
    });
  },

  // === QUERY PARAMETER HELPERS ===

  // Helper to build query objects easily (filters out null/undefined values)
  buildQuery(params: Record<string, any>): Record<string, any> {
    const cleanParams: Record<string, any> = {};
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        cleanParams[key] = value;
      }
    });
    return cleanParams;
  },

  // Helper for pagination queries
  pagination(page: number = 1, limit: number = 20, offset?: number) {
    return {
      page: page,
      limit: limit,
      offset: offset ?? (page - 1) * limit,
    };
  },

  // Helper for date range queries
  dateRange(startDate?: Date | string, endDate?: Date | string) {
    const query: Record<string, string> = {};
    if (startDate) {
      query.start_date =
        startDate instanceof Date ? startDate.toISOString() : startDate;
    }
    if (endDate) {
      query.end_date =
        endDate instanceof Date ? endDate.toISOString() : endDate;
    }
    return query;
  },

  // Helper for filtering queries
  filters(filters: Record<string, any>) {
    const query: Record<string, any> = {};
    Object.entries(filters).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        // Convert arrays to comma-separated strings
        query[key] = value.join(",");
      } else if (value !== undefined && value !== null && value !== "") {
        query[key] = value;
      }
    });
    return query;
  },

  // Helper for sorting queries
  sort(field: string, direction: "asc" | "desc" = "asc") {
    return {
      sort_by: field,
      sort_order: direction,
    };
  },

  // Convenience methods with common query patterns
  async getProjectListWithPagination(page: number = 1, limit: number = 20) {
    return CoverApi.Postgres.$project_list({
      query: this.pagination(page, limit),
    });
  },

  async getTablesWithFilters(filters: {
    schema?: string;
    table_type?: string;
  }) {
    return CoverApi.Postgres.$tables_list({
      query: this.filters(filters),
    });
  },

  async getRevsFileContentWithQuery(
    datatype: string,
    queryParams?: Record<string, any>
  ) {
    return CoverApi.Postgres.$revs_file_content({
      params: { datatype },
      query: queryParams ? this.buildQuery(queryParams) : {},
    });
  },
};

export default CoverApi;
