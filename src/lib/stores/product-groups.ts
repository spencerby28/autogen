import { writable, derived } from "svelte/store";
import { CoverApi } from "$lib/services/cover-api.js";

// Types
interface ProductGroup {
  filename: string;
  content?: {
    description?: string;
    system?: string;
    prefix?: string;
    configurations?: Record<string, any>;
    parameters?: Record<string, any>;
  };
  properties: {
    revisionNumber: number;
    createdAt: string;
    createdBy: string;
    revisionComment?: string;
    deprecated?: boolean;
    group?: string;
  };
}

interface ProductGroupsState {
  data: ProductGroup[];
  loading: boolean;
  error: string | null;
  datatype: string;
  lastUpdated: string | null;
}

interface ConfigurationItem {
  id: string; // e.g., "030614\\04"
  itemId: string;
  revision: string;
  name: string;
  configName: string;
  configuration: Record<string, any>;
  productGroupFilename: string;
  productGroupSystem?: string;
}

// Initial state
const initialState: ProductGroupsState = {
  data: [],
  loading: false,
  error: null,
  datatype: "productGroup",
  lastUpdated: null,
};

// Create the main store
export const productGroupsStore = writable<ProductGroupsState>(initialState);

// Derived stores for easier access
export const productGroups = derived(
  productGroupsStore,
  ($store) => $store.data
);
export const productGroupsLoading = derived(
  productGroupsStore,
  ($store) => $store.loading
);
export const productGroupsError = derived(
  productGroupsStore,
  ($store) => $store.error
);
export const currentDatatype = derived(
  productGroupsStore,
  ($store) => $store.datatype
);

// Derived store for all configurations across all product groups
export const allConfigurations = derived(
  productGroups,
  ($productGroups): ConfigurationItem[] => {
    const configurations: ConfigurationItem[] = [];

    $productGroups.forEach((pg) => {
      if (pg.content?.configurations) {
        Object.entries(pg.content.configurations).forEach(
          ([configId, configData]: [string, any]) => {
            configurations.push({
              id: configId,
              itemId: configData.properties?.itemId || configId.split("\\")[0],
              revision:
                configData.properties?.revision ||
                configId.split("\\")[1] ||
                "00",
              name:
                configData.properties?.name ||
                configData.properties?.configName ||
                configId,
              configName:
                configData.properties?.configName ||
                configData.properties?.name ||
                configId,
              configuration: configData.configuration || {},
              productGroupFilename: pg.filename,
              productGroupSystem: pg.content?.system,
            });
          }
        );
      }
    });

    return configurations;
  }
);

// Derived store for filtering configurations by search term
export const createConfigurationFilter = (searchTerm: string) => {
  return derived(allConfigurations, ($allConfigurations) => {
    if (!searchTerm) return $allConfigurations;

    const lowerSearchTerm = searchTerm.toLowerCase();
    return $allConfigurations.filter((config) => {
      return (
        config.name.toLowerCase().includes(lowerSearchTerm) ||
        config.configName.toLowerCase().includes(lowerSearchTerm) ||
        config.itemId.toLowerCase().includes(lowerSearchTerm) ||
        config.productGroupFilename.toLowerCase().includes(lowerSearchTerm) ||
        (config.productGroupSystem &&
          config.productGroupSystem.toLowerCase().includes(lowerSearchTerm)) ||
        Object.values(config.configuration).some((value) =>
          String(value).toLowerCase().includes(lowerSearchTerm)
        )
      );
    });
  });
};

// Derived store for grouping configurations by itemId (same product, different revisions)
export const groupedConfigurations = derived(
  allConfigurations,
  ($allConfigurations): Record<string, ConfigurationItem[]> => {
    const grouped: Record<string, ConfigurationItem[]> = {};

    $allConfigurations.forEach((config) => {
      if (!grouped[config.itemId]) {
        grouped[config.itemId] = [];
      }
      grouped[config.itemId].push(config);
    });

    // Sort each group by revision number (descending - newest first)
    Object.keys(grouped).forEach((itemId) => {
      grouped[itemId].sort((a, b) => {
        const revA = parseInt(a.revision) || 0;
        const revB = parseInt(b.revision) || 0;
        return revB - revA; // Descending order
      });
    });

    return grouped;
  }
);

// Derived store for filtering grouped configurations by search term
export const createGroupedConfigurationFilter = (searchTerm: string) => {
  return derived(groupedConfigurations, ($groupedConfigurations) => {
    if (!searchTerm) return $groupedConfigurations;

    const lowerSearchTerm = searchTerm.toLowerCase();
    const filtered: Record<string, ConfigurationItem[]> = {};

    Object.entries($groupedConfigurations).forEach(([itemId, configs]) => {
      // Check if any configuration in this group matches the search term
      const matchingConfigs = configs.filter((config) => {
        return (
          config.name.toLowerCase().includes(lowerSearchTerm) ||
          config.configName.toLowerCase().includes(lowerSearchTerm) ||
          config.itemId.toLowerCase().includes(lowerSearchTerm) ||
          config.productGroupFilename.toLowerCase().includes(lowerSearchTerm) ||
          (config.productGroupSystem &&
            config.productGroupSystem
              .toLowerCase()
              .includes(lowerSearchTerm)) ||
          Object.values(config.configuration).some((value) =>
            String(value).toLowerCase().includes(lowerSearchTerm)
          )
        );
      });

      // If any configs match, include the entire group
      if (matchingConfigs.length > 0) {
        filtered[itemId] = configs;
      }
    });

    return filtered;
  });
};

