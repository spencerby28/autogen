<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import ProductGroupList from "./ProductGroupList.svelte";
  import ComboAssemblyActions from "./ComboAssemblyActions.svelte";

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
    runData,
    csysData,
    assembliesData,
  }: {
    combo: ComboAssembly;
    currentProject: any;
    runData: any;
    csysData: any[];
    assembliesData: any[];
  } = $props();

  const dispatch = createEventDispatcher();

  function handleToggleExpansion() {
    dispatch("toggleExpansion");
  }

  // Get assemblies for this combo
  const comboAssemblies = assembliesData.filter((assembly) => {
    // Check if assembly name matches our combo pattern
    if (assembly.name?.includes(combo.name)) {
      return true;
    }

    // Check if assembly.productGroup is an array and has matching product groups
    if (Array.isArray(assembly.productGroup)) {
      return assembly.productGroup.some((pg: string) =>
        combo.productGroups.some((cpg) => cpg.name === pg)
      );
    }

    // Check if assembly.productGroup is a string that matches any of our combo product groups
    if (typeof assembly.productGroup === "string") {
      return combo.productGroups.some(
        (cpg) => cpg.name === assembly.productGroup
      );
    }

    return false;
  });

  // Calculate stats
  const directUsageCount = combo.productGroups.filter(
    (pg) => pg.hasDirectUsage
  ).length;
  const totalProductGroups = combo.productGroups.length;
  const hasUsage = combo.totalUsage > 0;
  const canBuild = directUsageCount > 0;
</script>

<div
  class="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden"
>
  <!-- Combo Header -->
  <div
    class="p-6 cursor-pointer hover:bg-gray-50 transition-colors border-b border-gray-100"
    on:click={handleToggleExpansion}
    on:keydown={(e) => e.key === "Enter" && handleToggleExpansion()}
    role="button"
    tabindex="0"
  >
    <div class="flex items-center justify-between">
      <!-- Left: Combo Info -->
      <div class="flex items-center space-x-4">
        <!-- Expansion Arrow -->
        <svg
          class="w-5 h-5 text-gray-400 transition-transform duration-200 {combo.expanded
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

        <!-- Combo Name and Details -->
        <div>
          <h3 class="text-xl font-semibold text-gray-900 font-cover">
            {combo.name}
          </h3>
          <div class="flex items-center space-x-4 mt-1">
            <span class="text-sm text-gray-600">
              {totalProductGroups} product group{totalProductGroups !== 1
                ? "s"
                : ""}
            </span>
            {#if hasUsage}
              <span class="text-sm text-blue-600">
                {combo.totalUsage} parts used
              </span>
            {/if}
            {#if canBuild}
              <span
                class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800"
              >
                {directUsageCount} buildable
              </span>
            {:else}
              <span
                class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600"
              >
                No direct usage
              </span>
            {/if}
          </div>
        </div>
      </div>

      <!-- Right: Status and Actions -->
      <div class="flex items-center space-x-3">
        <!-- Assembly Status -->
        {#if comboAssemblies.length > 0}
          <div class="text-right">
            <div class="text-sm font-medium text-gray-900">
              {comboAssemblies.length} assembl{comboAssemblies.length !== 1
                ? "ies"
                : "y"}
            </div>
            <div class="text-xs text-gray-500">
              Latest: {new Date(
                comboAssemblies[0]?.createdAt
              ).toLocaleDateString()}
            </div>
          </div>
        {:else}
          <div class="text-right">
            <div class="text-sm text-gray-500">No assemblies</div>
          </div>
        {/if}

        <!-- Usage Indicator -->
        <div class="flex items-center">
          {#if hasUsage}
            <div
              class="w-3 h-3 bg-green-400 rounded-full"
              title="Has usage in current run"
            ></div>
          {:else}
            <div
              class="w-3 h-3 bg-gray-300 rounded-full"
              title="No usage in current run"
            ></div>
          {/if}
        </div>
      </div>
    </div>
  </div>

  <!-- Expanded Content -->
  {#if combo.expanded}
    <div class="border-t border-gray-100">
      <!-- Actions Bar -->
      <div class="px-6 py-4 bg-gray-50 border-b border-gray-100">
        <ComboAssemblyActions
          {combo}
          {currentProject}
          {canBuild}
          assemblies={comboAssemblies}
        />
      </div>

      <!-- Product Groups List -->
      <div class="p-6">
        <ProductGroupList
          productGroups={combo.productGroups}
          {currentProject}
          {runData}
          {csysData}
          comboKey={combo.key}
        />
      </div>

      <!-- Recent Assemblies -->
      {#if comboAssemblies.length > 0}
        <div class="px-6 pb-6">
          <h4 class="text-sm font-medium text-gray-900 mb-3">
            Recent Assemblies
          </h4>
          <div class="space-y-2">
            {#each comboAssemblies.slice(0, 3) as assembly}
              <div
                class="flex items-center justify-between p-3 bg-gray-50 rounded-md"
              >
                <div>
                  <div class="text-sm font-medium text-gray-900">
                    TC ID: {assembly.teamcenterID} Rev: {assembly.revision}
                  </div>
                  <div class="text-xs text-gray-500">
                    {new Date(assembly.createdAt).toLocaleString()}
                  </div>
                </div>
                <div class="flex items-center space-x-2">
                  <button
                    class="text-xs text-blue-600 hover:text-blue-800 underline"
                    on:click={() =>
                      navigator.clipboard.writeText(assembly.teamcenterID)}
                  >
                    Copy ID
                  </button>
                  <span class="text-gray-300">|</span>
                  <a
                    href="/viewer?runId={assembly.runId || 'latest'}"
                    class="text-xs text-blue-600 hover:text-blue-800 underline"
                    target="_blank"
                  >
                    View
                  </a>
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>
