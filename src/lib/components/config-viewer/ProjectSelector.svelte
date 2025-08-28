<script lang="ts">
  interface TemplateProject {
    id: string;
    name?: string;
    instanceName?: string;
    projectPlanId?: string;
  }

  interface Props {
    templateProjects: TemplateProject[];
    selectedTemplateProjectIds: string[];
    additionalRunIds: string[];
    selectedProjectPlan: string;
    availableProjectPlans: string[];
    loading: boolean;
    onSelectionChange: (selected: string[]) => void;
    onRunIdsChange: (runIds: string[]) => void;
    onProjectPlanChange: (planId: string) => void;
    onAnalyze: () => void;
    onClear: () => void;
    hasConfigurations: boolean;
  }

  let {
    templateProjects,
    selectedTemplateProjectIds,
    additionalRunIds,
    selectedProjectPlan,
    availableProjectPlans,
    loading,
    onSelectionChange,
    onRunIdsChange,
    onProjectPlanChange,
    onAnalyze,
    onClear,
    hasConfigurations,
  }: Props = $props();

  function handleKeyPress(event: KeyboardEvent) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      onAnalyze();
    }
  }

  function handleRunIdsChange(event: Event) {
    const target = event.target as HTMLTextAreaElement;
    const runIds = target.value
      .split(/[\n,]/)
      .map((id) => id.trim())
      .filter((id) => id.length > 0);
    onRunIdsChange(runIds);
  }

  function handleProjectPlanChange(event: Event) {
    const target = event.target as HTMLSelectElement;
    onProjectPlanChange(target.value);
  }
</script>

<svelte:window on:keydown={handleKeyPress} />

<div class="bg-gray-50 px-6 py-4 border border-gray-200 rounded-lg">
  <div class="space-y-4">
    <div>
      <label
        for="template-projects-selection"
        class="block text-sm font-medium text-gray-700 mb-2"
      >
        Select Template Projects to Compare
      </label>
      <div
        id="template-projects-selection"
        class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-64 overflow-y-auto border border-gray-300 rounded-lg p-4 bg-white"
      >
        {#each templateProjects as templateProject}
          <label
            class="flex items-center p-3 bg-gray-50 rounded-md hover:bg-gray-100 cursor-pointer"
          >
            <input
              type="checkbox"
              value={templateProject.id}
              bind:group={selectedTemplateProjectIds}
              onchange={() => onSelectionChange(selectedTemplateProjectIds)}
              class="mr-3 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
            />
            <div class="flex-1 min-w-0">
              <div class="text-sm font-medium text-gray-900 truncate">
                {templateProject.instanceName ||
                  templateProject.name ||
                  templateProject.id}
              </div>

              {#if templateProject.projectPlanId}
                <div class="text-xs text-green-600 mt-1">
                  Plan: {templateProject.projectPlanId}
                </div>
              {:else}
                <div class="text-xs text-red-500 mt-1">No plan assigned</div>
              {/if}
            </div>
          </label>
        {/each}
        {#if templateProjects.length === 0}
          <p
            class="text-gray-500 text-sm italic col-span-full text-center py-4"
          >
            Loading template projects...
          </p>
        {/if}
      </div>
      <!-- <p class="mt-1 text-xs text-gray-500">
        Press Ctrl+Enter or Cmd+Enter to fetch configurations
      </p> -->
    </div>

    <!-- Additional Run IDs -->
    <!-- <div>
      <label
        for="additional-run-ids"
        class="block text-sm font-medium text-gray-700 mb-2"
      >
        Additional Run IDs (Optional)
      </label>
      <textarea
        id="additional-run-ids"
        value={additionalRunIds.join("\n")}
        oninput={handleRunIdsChange}
        placeholder="Enter run IDs, one per line or comma-separated"
        rows="3"
        class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 text-sm"
      ></textarea>
      <p class="mt-1 text-xs text-gray-500">
        Enter additional run IDs to include in the analysis (one per line or
        comma-separated)
      </p>
    </div> -->

    <!-- Project Plan Selection -->
    <!-- <div>
      <label
        for="project-plan-selector"
        class="block text-sm font-medium text-gray-700 mb-2"
      >
        Override Project Plan (Optional)
      </label>
      <select
        id="project-plan-selector"
        value={selectedProjectPlan}
        onchange={handleProjectPlanChange}
        class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 text-sm"
      >
        <option value="">Use default project plans</option>
        {#each availableProjectPlans as planId}
          <option value={planId}>{planId}</option>
        {/each}
      </select>
      <p class="mt-1 text-xs text-gray-500">
        Select a specific project plan to override individual project settings
      </p>
    </div> -->

    <div class="flex gap-3 justify-end">
      <button
        onclick={onAnalyze}
        disabled={loading ||
          (selectedTemplateProjectIds.length === 0 &&
            additionalRunIds.length === 0)}
        class="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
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
          Analyzing...
        {:else}
          Analyze Template Projects
        {/if}
      </button>

      {#if hasConfigurations}
        <button
          onclick={onClear}
          class="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
        >
          Clear
        </button>
      {/if}
    </div>
  </div>
</div>
