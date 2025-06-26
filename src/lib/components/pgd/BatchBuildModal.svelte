<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import { onMount } from "svelte";

  // Props
  export let show = false;
  export let productGroups: string[] = []; // list of filenames
  export let loading = false;
  export let configUsageCounts: Record<string, any> = {}; // Pass from parent
  export let csysData: any[] = []; // Pass from parent
  export let productGroupsData: any = null; // Pass full product groups data
  export let usageCounts: Record<string, any> = {}; // Pass usage counts by filename
  export let projectNumber: string = ""; // Project number (e.g. CS448)

  const dispatch = createEventDispatcher<{
    confirm: {
      productGroups: string[];
      manualParts: { itemId: string; revision: string }[];
      notes: string;
      assemblyName: string;
    };
    cancel: void;
  }>();

  // Hardcoded filenames to exclude
  const EXCLUDED_FILENAMES = [
    "",
    // "Fenestration Exterior Fixed Casing Assembly",
    // "Exterior Fenestration Sliding Casing Assembly",
    // "Closet Door Assembly",
    // "Exterior Fenestration Shades (Non-Awning)",
    // "Insulated Glass Unit (IGU)",
    // "Exterior Fenestration Swing Casing Assembly",
    // "IGU Frame",
    // "Fenestration Exterior Swing Slab Assembly",
    // "Fenestration Header Assembly",
    // "Column Outside Assembly",
    // "Column Inline Assembly",
    // "Column Inside Assembly",
    // "Column Inside Assembly",
    // "IGU Frame Assembly",
  ];

  // State
  let selectedGroups: Set<string> = new Set();
  let manualParts: { itemId: string; revision: string }[] = [];
  let notes: string = "";
  let assemblyName: string = `COVER UNIT COMBO ASM, ${projectNumber}`;
  let searchQuery: string = "";
  let existingComboAssemblies: any[] = []; // Track existing combo assemblies for this project

  // Derived state for filtered and validated product groups
  $: validProductGroups = productGroups.filter((pg) => {
    // First check if the filename is in the excluded list
    if (EXCLUDED_FILENAMES.includes(pg)) return false;

    // Then check if this product group has any CS448 usage
    return usageCounts[pg] && usageCounts[pg].total > 0;
  });

  $: filteredGroups = validProductGroups.filter((pg) =>
    pg.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Helper to check if a product group has CSYS data
  function hasCsysData(productGroup: string): boolean {
    if (!productGroupsData?.datatypes?.productGroup?.[productGroup])
      return false;

    const pgData = productGroupsData.datatypes.productGroup[productGroup];
    const configurations = pgData.content?.configurations || {};

    // Check if any CS448-used configuration has CSYS data
    return Object.entries(configurations).some(([configId, _]) => {
      if (!configUsageCounts[configId]) return false; // Not used in CS448

      const itemId = configId.split("\\")[0];
      // Check if this itemId exists in CSYS data
      return csysData.some((entry: any) => entry.itemId === itemId);
    });
  }

  function getMissingCsysInfo(productGroup: string): string {
    if (!productGroupsData?.datatypes?.productGroup?.[productGroup]) return "";

    const pgData = productGroupsData.datatypes.productGroup[productGroup];
    const configurations = pgData.content?.configurations || {};

    const missingItems: string[] = [];
    Object.entries(configurations).forEach(([configId, _]) => {
      if (!configUsageCounts[configId]) return; // Not used in CS448

      const itemId = configId.split("\\")[0];
      const hasCsys = csysData.some((entry: any) => entry.itemId === itemId);
      if (!hasCsys) {
        missingItems.push(itemId);
      }
    });

    if (missingItems.length > 0) {
      return `Missing: ${missingItems.slice(0, 3).join(", ")}${missingItems.length > 3 ? "..." : ""}`;
    }
    return "";
  }

  onMount(() => {
    // Only select groups that have both configs and CSYS and are buildable
    selectedGroups = new Set(
      validProductGroups.filter(
        (pg) => hasCsysData(pg) && isProductGroupBuildable(pg)
      )
    );
  });

  // Fetch existing combo assemblies when modal opens
  $: if (show) {
    fetchExistingComboAssemblies();
  }

  // Helpers
  function toggleGroup(name: string) {
    if (selectedGroups.has(name)) selectedGroups.delete(name);
    else selectedGroups.add(name);
    selectedGroups = selectedGroups; // Trigger reactivity
  }

  function selectAll() {
    selectedGroups = new Set(
      filteredGroups.filter(
        (pg) => hasCsysData(pg) && isProductGroupBuildable(pg)
      )
    );
  }

  function unselectAll() {
    selectedGroups.clear();
    selectedGroups = selectedGroups; // Trigger reactivity
  }

  function addManualPart() {
    manualParts = [...manualParts, { itemId: "", revision: "00" }];
  }

  function removeManualPart(idx: number) {
    manualParts = manualParts.filter((_, i) => i !== idx);
  }

  function validRevision(rev: string) {
    return /^\d{2}$/.test(rev);
  }

  // Add new helper to check if a product group is buildable
  function isProductGroupBuildable(pg: string): boolean {
    // Check if the product group has any direct usage (not just in recipes)
    return usageCounts[pg]?.direct > 0;
  }

  function handleConfirm() {
    // Basic validation
    const invalidManual = manualParts.some(
      (p) => !p.itemId || !validRevision(p.revision)
    );
    if (invalidManual) {
      alert(
        "Please ensure all manual TC IDs have a revision in the form 00, 01, ..."
      );
      return;
    }

    // Filter out non-buildable product groups
    const buildableGroups = Array.from(selectedGroups).filter(
      isProductGroupBuildable
    );

    // Check if we have anything to build
    if (buildableGroups.length === 0 && manualParts.length === 0) {
      alert(
        "Select at least one buildable product group or add manual TC IDs."
      );
      return;
    }

    dispatch("confirm", {
      productGroups: buildableGroups,
      manualParts,
      notes,
      assemblyName,
    });
  }

  function handleCancel() {
    dispatch("cancel");
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === "Enter" && filteredGroups.length === 1) {
      toggleGroup(filteredGroups[0]);
    }
  }

  // Function to fetch existing combo assemblies for this project
  async function fetchExistingComboAssemblies() {
    try {
      // Use the projectId query parameter to filter on the server side
      const response = await fetch(
        `/api/db/assemblies?projectId=${projectNumber}`
      );
      const data = await response.json();

      // Filter for combo assemblies
      existingComboAssemblies = data.filter(
        (assembly: any) => assembly.data?.isCombo === true
      );

      console.log(
        `Found ${existingComboAssemblies.length} existing combo assemblies for project ${projectNumber}`
      );

      // Pre-populate manual parts with existing combo assemblies
      if (existingComboAssemblies.length > 0) {
        manualParts = existingComboAssemblies.map((assembly) => ({
          itemId: assembly.teamcenterID,
          revision: assembly.revision || "00",
        }));
      }
    } catch (err) {
      console.error("Failed to fetch existing combo assemblies:", err);
    }
  }
