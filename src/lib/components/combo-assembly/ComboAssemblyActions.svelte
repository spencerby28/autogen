<script lang="ts">
  import { toast } from "svelte-sonner";

  interface ComboAssembly {
    key: string;
    name: string;
    productGroups: Array<{
      name: string;
      data: any;
      usageCount: number;
      hasDirectUsage: boolean;
    }>;
    totalUsage: number;
    expanded: boolean;
  }

  let {
    combo,
    currentProject,
    canBuild,
    assemblies,
  }: {
    combo: ComboAssembly;
    currentProject: any;
    canBuild: boolean;
    assemblies: any[];
  } = $props();

  let building = $state(false);
  let fetchingAllCsys = $state(false);

  // Build entire combo assembly
  async function buildComboAssembly() {
    if (!canBuild) {
      toast.error("No product groups with direct usage found");
      return;
    }

    building = true;
    try {
      toast.info(`Building combo assembly: ${combo.name}`);

      // TODO: Implement actual combo assembly build logic
      // This would need to:
      // 1. Collect all product groups with direct usage
      // 2. Build individual assemblies for each
      // 3. Create the combo assembly containing all sub-assemblies

      await new Promise((resolve) => setTimeout(resolve, 3000)); // Simulate build

      toast.success(`Combo assembly built: ${combo.name}`);
    } catch (err) {
      console.error("Build combo assembly failed", err);
      toast.error(
        `Build failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      building = false;
    }
  }

  // Fetch CSYS for all product groups in this combo
  async function fetchAllCsys() {
    fetchingAllCsys = true;
    try {
      toast.info(`Fetching CSYS for all product groups in ${combo.name}`);

      // TODO: Implement batch CSYS fetch
      // This would fetch CSYS for all configurations across all product groups

      await new Promise((resolve) => setTimeout(resolve, 2000)); // Simulate fetch

      toast.success(`CSYS fetched for all product groups in ${combo.name}`);
    } catch (err) {
      console.error("Fetch all CSYS failed", err);
      toast.error(
        `CSYS fetch failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      fetchingAllCsys = false;
    }
  }

  // View combo in viewer
  function viewInViewer() {
    if (currentProject?.projectId) {
      const url = `/viewer?project=${currentProject.projectId}&combo=${combo.key}`;
      window.open(url, "_blank");
    } else {
      toast.error("No project selected");
    }
  }

  // Navigate back to PGD view filtered by this combo
  function viewInPGD() {
    if (currentProject?.projectId) {
      const url = `/pgd?project=${currentProject.projectId}&combo=${combo.key}`;
      window.location.href = url;
    } else {
      toast.error("No project selected");
    }
  }

  // Copy combo statistics
  function copyStatistics() {
    const stats = {
      comboAssembly: combo.name,
      key: combo.key,
      totalProductGroups: combo.productGroups.length,
      productGroupsWithDirectUsage: combo.productGroups.filter(
        (pg) => pg.hasDirectUsage
      ).length,
      totalUsage: combo.totalUsage,
      assemblies: assemblies.length,
      projectId: currentProject?.projectId,
    };

    navigator.clipboard.writeText(JSON.stringify(stats, null, 2));
    toast.success("Statistics copied to clipboard");
  }
</script>

<div class="flex flex-wrap items-center justify-between gap-3">
  <!-- Left: Primary Actions -->
  <div class="flex items-center space-x-3">
    <!-- Build Combo Assembly -->
    <button
      class="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      disabled={!canBuild || building}
      on:click={buildComboAssembly}
    >
      {#if building}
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
        Building...
      {:else}
        Build Combo Assembly
      {/if}
    </button>

    <!-- Fetch All CSYS -->
    <button
      class="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      disabled={fetchingAllCsys}
      on:click={fetchAllCsys}
    >
      {#if fetchingAllCsys}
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
        Fetching...
      {:else}
        Fetch All CSYS
      {/if}
    </button>
  </div>

  <!-- Right: Secondary Actions -->
  <div class="flex items-center space-x-2">
    <!-- View in Viewer -->
    <button
      class="inline-flex items-center px-3 py-1 border border-gray-300 text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
      on:click={viewInViewer}
      title="View in 3D Viewer"
    >
      <svg
        class="w-4 h-4 mr-1"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
        />
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
        />
      </svg>
      Viewer
    </button>

    <!-- View in PGD -->
    <button
      class="inline-flex items-center px-3 py-1 border border-gray-300 text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
      on:click={viewInPGD}
      title="View in PGD (Product Group Detail)"
    >
      <svg
        class="w-4 h-4 mr-1"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
        />
      </svg>
      PGD
    </button>

    <!-- Copy Statistics -->
    <button
      class="inline-flex items-center px-3 py-1 border border-gray-300 text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
      on:click={copyStatistics}
      title="Copy combo statistics to clipboard"
    >
      <svg
        class="w-4 h-4 mr-1"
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
      Copy
    </button>
  </div>
</div>

<!-- Build Status Indicators -->
{#if !canBuild}
  <div class="mt-3 p-3 bg-orange-50 border border-orange-200 rounded-md">
    <div class="flex">
      <div class="flex-shrink-0">
        <svg
          class="h-5 w-5 text-orange-400"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fill-rule="evenodd"
            d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
            clip-rule="evenodd"
          />
        </svg>
      </div>
      <div class="ml-3">
        <h3 class="text-sm font-medium text-orange-800">No Direct Usage</h3>
        <div class="mt-2 text-sm text-orange-700">
          <p>
            This combo assembly has no product groups with direct usage in the
            current run. Only product groups used in part recipes. Building
            individual assemblies is not available.
          </p>
        </div>
      </div>
    </div>
  </div>
{/if}

<!-- Assembly Information -->
{#if assemblies.length > 0}
  <div class="mt-3 p-3 bg-green-50 border border-green-200 rounded-md">
    <div class="flex">
      <div class="flex-shrink-0">
        <svg
          class="h-5 w-5 text-green-400"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fill-rule="evenodd"
            d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
            clip-rule="evenodd"
          />
        </svg>
      </div>
      <div class="ml-3">
        <h3 class="text-sm font-medium text-green-800">Existing Assemblies</h3>
        <div class="mt-2 text-sm text-green-700">
          <p>
            {assemblies.length} assembl{assemblies.length !== 1 ? "ies" : "y"} found
            for this combo. Latest: {assemblies[0]?.teamcenterID ||
              "Unknown ID"}
          </p>
        </div>
      </div>
    </div>
  </div>
{/if}
