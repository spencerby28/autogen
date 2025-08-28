<script lang="ts">
  import { getProperAssemblyName } from "$lib/utils/configComparison";

  interface RecipeConfiguration {
    recipeName: string;
    recipe: any;
    configurations: Record<
      string,
      {
        templateProjectId: string;
        templateProjectName: string;
        projectId: string;
        runId: string;
        instances: any[];
        uniqueProperties: any;
      }[]
    >;
  }

  interface Props {
    configComparison: Record<string, RecipeConfiguration>;
    templateProjectConfigurations: any[];
  }

  let { configComparison, templateProjectConfigurations }: Props = $props();

  // Track expanded property rows
  let expandedProperties = $state<Set<string>>(new Set());

  function togglePropertyExpansion(configKey: string) {
    if (expandedProperties.has(configKey)) {
      expandedProperties.delete(configKey);
    } else {
      expandedProperties.add(configKey);
    }
    expandedProperties = new Set(expandedProperties); // Trigger reactivity
  }
</script>

{#if Object.keys(configComparison).length > 0}
  <div class="space-y-6">
    {#each Object.entries(configComparison) as [recipeName, recipeData]}
      <div
        class="bg-white shadow-sm border border-gray-200 rounded-lg overflow-hidden"
      >
        <!-- Recipe Header -->
        <div class="bg-gray-50 px-6 py-4 border-b border-gray-200">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-lg font-medium text-gray-900">
                {recipeName}
              </h3>
              <p class="text-sm text-gray-600 mt-1">
                {Object.keys(recipeData.configurations).length} unique configurations
                across {templateProjectConfigurations.filter((r) => !r.error)
                  .length} template projects
              </p>
            </div>
            {#if recipeData.recipe}
              <div class="bg-blue-50 border border-blue-200 rounded px-3 py-2">
                <p class="text-xs font-medium text-blue-700 mb-1">
                  Recipe Pattern
                </p>
                <p class="text-xs text-blue-600 font-mono">
                  {recipeData.recipe.comboPartPrefix || "No prefix defined"}
                </p>
              </div>
            {/if}
          </div>
        </div>

        <!-- Configurations Table -->
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th
                  class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Configuration
                </th>
                <th
                  class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Projects & Instances
                </th>
                <th
                  class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Properties
                </th>
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200">
              {#each Object.entries(recipeData.configurations) as [configKey, configInstances]}
                {@const totalInstances = configInstances.reduce(
                  (sum, ci) => sum + ci.instances.length,
                  0
                )}
                {@const isSharedConfig = configInstances.length > 1}
                {@const assemblyName = getProperAssemblyName(configInstances)}
                {@const isExpanded = expandedProperties.has(configKey)}
                {@const projectCounts = configInstances.reduce(
                  (acc: Record<string, number>, ci) => {
                    const projectId =
                      ci.projectId?.toUpperCase() || ci.templateProjectId;
                    const instanceCount = ci.instances.length;
                    acc[projectId] = (acc[projectId] || 0) + instanceCount;
                    return acc;
                  },
                  {}
                )}

                <tr class="hover:bg-gray-50">
                  <td class="px-6 py-4 whitespace-nowrap">
                    <div class="flex items-center gap-2">
                      {#if isSharedConfig}
                        <div
                          class="flex-shrink-0 w-2 h-2 bg-green-500 rounded-full"
                          title="Shared across multiple runs"
                        ></div>
                      {:else}
                        <div
                          class="flex-shrink-0 w-2 h-2 bg-gray-300 rounded-full"
                          title="Unique to one run"
                        ></div>
                      {/if}
                      <div>
                        <div class="text-sm font-medium text-gray-900">
                          {assemblyName}
                        </div>
                        {#if isSharedConfig}
                          <div class="text-xs text-green-600 font-medium">
                            Reusable Configuration
                          </div>
                        {:else}
                          <div class="text-xs text-gray-500">
                            Project-specific
                          </div>
                        {/if}
                      </div>
                    </div>
                  </td>
                  <td class="px-6 py-4 whitespace-nowrap">
                    <div class="flex flex-wrap gap-1">
                      {#each Object.entries(projectCounts) as [projectId, count]}
                        <span
                          class="inline-flex items-center px-2 py-1 rounded text-xs font-medium {isSharedConfig
                            ? 'bg-green-100 text-green-800'
                            : 'bg-blue-100 text-blue-800'}"
                        >
                          {count}x {projectId}
                        </span>
                      {/each}
                    </div>

                    <div class="text-xs text-gray-500 mt-1">
                      {totalInstances} total instance{totalInstances !== 1
                        ? "s"
                        : ""}
                      across {Object.keys(projectCounts).length} project{Object.keys(
                        projectCounts
                      ).length !== 1
                        ? "s"
                        : ""}
                    </div>
                  </td>
                  <td class="px-6 py-4">
                    <button
                      class="flex items-center gap-2 text-xs text-blue-600 hover:text-blue-800 focus:outline-none"
                      onclick={() => togglePropertyExpansion(configKey)}
                    >
                      <svg
                        class="w-3 h-3 transform transition-transform {isExpanded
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
                      {isExpanded ? "Hide" : "Show"} Properties
                    </button>
                  </td>
                </tr>

                <!-- Expanded Properties Row -->
                {#if isExpanded && configInstances[0]?.uniqueProperties}
                  <tr class="bg-gray-50">
                    <td colspan="4" class="px-6 py-4">
                      <div class="space-y-4">
                        <!-- Main Configuration Properties -->
                        {#if configInstances[0].uniqueProperties.properties && Object.keys(configInstances[0].uniqueProperties.properties).length > 0}
                          <div>
                            <h6 class="text-sm font-medium text-gray-700 mb-2">
                              Configuration Properties
                            </h6>
                            <div
                              class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3"
                            >
                              {#each Object.entries(configInstances[0].uniqueProperties.properties) as [key, value]}
                                <div class="bg-white border rounded-md p-2">
                                  <div
                                    class="text-xs font-medium text-gray-600"
                                  >
                                    {key}
                                  </div>
                                  <div class="text-sm text-gray-900 font-mono">
                                    {value}
                                  </div>
                                </div>
                              {/each}
                            </div>
                          </div>
                        {/if}

                        <!-- Child Components -->
                        {#if configInstances[0].uniqueProperties.children && configInstances[0].uniqueProperties.children.length > 0}
                          <div>
                            <h6 class="text-sm font-medium text-gray-700 mb-2">
                              Component Details
                            </h6>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {#each configInstances[0].uniqueProperties.children as child}
                                <div class="bg-white border rounded-md p-3">
                                  <div
                                    class="flex justify-between items-start mb-2"
                                  >
                                    <div
                                      class="text-sm font-medium text-gray-900"
                                    >
                                      {child.name}
                                    </div>
                                    <div
                                      class="text-xs text-gray-500 font-mono"
                                    >
                                      {child.itemId}
                                    </div>
                                  </div>
                                  <div class="text-xs text-gray-600 mb-2">
                                    {child.filename}
                                  </div>
                                  {#if child.properties && Object.keys(child.properties).length > 0}
                                    <div class="space-y-1">
                                      {#each Object.entries(child.properties) as [propKey, propValue]}
                                        <div
                                          class="flex justify-between text-xs"
                                        >
                                          <span class="text-gray-500"
                                            >{propKey}:</span
                                          >
                                          <span
                                            class="font-medium text-gray-700 font-mono"
                                            >{propValue}</span
                                          >
                                        </div>
                                      {/each}
                                    </div>
                                  {/if}
                                </div>
                              {/each}
                            </div>
                          </div>
                        {/if}

                        <!-- Configuration Key Debug -->
                        <div>
                          <h6 class="text-sm font-medium text-gray-700 mb-2">
                            Configuration Key
                          </h6>
                          <div class="bg-white border rounded-md p-2">
                            <div class="text-xs text-gray-600 mb-1">
                              Raw Configuration Key:
                            </div>
                            <div
                              class="text-xs font-mono text-gray-900 bg-gray-100 p-2 rounded"
                            >
                              {configKey}
                            </div>
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                {/if}
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    {/each}
  </div>
{/if}