</script>

{#if show}
  <div
    class="modal-backdrop fixed inset-0 bg-black/30 flex items-center justify-center z-50"
    on:click={() => handleCancel()}
  >
    <div
      class="bg-white rounded-lg shadow-xl w-full max-w-3xl mx-4 overflow-hidden"
      on:click|stopPropagation
    >
      <div
        class="px-6 py-4 border-b border-gray-200 flex justify-between items-center"
      >
        <h3 class="text-lg font-medium text-gray-900">Batch Build Assembly</h3>
        <button
          class="text-gray-500 hover:text-gray-700"
          on:click={handleCancel}
        >
          ✕
        </button>
      </div>

      <div class="px-6 py-4 space-y-6 max-h-[70vh] overflow-y-auto">
        <!-- Assembly Name -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">
            Assembly Name
          </label>
          <input
            type="text"
            bind:value={assemblyName}
            class="w-full border rounded px-3 py-2 text-sm"
          />
        </div>

        <!-- Product Group selection -->
        <div>
          <div class="flex justify-between items-center mb-2">
            <label class="text-sm font-medium text-gray-700">
              Product Groups ({selectedGroups.size}/{filteredGroups.length} of {validProductGroups.length}
              valid)
            </label>
            <div class="space-x-2 text-xs">
              <button
                class="px-2 py-1 bg-gray-100 rounded hover:bg-gray-200"
                on:click={selectAll}
              >
                Select All
              </button>
              <button
                class="px-2 py-1 bg-gray-100 rounded hover:bg-gray-200"
                on:click={unselectAll}
              >
                Unselect All
              </button>
            </div>
          </div>

          <!-- Search input -->
          <div class="mb-2">
            <input
              type="text"
              bind:value={searchQuery}
              on:keydown={handleKeydown}
              placeholder="Filter product groups..."
              class="w-full border rounded px-3 py-2 text-sm"
            />
          </div>

          <div class="border rounded p-2 max-h-48 overflow-y-auto bg-gray-50">
            {#if filteredGroups.length === 0}
              <div class="text-sm text-gray-500 text-center py-4">
                {#if searchQuery}
                  No product groups match your search
                {:else}
                  No valid product groups with configurations and CSYS data
                {/if}
              </div>
            {:else}
              {#each filteredGroups as pg}
                {@const hasCsys = hasCsysData(pg)}
                {@const missingInfo = getMissingCsysInfo(pg)}
                {@const isBuildable = isProductGroupBuildable(pg)}
                <label
                  class="flex items-center space-x-2 text-sm py-1 {!hasCsys ||
                  !isBuildable
                    ? 'opacity-50'
                    : ''}"
                >
                  <input
                    type="checkbox"
                    checked={selectedGroups.has(pg)}
                    on:change={() => toggleGroup(pg)}
                    disabled={!hasCsys || !isBuildable}
                  />
                  <span class="flex-1">{pg}</span>
                  {#if !isBuildable}
                    <span class="text-xs text-orange-600"
                      >Not a Standalone Product Group</span
                    >
                  {/if}
                  {#if !hasCsys}
                    <span class="text-xs text-red-600">Missing CSYS</span>
                  {/if}
                  {#if missingInfo}
                    <span class="text-xs text-yellow-600">{missingInfo}</span>
                  {/if}
                </label>
              {/each}
            {/if}
          </div>

          {#if validProductGroups.length < productGroups.length}
            <div class="text-xs text-gray-500 mt-1">
              {productGroups.length - validProductGroups.length} product groups hidden
              (no CS448 configurations)
            </div>
          {/if}
        </div>

        <!-- Manual TC IDs -->
        <div>
          <div class="flex items-center justify-between mb-2">
            <label class="text-sm font-medium text-gray-700">
              Manual TC IDs
            </label>
            {#if existingComboAssemblies.length > 0}
              <span
                class="text-xs text-green-600 bg-green-50 px-2 py-1 rounded"
              >
                Auto-populated {existingComboAssemblies.length} existing combo{existingComboAssemblies.length >
                1
                  ? "s"
                  : ""}
              </span>
            {/if}
          </div>
          <div class="space-y-2">
            {#each manualParts as part, i}
              {@const isExisting = i < existingComboAssemblies.length}
              {@const existingAssembly = isExisting
                ? existingComboAssemblies[i]
                : null}
              <div class="space-y-1">
                {#if isExisting && existingAssembly && existingAssembly.data?.assemblyName}
                  <div
                    class="text-xs font-semibold uppercase text-gray-600 ml-1"
                  >
                    {existingAssembly.data.assemblyName}
                  </div>
                {:else}
                  <!-- Empty space to maintain consistent layout -->
                  <div class="text-xs">&nbsp;</div>
                {/if}
                <div class="flex space-x-2 items-center">
                  <input
                    type="text"
                    placeholder="Item ID"
                    bind:value={manualParts[i].itemId}
                    class="flex-1 border rounded px-2 py-1 text-sm {isExisting
                      ? 'bg-green-50'
                      : ''}"
                  />
                  <input
                    type="text"
                    placeholder="00"
                    bind:value={manualParts[i].revision}
                    class="w-16 border rounded px-2 py-1 text-sm {isExisting
                      ? 'bg-green-50'
                      : ''}"
                    maxlength="2"
                  />
                  <button
                    class="text-red-600 text-xs hover:underline"
                    on:click={() => removeManualPart(i)}
                  >
                    ✕
                  </button>
                </div>
              </div>
            {/each}
            <button
              class="px-2 py-1 bg-gray-100 rounded hover:bg-gray-200 text-xs"
              on:click={addManualPart}
            >
              + Add TC ID
            </button>
          </div>
          {#if existingComboAssemblies.length > 0}
            <div class="text-xs text-gray-500 mt-2 italic">
              Note: Pre-populated with existing combo assemblies from project {projectNumber}.
              These may include recipe-specific combo assemblies you've already
              built.
            </div>
          {/if}
        </div>

        <!-- Notes -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1"
            >Notes</label
          >
          <textarea
            rows="3"
            bind:value={notes}
            class="w-full border rounded px-3 py-2 text-sm"
          ></textarea>
        </div>
      </div>

      <!-- Footer -->
      <div
        class="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-end space-x-3"
      >
        <button
          on:click={handleCancel}
          class="px-4 py-2 text-sm bg-white border rounded hover:bg-gray-50"
          disabled={loading}
        >
          Cancel
        </button>
        <button
          on:click={handleConfirm}
          class="px-4 py-2 text-sm text-white bg-blue-600 rounded hover:bg-blue-700 disabled:opacity-50 flex items-center"
          disabled={loading}
        >
          {#if loading}
            <svg
              class="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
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
            Build
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .modal-backdrop {
    backdrop-filter: blur(4px);
  }
</style>
