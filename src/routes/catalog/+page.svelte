<script lang="ts">
  import { writable, derived } from "svelte/store";
  import { onMount } from "svelte";
  import { toast } from "svelte-sonner";
  import { getPartProperties } from "$lib/services/atlantis";
  import { partCatalogs } from "$lib/hardcoded/parts-catalog";
  import { CUSTOM_SHAPES } from "$lib/hardcoded/shapes";
  import OperationModal from "$lib/components/pgd/OperationModal.svelte";
  import PartForm from "$lib/components/catalog/PartForm.svelte";
  import type {
    PartCatalog,
    UngeneratedPart,
    SystemType,
  } from "$lib/types/viewer.types";
  import type { ModalOperationItem } from "$lib/types/api.types";

  // Stores for state management
  const csysData = writable<any[]>([]);
  const loading = writable<boolean>(true);
  const error = writable<string | null>(null);
  const expandedSystems = writable<Record<string, boolean>>({});
  const expandedParts = writable<Record<string, boolean>>({});
  const searchQuery = writable<string>("");
  const selectedSystemFilter = writable<string>("");

  // New stores for database-driven parts
  const dbParts = writable<any[]>([]);
  const systemTypes = writable<Array<{ value: string; label: string }>>([]);
  const combinedCatalogs = writable<any[]>([]);
  const loadingParts = writable<boolean>(false);

  // Modal states
  const showFetchModal = writable(false);
  const fetchModalItems = writable<ModalOperationItem[]>([]);
  const fetchingPart = writable<string | null>(null);
  const fetchingPartCsys = writable<Record<string, boolean>>({});

  // CRUD states - updated for new part form
  const showPartForm = writable(false);
  const editingPart = writable<any>(null);
  const showCreateModal = writable(false); // Keep for backward compatibility

  // Filtered catalogs based on search and system filter - now using combined data
  const filteredCatalogs = derived(
    [combinedCatalogs, searchQuery, selectedSystemFilter],
    ([$combinedCatalogs, $searchQuery, $selectedSystemFilter]) => {
      let catalogs = $combinedCatalogs;

      // Filter by system type
      if ($selectedSystemFilter) {
        catalogs = catalogs.filter(
          (catalog) => catalog.systemType === $selectedSystemFilter
        );
      }

      // Filter by search query
      if ($searchQuery.trim()) {
        const query = $searchQuery.toLowerCase();
        catalogs = catalogs
          .map((catalog) => ({
            ...catalog,
            parts: catalog.parts.filter(
              (part) =>
                part.name.toLowerCase().includes(query) ||
                part.description?.toLowerCase().includes(query) ||
                part.partType?.toLowerCase().includes(query) ||
                part.properties?.manufacturer?.toLowerCase().includes(query) ||
                part.properties?.modelNumber?.toLowerCase().includes(query) ||
                part.tcId?.toLowerCase().includes(query)
            ),
          }))
          .filter((catalog) => catalog.parts.length > 0);
      }

      return catalogs;
    }
  );

  // Helper function to get TC ID from part - updated for both hardcoded and DB parts
  function getPartTcId(part: any): string | null {
    // For database parts, TC ID is directly available
    if (part.tcId) {
      return part.tcId;
    }

    // For hardcoded parts, check the geometry/shape mapping
    if ((part.geometry as any)?.customShapeId) {
      const shapeId = (part.geometry as any).customShapeId as string;
      const shape = (CUSTOM_SHAPES as Record<string, any>)[shapeId];
      return shape?.properties?.TC_ID || null;
    }
    return null;
  }

  // Helper function to get CSYS status for a part
  function getPartCsysStatus(part: UngeneratedPart) {
    const tcId = getPartTcId(part);
    if (!tcId) return { status: "no-tc-id", label: "No TC ID" };

    if (!$csysData) return { status: "no-data", label: "No Data" };

    const csysEntry = $csysData.find((entry: any) => entry.itemId === tcId);
    if (!csysEntry) return { status: "no-data", label: "No CSYS" };

    if (csysEntry.finalized) {
      return { status: "finalized", label: "Finalized" };
    }

    return { status: "saved", label: "CSYS OK" };
  }

  // Fetch CSYS data
  async function fetchCsysData() {
    try {
      const response = await fetch("/api/db");
      const data = await response.json();
      if (data.error) {
        console.error("[CSYS] Error:", data.error);
        csysData.set([]);
      } else {
        csysData.set(data);
      }
    } catch (err) {
      console.error("[CSYS] Error:", err);
      csysData.set([]);
    }
  }

  // Fetch database parts
  async function fetchDbParts() {
    try {
      loadingParts.set(true);
      const response = await fetch("/api/parts-catalog");
      const result = await response.json();

      if (result.success) {
        dbParts.set(result.data);
      } else {
        console.error("Failed to fetch database parts:", result.error);
      }
    } catch (error) {
      console.error("Error fetching database parts:", error);
    } finally {
      loadingParts.set(false);
    }
  }

  // Fetch system types
  async function fetchSystemTypes() {
    try {
      const response = await fetch("/api/parts-catalog/system-types");
      const result = await response.json();

      if (result.success) {
        systemTypes.set(result.data);
      } else {
        console.error("Failed to fetch system types:", result.error);
      }
    } catch (error) {
      console.error("Error fetching system types:", error);
    }
  }

  // Combine hardcoded and database parts into catalogs
  function combinePartsCatalogs(dbPartsList: any[]) {
    // Start with hardcoded catalogs
    const combined = [...partCatalogs];

    // Group database parts by system type
    const dbPartsBySystem = dbPartsList.reduce(
      (acc, part) => {
        if (!acc[part.systemType]) {
          acc[part.systemType] = [];
        }
        acc[part.systemType].push({
          id: `db-${part.id}`,
          name: part.name,
          description: part.description,
          tcId: part.tcId, // Direct TC ID for database parts
          partType: "database",
          systemType: part.systemType,
          source: part.source,
          properties: {
            systemType: part.systemType,
            manufacturer: part.manufacturer,
            modelNumber: part.modelNumber,
            specifications: {},
          },
          // Minimal geometry for database parts (no complex shapes needed)
          geometry: { type: "simple", baseSize: { width: 50, height: 50 } },
          connectionPoints: [],
          placementConstraints: {
            snapToGrid: "both",
            allowedSurfaces: ["floor", "wall", "ceiling"],
            minimumSpacing: 100,
            maxConnectionDistance: 1000,
          },
          createdBy: part.createdBy,
          createdAt: part.createdAt,
          // Store original database record
          _dbRecord: part,
        });
        return acc;
      },
      {} as Record<string, any[]>
    );

    // Add database parts to existing catalogs or create new ones
    Object.entries(dbPartsBySystem).forEach(([systemType, parts]) => {
      const existingCatalog = combined.find((c) => c.systemType === systemType);

      if (existingCatalog) {
        // Add to existing catalog
        existingCatalog.parts.push(...parts);
      } else {
        // Create new catalog for user-defined system types
        combined.push({
          systemType,
          parts,
          connectionRules: [], // No complex rules for database parts
        });
      }
    });

    return combined;
  }

  // Handle fetch CSYS for a specific part
  async function handleFetchPartCsys(part: UngeneratedPart) {
    const tcId = getPartTcId(part);
    if (!tcId) {
      toast.error("No TC ID found for this part");
      return;
    }

    const modalItem: ModalOperationItem = {
      itemId: tcId,
      name: part.name,
      currentRevision: "00", // Default revision
    };

    fetchModalItems.set([modalItem]);
    fetchingPart.set(part.id);
    showFetchModal.set(true);
  }

  // Handle fetch modal confirmation
  async function handleFetchConfirm(event: CustomEvent<{ items: Array<any> }>) {
    const partId = $fetchingPart;
    if (!partId) return;

    try {
      fetchingPartCsys.update((state) => ({
        ...state,
        [partId]: true,
      }));

      const results = await Promise.all(
        event.detail.items.map((item) =>
          getPartProperties(
            item.itemId,
            item.newRevision || item.currentRevision,
            ["csys"]
          )
        )
      );

      const errors = results
        .filter((result) => !result.data?.success)
        .map((result) => result.error || "Unknown error occurred");

      const missingPgdWarnings = results
        .filter((result) => result.data?.success && result.data?.data)
        .map((result) => {
          const itemId = Object.keys(result.data.data)[0];
          const csysArray = result.data.data[itemId];

          if (
            !csysArray.some((csys: { name: string }) => csys.name === "PGD")
          ) {
            return `${itemId}: CSYS found but no PGD-named coordinate system.`;
          }
          return null;
        })
        .filter(Boolean);

      if (errors.length > 0) {
        errors.forEach((error) => toast.error(error));
      }

      if (missingPgdWarnings.length > 0) {
        (missingPgdWarnings as string[]).forEach((warning) => {
          toast.warning(warning as string, { duration: 6000 });
        });
      }

      const successfulResults = results.filter(
        (result) => result.data?.success && !result.error
      );

      if (successfulResults.length > 0) {
        const response = await fetch("/api/db");
        const freshData = await response.json();
        if (!response.ok) {
          console.error("Error fetching updated CSYS data:", freshData);
          toast.error("Error updating CSYS data");
        } else {
          csysData.set(freshData);
          if (successfulResults.length === event.detail.items.length) {
            if (missingPgdWarnings.length === 0) {
              toast.success("CSYS data updated successfully");
            }
          } else {
            toast.success(
              `Updated CSYS data for ${successfulResults.length} of ${event.detail.items.length} items`
            );
          }
        }
      }

      showFetchModal.set(false);
    } catch (err) {
      console.error("Error fetching CSYS:", err);
      toast.error(
        `Error fetching CSYS: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      fetchingPartCsys.update((state) => ({
        ...state,
        [partId]: false,
      }));
      fetchingPart.set(null);
    }
  }

  // Toggle system expansion
  function toggleSystem(systemType: SystemType) {
    expandedSystems.update((systems) => ({
      ...systems,
      [systemType]: !systems[systemType],
    }));
  }

  // Toggle part expansion
  function togglePart(partId: string) {
    expandedParts.update((parts) => ({
      ...parts,
      [partId]: !parts[partId],
    }));
  }

  // Copy part configuration to clipboard
  async function copyPartConfig(part: UngeneratedPart) {
    try {
      await navigator.clipboard.writeText(JSON.stringify(part, null, 2));
      toast.success("Part configuration copied to clipboard");
    } catch (err) {
      toast.error("Failed to copy configuration");
    }
  }

  // Create new part from existing one (keep for hardcoded parts)
  function duplicatePart(part: UngeneratedPart) {
    const newPart = {
      ...part,
      id: `${part.id}-copy-${Date.now()}`,
      name: `${part.name} (Copy)`,
    };
    editingPart.set(newPart);
    showCreateModal.set(true);
  }

  // New part form handlers
  function handleAddPart() {
    editingPart.set(null);
    showPartForm.set(true);
  }

  function handleEditPart(part: any) {
    // Only allow editing database parts (user-created)
    if (part.source === "user" || part._dbRecord) {
      editingPart.set(part._dbRecord || part);
      showPartForm.set(true);
    } else {
      toast.error("Cannot edit hardcoded parts");
    }
  }

  function handlePartFormSaved(event: any) {
    // Refresh data after saving
    fetchDbParts();
    toast.success("Part saved successfully");
  }

  function handlePartFormClose() {
    editingPart.set(null);
    showPartForm.set(false);
  }

  // Delete part handler
  async function handleDeletePart(part: any) {
    if (part.source !== "user" && !part._dbRecord) {
      toast.error("Cannot delete hardcoded parts");
      return;
    }

    if (!confirm(`Are you sure you want to delete "${part.name}"?`)) {
      return;
    }

    try {
      const response = await fetch("/api/parts-catalog", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: part._dbRecord?.id || part.id }),
      });

      const result = await response.json();

      if (result.success) {
        toast.success("Part deleted successfully");
        fetchDbParts(); // Refresh data
      } else {
        toast.error(result.error || "Failed to delete part");
      }
    } catch (error) {
      console.error("Error deleting part:", error);
      toast.error("Failed to delete part");
    }
  }

  // Get system display name - updated to handle custom system types
  function getSystemDisplayName(systemType: string): string {
    const names: Record<string, string> = {
      fire: "Fire Safety",
      electrical: "Electrical",
      hvac: "HVAC",
      plumbing: "Plumbing",
      wasteSupply: "Waste Supply",
      supplyPlumbing: "Supply Plumbing",
      hvacRefrigerant: "HVAC Refrigerant",
      hvacDuct: "HVAC Duct",
      hvacCondensate: "HVAC Condensate",
    };
    return (
      names[systemType] ||
      systemType.charAt(0).toUpperCase() + systemType.slice(1)
    );
  }

  // Reactive statement to combine data when database parts change
  $: {
    const combined = combinePartsCatalogs($dbParts);
    combinedCatalogs.set(combined);
  }

  onMount(async () => {
    // Load all data in parallel
    await Promise.all([fetchCsysData(), fetchDbParts(), fetchSystemTypes()]);
    loading.set(false);
  });
</script>

<div class="max-w-7xl mx-auto p-6 space-y-6 min-h-screen flex flex-col">
  <!-- Header -->
  <div class="bg-white rounded-lg p-6">
    <div class="flex justify-between items-center mb-4">
      <div>
        <h1 class="text-4xl font-cover text-gray-900 mb-2">Part Catalog</h1>
        <p class="text-gray-600">
          Manage part definitions and CSYS data for system components
        </p>
      </div>
      <div class="flex items-center space-x-4">
        <button
          class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          on:click={handleAddPart}
        >
          Add New Part
        </button>
        {#if $loadingParts}
          <div class="flex items-center space-x-2 text-gray-500">
            <div
              class="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-400"
            ></div>
            <span class="text-sm">Loading parts...</span>
          </div>
        {/if}
      </div>
    </div>
  </div>

  <!-- Loading State -->
  {#if $loading}
    <div class="bg-white shadow-sm border border-gray-200 rounded-lg p-8">
      <div class="flex items-center justify-center space-x-3">
        <div
          class="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"
        ></div>
        <span class="text-gray-600">Loading part catalogs...</span>
      </div>
    </div>
  {/if}

  <!-- Error State -->
  {#if $error}
    <div class="bg-red-50 border border-red-200 rounded-lg p-6">
      <div class="flex items-center space-x-3">
        <div class="flex-shrink-0">
          <svg
            class="h-5 w-5 text-red-400"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fill-rule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clip-rule="evenodd"
            />
          </svg>
        </div>
        <div>
          <h3 class="text-sm font-medium text-red-800">
            Error loading part catalogs
          </h3>
          <p class="text-sm text-red-700 mt-1">{$error}</p>
        </div>
      </div>
    </div>
  {/if}

  <!-- Data Display -->
  {#if !$loading && !$error}
    <div
      class="bg-white shadow-sm border border-gray-200 rounded-lg overflow-hidden flex-1 flex flex-col"
    >
      <!-- Controls -->
      <div class="bg-gray-50 px-6 py-3 border-b border-gray-200">
        <div
          class="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-2 sm:space-y-0"
        >
          <div class="flex items-center space-x-4">
            <span class="text-sm font-medium text-gray-700">
              {$filteredCatalogs.reduce(
                (sum, catalog) => sum + catalog.parts.length,
                0
              )} Parts in {$filteredCatalogs.length} Systems
            </span>
          </div>
          <div class="flex items-center space-x-2">
            <!-- System Filter -->
            <select
              bind:value={$selectedSystemFilter}
              class="block rounded-md border-gray-300 text-sm focus:border-blue-500 focus:ring-blue-500"
            >
              <option value="">All Systems</option>
              {#each $systemTypes as type}
                <option value={type.value}>
                  {type.label}
                </option>
              {/each}
            </select>

            <!-- Search -->
            <div class="relative rounded-md shadow-sm max-w-xs">
              <input
                type="text"
                bind:value={$searchQuery}
                placeholder="Search parts..."
                class="block w-full rounded-md border-gray-300 pl-3 pr-10 focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
              />
              {#if $searchQuery}
                <button
                  class="absolute inset-y-0 right-0 flex items-center pr-3"
                  on:click={() => searchQuery.set("")}
                >
                  <svg
                    class="h-4 w-4 text-gray-400 hover:text-gray-500"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fill-rule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                      clip-rule="evenodd"
                    />
                  </svg>
                </button>
              {/if}
            </div>
          </div>
        </div>
      </div>

      <!-- Catalogs Table -->
      <div class="overflow-x-auto flex-1 overflow-y-auto">
        <table class="min-w-full table-fixed divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th
                class="w-0 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                <!-- Expand/Collapse column -->
              </th>
              <th
                class="w-1/3 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                System / Part
              </th>
              <th
                class="w-1/4 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                TC ID
              </th>
              <th
                class="w-32 px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                CSYS Status
              </th>
              <th
                class="w-24 px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                Fetch CSYS
              </th>
              <th
                class="w-32 px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            {#each $filteredCatalogs as catalog}
              <!-- System Header Row -->
              <tr
                class="hover:bg-gray-50 transition-colors cursor-pointer bg-blue-50"
                on:click={() => toggleSystem(catalog.systemType)}
              >
                <td class="pl-2 pr-1 py-4 whitespace-nowrap">
                  <div
                    class="flex items-center justify-center w-5 h-5 text-gray-400"
                  >
                    <svg
                      class="w-3 h-3 transform transition-transform duration-200 {$expandedSystems[
                        catalog.systemType
                      ]
                        ? 'rotate-90'
                        : ''}"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M9 5l7 7-7 7"
                      />
                    </svg>
                  </div>
                </td>
                <td class="px-4 py-4">
                  <div class="text-lg font-medium text-blue-900">
                    {getSystemDisplayName(catalog.systemType)}
                  </div>
                  <div class="text-sm text-blue-600">
                    {catalog.parts.length} parts
                  </div>
                </td>
                <td colspan="4" class="px-4 py-4 text-sm text-gray-500">
                  System Overview
                </td>
              </tr>

              <!-- Parts Rows -->
              {#if $expandedSystems[catalog.systemType]}
                {#each catalog.parts as part}
                  {@const tcId = getPartTcId(part)}
                  {@const csysStatus = getPartCsysStatus(part)}

                  <tr class="hover:bg-gray-50 transition-colors">
                    <td class="pl-2 pr-1 py-3 whitespace-nowrap">
                      <button
                        class="flex items-center justify-center w-5 h-5 text-gray-400 hover:text-gray-600"
                        on:click={() => togglePart(part.id)}
                      >
                        <svg
                          class="w-3 h-3 transform transition-transform duration-200 {$expandedParts[
                            part.id
                          ]
                            ? 'rotate-90'
                            : ''}"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M9 5l7 7-7 7"
                          />
                        </svg>
                      </button>
                    </td>
                    <td class="px-4 py-3">
                      <div class="text-md font-medium text-gray-900">
                        {part.name}
                      </div>
                    </td>
                    <td class="px-4 py-3">
                      {#if tcId}
                        <code
                          class="text-sm font-mono bg-gray-100 px-2 py-1 rounded"
                          >{tcId}</code
                        >
                      {:else}
                        <span class="text-sm text-gray-400">No TC ID</span>
                      {/if}
                    </td>
                    <td class="px-4 py-3 whitespace-nowrap text-center">
                      <span
                        class="inline-flex items-center px-3 py-1 rounded text-xs font-medium gap-1 border
                        {csysStatus.status === 'saved' ||
                        csysStatus.status === 'finalized'
                          ? 'bg-green-100 text-green-800 border-green-300'
                          : csysStatus.status === 'no-tc-id'
                            ? 'bg-gray-100 text-gray-800 border-gray-300'
                            : 'bg-red-100 text-red-800 border-red-300'}"
                      >
                        {csysStatus.label}
                      </span>
                    </td>
                    <td class="px-4 py-3 whitespace-nowrap text-center">
                      {#if tcId && csysStatus.status !== "finalized" && csysStatus.status !== "no-tc-id"}
                        <button
                          class="inline-flex items-center px-2.5 py-1.5 border border-gray-300 shadow-sm text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                          disabled={$fetchingPartCsys[part.id]}
                          on:click={() => handleFetchPartCsys(part)}
                        >
                          {#if $fetchingPartCsys[part.id]}
                            <svg
                              class="animate-spin -ml-1 mr-2 h-4 w-4 text-gray-700"
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                            >
                              <circle
                                class="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                stroke-width="4"
                              ></circle>
                              <path
                                class="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                              ></path>
                            </svg>
                            Processing...
                          {:else}
                            Fetch
                          {/if}
                        </button>
                      {:else}
                        <span class="text-xs text-gray-400">
                          {csysStatus.status === "finalized"
                            ? "Finalized"
                            : csysStatus.status === "no-tc-id"
                              ? "No TC ID"
                              : "N/A"}
                        </span>
                      {/if}
                    </td>
                    <td class="px-4 py-3 whitespace-nowrap text-center">
                      <div class="flex items-center justify-center gap-1">
                        <!-- Copy configuration -->
                        <button
                          class="p-1.5 text-gray-600 hover:text-gray-900 rounded focus:outline-none"
                          title="Copy configuration"
                          on:click={() => copyPartConfig(part)}
                        >
                          <svg
                            class="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="2"
                              d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"
                            />
                          </svg>
                        </button>

                        {#if part.source === "user" || part._dbRecord}
                          <!-- Edit button (database parts only) -->
                          <button
                            class="p-1.5 text-green-600 hover:text-green-800 rounded focus:outline-none"
                            title="Edit part"
                            on:click={() => handleEditPart(part)}
                          >
                            <svg
                              class="w-4 h-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                              />
                            </svg>
                          </button>

                          <!-- Delete button (database parts only) -->
                          <button
                            class="p-1.5 text-red-600 hover:text-red-800 rounded focus:outline-none"
                            title="Delete part"
                            on:click={() => handleDeletePart(part)}
                          >
                            <svg
                              class="w-4 h-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        {:else}
                          <!-- Duplicate button (hardcoded parts only) -->
                          <button
                            class="p-1.5 text-blue-600 hover:text-blue-800 rounded focus:outline-none"
                            title="Duplicate part"
                            on:click={() => duplicatePart(part)}
                          >
                            <svg
                              class="w-4 h-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                              />
                            </svg>
                          </button>
                        {/if}
                      </div>
                    </td>
                  </tr>

                  <!-- Expanded Part Details -->
                  {#if $expandedParts[part.id]}
                    <tr class="bg-gray-50">
                      <td colspan="6" class="px-6 py-4">
                        <div class="space-y-4">
                          <!-- Part Properties -->
                          <div class="bg-white rounded border p-3">
                            <h4 class="text-sm font-medium text-gray-900 mb-2">
                              Properties
                            </h4>
                            <div class="grid grid-cols-2 gap-4 text-sm">
                              <div>
                                <span class="font-medium text-gray-700"
                                  >Part Type:</span
                                >
                                <span class="text-gray-900"
                                  >{part.partType}</span
                                >
                              </div>
                              <div>
                                <span class="font-medium text-gray-700"
                                  >System:</span
                                >
                                <span class="text-gray-900"
                                  >{getSystemDisplayName(part.systemType)}</span
                                >
                              </div>
                              {#if part.properties.manufacturer}
                                <div>
                                  <span class="font-medium text-gray-700"
                                    >Manufacturer:</span
                                  >
                                  <span class="text-gray-900"
                                    >{part.properties.manufacturer}</span
                                  >
                                </div>
                              {/if}
                              {#if part.properties.modelNumber}
                                <div>
                                  <span class="font-medium text-gray-700"
                                    >Model:</span
                                  >
                                  <span class="text-gray-900"
                                    >{part.properties.modelNumber}</span
                                  >
                                </div>
                              {/if}
                            </div>

                            <!-- Specifications -->
                            {#if part.properties.specifications && Object.keys(part.properties.specifications).length > 0}
                              <div class="mt-3">
                                <span class="font-medium text-gray-700"
                                  >Specifications:</span
                                >
                                <div
                                  class="mt-1 grid grid-cols-2 gap-2 text-xs"
                                >
                                  {#each Object.entries(part.properties.specifications) as [key, value]}
                                    <div class="flex justify-between">
                                      <span class="text-gray-600">{key}:</span>
                                      <span class="text-gray-900">{value}</span>
                                    </div>
                                  {/each}
                                </div>
                              </div>
                            {/if}
                          </div>

                          <!-- Geometry & Constraints -->
                          <div class="bg-white rounded border p-3">
                            <h4 class="text-sm font-medium text-gray-900 mb-2">
                              Geometry & Constraints
                            </h4>
                            <div class="grid grid-cols-2 gap-4 text-sm">
                              <div>
                                <span class="font-medium text-gray-700"
                                  >Size:</span
                                >
                                <span class="text-gray-900">
                                  {part.geometry.baseSize.width} × {part
                                    .geometry.baseSize.height}
                                  {part.geometry.baseSize.depth
                                    ? ` × ${part.geometry.baseSize.depth}`
                                    : ""} mm
                                </span>
                              </div>
                              <div>
                                <span class="font-medium text-gray-700"
                                  >Snap to Grid:</span
                                >
                                <span class="text-gray-900"
                                  >{part.placementConstraints.snapToGrid}</span
                                >
                              </div>
                              <div>
                                <span class="font-medium text-gray-700"
                                  >Surfaces:</span
                                >
                                <span class="text-gray-900"
                                  >{part.placementConstraints.allowedSurfaces.join(
                                    ", "
                                  )}</span
                                >
                              </div>
                              {#if part.placementConstraints.minimumSpacing}
                                <div>
                                  <span class="font-medium text-gray-700"
                                    >Min Spacing:</span
                                  >
                                  <span class="text-gray-900"
                                    >{part.placementConstraints
                                      .minimumSpacing}mm</span
                                  >
                                </div>
                              {/if}
                            </div>
                          </div>

                          <!-- Connection Points -->
                          {#if part.connectionPoints.length > 0}
                            <div class="bg-white rounded border p-3">
                              <h4
                                class="text-sm font-medium text-gray-900 mb-2"
                              >
                                Connection Points
                              </h4>
                              <div class="space-y-2">
                                {#each part.connectionPoints as connection}
                                  <div
                                    class="flex items-center justify-between text-sm p-2 bg-gray-50 rounded"
                                  >
                                    <div>
                                      <span class="font-medium text-gray-900"
                                        >{connection.name}</span
                                      >
                                      <span class="text-xs text-gray-500 ml-2"
                                        >({connection.connectionType})</span
                                      >
                                      {#if connection.isRequired}
                                        <span
                                          class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800 ml-2"
                                        >
                                          Required
                                        </span>
                                      {/if}
                                    </div>
                                    <div class="text-xs text-gray-600">
                                      ({connection.position.x}, {connection
                                        .position.y})
                                    </div>
                                  </div>
                                {/each}
                              </div>
                            </div>
                          {/if}
                        </div>
                      </td>
                    </tr>
                  {/if}
                {/each}
              {/if}
            {/each}
          </tbody>
        </table>

        <!-- No Results Message -->
        {#if $filteredCatalogs.length === 0}
          <div class="text-center py-12">
            <p class="text-sm text-gray-500">
              {$searchQuery || $selectedSystemFilter
                ? "No parts match your filters."
                : "No part catalogs available."}
            </p>
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

<!-- Fetch CSYS Modal -->
<OperationModal
  show={$showFetchModal}
  title="Fetch CSYS"
  description="Review part before fetching CSYS data"
  confirmText="Fetch"
  cancelText="Cancel"
  loading={$fetchingPart ? $fetchingPartCsys[$fetchingPart] : false}
  items={$fetchModalItems}
  csysData={$csysData || []}
  showMissingCsysFilter={false}
  on:confirm={handleFetchConfirm}
  on:cancel={() => {
    showFetchModal.set(false);
    fetchingPart.set(null);
  }}
/>

<!-- New Part Form Modal -->
<PartForm
  bind:show={$showPartForm}
  editingPart={$editingPart}
  systemTypes={$systemTypes}
  on:saved={handlePartFormSaved}
  on:close={handlePartFormClose}
/>

<!-- Create/Edit Part Modal (placeholder - kept for backward compatibility) -->
{#if $showCreateModal}
  <div
    class="fixed inset-0 bg-black/30 flex items-center justify-center z-50"
    on:click={() => showCreateModal.set(false)}
  >
    <div
      class="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 overflow-hidden"
      on:click|stopPropagation
    >
      <div class="px-6 py-4 border-b border-gray-200">
        <h3 class="text-lg font-medium text-gray-900">
          {$editingPart ? "Edit Part" : "Create New Part"}
        </h3>
        <p class="mt-1 text-sm text-gray-600">
          Part catalog CRUD operations coming soon...
        </p>
      </div>
      <div class="px-6 py-4">
        <div class="bg-yellow-50 border border-yellow-200 rounded p-3">
          <p class="text-sm text-yellow-800">
            Part catalog editing functionality will be implemented in a future
            update. For now, you can copy existing configurations to clipboard
            and modify them manually.
          </p>
        </div>
      </div>
      <div
        class="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-end"
      >
        <button
          class="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700"
          on:click={() => {
            showCreateModal.set(false);
            editingPart.set(null);
          }}
        >
          Close
        </button>
      </div>
    </div>
  </div>
{/if}