// Actions
export const productGroupsActions = {
  // Set loading state
  setLoading: (loading: boolean) => {
    productGroupsStore.update((state) => ({ ...state, loading }));
  },

  // Set error state
  setError: (error: string | null) => {
    productGroupsStore.update((state) => ({ ...state, error, loading: false }));
  },

  // Set datatype
  setDatatype: (datatype: string) => {
    productGroupsStore.update((state) => ({ ...state, datatype }));
  },

  // Load product groups using CoverApi
  loadProductGroups: async (datatype: string = "productGroup") => {
    productGroupsStore.update((state) => ({
      ...state,
      loading: true,
      error: null,
      datatype,
    }));

    try {
      console.log(
        `🔄 [Store] Loading product groups for datatype: ${datatype}`
      );

      // Use the CoverApi to fetch data
      const result = await CoverApi.Postgres.$revs_file_content({
        params: { datatype },
      });

      console.log(`🔍 [Store] Raw API response:`, result);

      // Handle the correct API response structure
      let datatypeFiles: Record<string, any> = {};

      if (result?.success && result?.data?.datatypes?.[datatype]) {
        // New API structure: { success: true, data: { datatypes: { productGroup: {...} } } }
        datatypeFiles = result.data.datatypes[datatype];
      } else if (result?.datatypes?.[datatype]) {
        // Legacy structure: { datatypes: { productGroup: {...} } }
        datatypeFiles = result.datatypes[datatype];
      } else if (result?.[datatype]) {
        // Direct structure: { productGroup: {...} }
        datatypeFiles = result[datatype];
      } else {
        console.warn(`🚨 [Store] Unexpected API response structure:`, result);
        datatypeFiles = {};
      }

      // Transform the data structure
      const productGroups: ProductGroup[] = Object.entries(datatypeFiles).map(
        ([filename, fileData]: [string, any]) => {
          // Debug problematic entries
          if (!fileData?.properties?.createdBy && !fileData?.createdBy) {
            console.warn(
              `🚨 [Store] Missing createdBy for ${filename}:`,
              fileData
            );
          }

          return {
            filename,
            content: fileData?.content || {},
            properties: {
              revisionNumber:
                fileData?.properties?.revisionNumber ||
                fileData?.revisionNumber ||
                0,
              createdAt:
                fileData?.properties?.createdAt ||
                fileData?.createdAt ||
                new Date().toISOString(),
              createdBy:
                fileData?.properties?.createdBy ||
                fileData?.createdBy ||
                "unknown",
              revisionComment:
                fileData?.properties?.revisionComment ||
                fileData?.revisionComment,
              deprecated:
                fileData?.properties?.deprecated ||
                fileData?.deprecated ||
                false,
              group: fileData?.properties?.group || fileData?.group,
            },
          };
        }
      );

      console.log(`✅ [Store] Loaded ${productGroups.length} product groups`);
      console.log(`📊 [Store] Sample product group:`, productGroups[0]);

      productGroupsStore.update((state) => ({
        ...state,
        data: productGroups,
        loading: false,
        error: null,
        lastUpdated: new Date().toISOString(),
      }));

      return productGroups;
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Failed to load product groups";
      console.error("❌ [Store] Error loading product groups:", error);

      productGroupsStore.update((state) => ({
        ...state,
        data: [],
        loading: false,
        error: errorMessage,
      }));

      throw error;
    }
  },

  // Refresh current datatype
  refresh: async () => {
    let datatype = "productGroup";

    // Get current datatype from store
    productGroupsStore.subscribe((state) => {
      datatype = state.datatype;
    })();

    return productGroupsActions.loadProductGroups(datatype);
  },

  // Clear store
  clear: () => {
    productGroupsStore.set(initialState);
  },

  // Get configurations by search term (for URL-based filtering)
  getConfigurationsBySearchTerm: (searchTerm: string): ConfigurationItem[] => {
    let configurations: ConfigurationItem[] = [];

    allConfigurations.subscribe((configs) => {
      if (!searchTerm) {
        configurations = configs;
      } else {
        const lowerSearchTerm = searchTerm.toLowerCase();
        configurations = configs.filter((config) => {
          return (
            config.name.toLowerCase().includes(lowerSearchTerm) ||
            config.configName.toLowerCase().includes(lowerSearchTerm) ||
            config.itemId.toLowerCase().includes(lowerSearchTerm) ||
            config.productGroupFilename
              .toLowerCase()
              .includes(lowerSearchTerm) ||
            (config.productGroupSystem &&
              config.productGroupSystem
                .toLowerCase()
                .includes(lowerSearchTerm)) ||
            Object.values(config.configuration).some((value) =>
              String(value).toLowerCase().includes(lowerSearchTerm)
            )
          );
        });
      }
    })();

    return configurations;
  },
};

// Export the store and actions
export default {
  subscribe: productGroupsStore.subscribe,
  ...productGroupsActions,
};

// Export types for use in components
export type { ProductGroup, ConfigurationItem };
