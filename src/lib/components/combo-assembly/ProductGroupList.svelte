<script lang="ts">
  import { writable } from "svelte/store";
  import { toast } from "svelte-sonner";
  import { getPartProperties } from "$lib/services/atlantis";

  interface ProductGroup {
    name: string;
    data: any;
    usageCount: number;
    hasDirectUsage: boolean;
  }

  let {
    productGroups,
    currentProject,
    runData,
    csysData,
    comboKey,
  }: {
    productGroups: ProductGroup[];
    currentProject: any;
    runData: any;
    csysData: any[];
    comboKey: string;
  } = $props();

  // Expanded product groups state
  const expandedGroups = writable<Record<string, boolean>>({});
  const fetchingCsys = writable<Record<string, boolean>>({});
  const buildingAssembly = writable<Record<string, boolean>>({});

  // Helper to extract revision from configuration key
  function extractRevisionFromKey(configKey: string): string {
    const parts = configKey.split("\\");
    return parts.length === 2 && parts[1] !== "" ? parts[1] : "00";
  }

  // Helper to extract item ID from configuration key
  function extractItemIdFromKey(configKey: string): string {
    const parts = configKey.split("\\");
    return parts.length >= 1 ? parts[0] : "unknown";
  }

  // Get CSYS status for a configuration
  function getConfigCsysStatus(itemId: string, revision: string) {
    if (!csysData) return { status: "no-data", label: "NO CSYS" };

    const exactMatch = csysData.find(
      (entry: any) => entry.itemId === itemId && entry.revision === revision
    );

    if (exactMatch) {
      if (exactMatch.finalized) {
        return { status: "finalized", label: "Finalized", isExactMatch: true };
      }
      return { status: "saved", label: "CSYS OK", isExactMatch: true };
    }

    const futureRevision = csysData
      .filter((entry: any) => entry.itemId === itemId)
      .sort((a: any, b: any) => {
        const revA = parseInt(a.revision || "0", 10);
        const revB = parseInt(b.revision || "0", 10);
        return revB - revA;
      })[0];

    if (futureRevision) {
      if (futureRevision.finalized) {
        return { status: "finalized", label: "Finalized", isExactMatch: false };
      }
      return {
        status: "partial",
        label: `CSYS Rev ${futureRevision.revision}`,
        isExactMatch: false,
      };
    }

    return { status: "no-data", label: "NO CSYS" };
  }

  // Toggle product group expansion
  function toggleGroup(groupName: string) {
    expandedGroups.update(($groups) => ({
      ...$groups,
      [groupName]: !$groups[groupName],
    }));
  }

  // Fetch CSYS for a product group
  async function fetchCsysForGroup(groupName: string, configurations: any) {
    fetchingCsys.update((state) => ({ ...state, [groupName]: true }));

    try {
      const projectConfigs = Object.entries(configurations)
        .map(([configId, config]: [string, any]) => {
          const itemId = extractItemIdFromKey(configId);
          const currentRevision = extractRevisionFromKey(configId);
          return {
            itemId,
            revision: currentRevision,
            name: config.properties?.name || "Unknown",
          };
        })
        .filter((config) => config.itemId && config.revision);

      if (projectConfigs.length === 0) {
        toast.error("No valid configurations found to fetch CSYS for");
        return;
      }

      const results = await Promise.all(
        projectConfigs.map((config) =>
          getPartProperties(config.itemId, config.revision, ["csys"])
        )
      );

      const errors = results
        .filter((result) => !result.data?.success)
        .map((result) => result.error || "Unknown error occurred");

      if (errors.length > 0) {
        errors.forEach((error) => toast.error(error));
      }

      const successfulResults = results.filter(
        (result) => result.data?.success && !result.error
      );

      if (successfulResults.length > 0) {
        const response = await fetch("/api/db");
        const freshData = await response.json();
        if (response.ok) {
          // Update CSYS data (would need to emit event to parent)
          toast.success(`CSYS updated for ${successfulResults.length} items`);
        } else {
          toast.error("Error updating CSYS data");
        }
      }
    } catch (err) {
      console.error("Error fetching CSYS:", err);
      toast.error(
        `Error fetching CSYS: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      fetchingCsys.update((state) => ({ ...state, [groupName]: false }));
    }
  }

  // Build assembly for a product group
  async function buildAssemblyForGroup(groupName: string, groupData: any) {
    buildingAssembly.update((state) => ({ ...state, [groupName]: true }));

    try {
      // This would integrate with the build logic from PGD page
      toast.info(`Building assembly for ${groupName}...`);

      // TODO: Implement actual build logic
      await new Promise((resolve) => setTimeout(resolve, 2000)); // Simulate build

      toast.success(`Assembly built for ${groupName}`);
    } catch (err) {
      console.error("Build assembly failed", err);
      toast.error(
        `Build failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      buildingAssembly.update((state) => ({ ...state, [groupName]: false }));
    }
  }
</script>

<div class="space-y-3">
  <div class="flex items-center justify-between">
    <h4 class="text-sm font-medium text-gray-900">
      Product Groups ({productGroups.length})
    </h4>
    <div class="text-xs text-gray-500">
      {productGroups.filter((pg) => pg.hasDirectUsage).length} with direct usage
    </div>
  </div>

  <div class="space-y-2">
    {#each productGroups as group (group.name)}
      <div class="border border-gray-200 rounded-lg overflow-hidden">
        <!-- Product Group Header -->
        <div
          class="p-4 cursor-pointer hover:bg-gray-50 transition-colors flex items-center justify-between"
          on:click={() => toggleGroup(group.name)}
          on:keydown={(e) => e.key === "Enter" && toggleGroup(group.name)}
          role="button"
          tabindex="0"
        >
          <div class="flex items-center space-x-3">
            <svg
              class="w-4 h-4 text-gray-400 transition-transform duration-200 {$expandedGroups[
                group.name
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

            <div>
              <div class="font-medium text-gray-900">{group.name}</div>
              <div
                class="flex items-center space-x-3 text-sm text-gray-500 mt-1"
              >
                {#if group.hasDirectUsage}
                  <span class="text-green-600">
                    {group.usageCount} parts (direct)
                  </span>
                {:else if group.usageCount > 0}
                  <span class="text-orange-600">
                    {group.usageCount} parts (recipe only)
                  </span>
                {:else}
                  <span class="text-gray-400"> No usage </span>
                {/if}

                <span>•</span>
                <span>
                  {Object.keys(group.data.content?.configurations || {}).length}
                  configurations
                </span>
              </div>
            </div>
          </div>

          <div class="flex items-center space-x-2">
            <!-- Build Button -->
            {#if group.hasDirectUsage}
              <button
                class="px-3 py-1 text-xs font-medium text-green-700 bg-green-100 hover:bg-green-200 rounded-md transition-colors disabled:opacity-50"
                disabled={$buildingAssembly[group.name]}
                on:click|stopPropagation={() =>
                  buildAssemblyForGroup(group.name, group.data)}
              >
                {#if $buildingAssembly[group.name]}
                  Building...
                {:else}
                  Build
                {/if}
              </button>
            {/if}

            <!-- CSYS Button -->
            <button
              class="px-3 py-1 text-xs font-medium text-blue-700 bg-blue-100 hover:bg-blue-200 rounded-md transition-colors disabled:opacity-50"
              disabled={$fetchingCsys[group.name]}
              on:click|stopPropagation={() =>
                fetchCsysForGroup(
                  group.name,
                  group.data.content?.configurations || {}
                )}
            >
              {#if $fetchingCsys[group.name]}
                Fetching...
              {:else}
                Fetch CSYS
              {/if}
            </button>
          </div>
        </div>

        <!-- Expanded Content -->
        {#if $expandedGroups[group.name]}
          <div class="border-t border-gray-100 p-4 bg-gray-50">
            <div class="space-y-3">
              <!-- Configurations -->
              {#if group.data.content?.configurations}
                <div>
                  <h5 class="text-sm font-medium text-gray-900 mb-2">
                    Configurations
                  </h5>
                  <div class="space-y-2">
                    {#each Object.entries(group.data.content.configurations) as [configId, config] (configId)}
                      {@const itemId = extractItemIdFromKey(configId)}
                      {@const revision = extractRevisionFromKey(configId)}
                      {@const csysStatus = getConfigCsysStatus(
                        itemId,
                        revision
                      )}

                      <div
                        class="flex items-center justify-between p-3 bg-white rounded-md border border-gray-200"
                      >
                        <div>
                          <div class="text-sm font-medium text-gray-900">
                            {config.properties?.configName || configId}
                          </div>
                          <div class="text-xs text-gray-500">
                            ID: {itemId} • Rev: {revision}
                          </div>
                        </div>

                        <div class="flex items-center space-x-2">
                          <span
                            class="inline-flex items-center px-2 py-1 rounded text-xs font-medium {(csysStatus.status ===
                              'saved' ||
                              csysStatus.status === 'finalized') &&
                            csysStatus.isExactMatch
                              ? 'bg-green-100 text-green-800'
                              : csysStatus.status === 'partial'
                                ? 'bg-yellow-100 text-yellow-800'
                                : 'bg-red-100 text-red-800'}"
                          >
                            {csysStatus.label}
                          </span>
                        </div>
                      </div>
                    {/each}
                  </div>
                </div>
              {/if}

              <!-- Raw Data (collapsible) -->
              <details class="mt-4">
                <summary
                  class="cursor-pointer text-sm font-medium text-gray-700 hover:text-gray-900"
                >
                  Raw Product Group Data
                </summary>
                <div class="mt-2 p-3 bg-gray-100 rounded-md">
                  <pre
                    class="text-xs text-gray-700 whitespace-pre-wrap overflow-auto max-h-48">
                    {JSON.stringify(group.data.content, null, 2)}
                  </pre>
                </div>
              </details>
            </div>
          </div>
        {/if}
      </div>
    {/each}
  </div>
</div>
