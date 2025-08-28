<script lang="ts">
  import { onMount } from "svelte";
  import { toast } from "svelte-sonner";
  import type {
    CreateTemplateProjectRequest,
    TemplateProject,
    GeneratedAssembly,
  } from "$lib/types";

  let instanceName = "";
  let gridTemplateId = "";
  let notes = "";
  let isCreating = false;
  let creationResult: any = null;
  let templateProjects: TemplateProject[] = [];
  let showResults = false;
  let showStructureExpanded = false;

  // Derived/ordered references for structure view
  let overallAssembly: GeneratedAssembly | null = null;
  let unitAssembly: GeneratedAssembly | null = null;
  let orderedCombos: GeneratedAssembly[] = [];
  let expandedProjectId: number | null = null;

  // Load existing template projects on mount
  onMount(async () => {
    await fetchTemplateProjects();
  });

  async function fetchTemplateProjects() {
    try {
      const response = await fetch("/api/template-projects");
      if (response.ok) {
        templateProjects = await response.json();
      }
    } catch (err) {
      console.error("Failed to fetch template projects:", err);
    }
  }

  async function createTemplateProject() {
    if (!instanceName.trim() || !gridTemplateId.trim()) {
      toast.error("Instance name and grid template ID are required");
      return;
    }

    isCreating = true;
    creationResult = null;
    showResults = false;

    try {
      const request: CreateTemplateProjectRequest = {
        instanceName: instanceName.trim(),
        gridTemplateId: gridTemplateId.trim(),
        notes: notes.trim() || undefined,
      };

      const response = await fetch("/api/template-projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        creationResult = result.data;
        showResults = true;
        toast.success(
          `Template project created successfully! Generated ${result.data.generatedAssemblies.length} assemblies.`
        );

        // Refresh the template projects list
        await fetchTemplateProjects();

        // Clear form
        instanceName = "";
        gridTemplateId = "";
        notes = "";
      } else {
        throw new Error(result.error || "Failed to create template project");
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "An unexpected error occurred";
      toast.error(`Failed to create template project: ${errorMessage}`);
      console.error("Template creation error:", err);
    } finally {
      isCreating = false;
    }
  }

  function formatAssemblyName(assembly: GeneratedAssembly): string {
    return assembly.name.replace(/^_/, ""); // Remove leading underscore for display
  }

  function getAssemblyTypeColor(type: string): string {
    switch (type) {
      case "combo":
        return "bg-blue-100 text-blue-800";
      case "unit":
        return "bg-green-100 text-green-800";
      case "overall":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  }

  function getOverallAssembly(
    list: GeneratedAssembly[]
  ): GeneratedAssembly | null {
    return list.find((a) => a.type === "overall") ?? null;
  }

  function getUnitAssembly(
    list: GeneratedAssembly[]
  ): GeneratedAssembly | null {
    return list.find((a) => a.type === "unit") ?? null;
  }

  function getCombosInUnitOrder(
    list: GeneratedAssembly[],
    unit: GeneratedAssembly | null
  ): GeneratedAssembly[] {
    if (
      unit &&
      Array.isArray((unit as any).children) &&
      (unit as any).children.length
    ) {
      const idToAssembly = new Map(list.map((a) => [a.id, a] as const));
      return (unit as any).children
        .map((id: number) => idToAssembly.get(id))
        .filter(Boolean) as GeneratedAssembly[];
    }
    // Fallback to creation order
    return list.filter((a) => a.type === "combo");
  }

  $: if (showResults && creationResult?.generatedAssemblies) {
    const list = creationResult.generatedAssemblies as GeneratedAssembly[];
    overallAssembly = getOverallAssembly(list);
    unitAssembly = getUnitAssembly(list);
    orderedCombos = getCombosInUnitOrder(list, unitAssembly);
  } else {
    overallAssembly = null;
    unitAssembly = null;
    orderedCombos = [];
  }

  async function copyTcIdsOrdered() {
    if (!creationResult?.generatedAssemblies) return;
    const list = creationResult.generatedAssemblies as GeneratedAssembly[];
    const overall = getOverallAssembly(list);
    const unit = getUnitAssembly(list);
    const combos = getCombosInUnitOrder(list, unit);

    const lines: string[] = [];
    if (overall?.teamcenterID) lines.push(overall.teamcenterID + ",");
    if (unit?.teamcenterID) lines.push(unit.teamcenterID + ",");
    for (const c of combos)
      if (c.teamcenterID) lines.push(c.teamcenterID + ",");

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success("TC IDs copied in order");
    } catch (e) {
      toast.error("Failed to copy TC IDs");
    }
  }

  function toggleProjectStructure(project: TemplateProject) {
    expandedProjectId =
      expandedProjectId === (project as any).id ? null : (project as any).id;
  }

  async function copyProjectTcIdsOrdered(project: TemplateProject) {
    let list = (project as any).generatedAssemblies as
      | GeneratedAssembly[]
      | undefined;
    // Fallback: fetch full record if assemblies missing
    if (!list || list.length === 0) {
      try {
        const res = await fetch(
          `/api/template-projects?id=${(project as any).id}`
        );
        if (res.ok) {
          const full = await res.json();
          list = full?.generatedAssemblies || [];
        }
      } catch (e) {
        // ignore; we'll handle empty list below
      }
    }

    if (!list || list.length === 0) {
      toast.error("No assemblies found for this project");
      return;
    }

    const overall = getOverallAssembly(list);
    const unit = getUnitAssembly(list);
    const combos = getCombosInUnitOrder(list, unit);

    const lines: string[] = [];
    if (overall?.teamcenterID) lines.push(overall.teamcenterID + ",");
    if (unit?.teamcenterID) lines.push(unit.teamcenterID + ",");
    for (const c of combos)
      if (c.teamcenterID) lines.push(c.teamcenterID + ",");

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success("TC IDs copied in order");
    } catch (e) {
      toast.error("Failed to copy TC IDs");
    }
  }
</script>

<div class="container mx-auto p-6 max-w-6xl">
  <div class="mb-8">
    <h1 class="text-3xl font-bold text-gray-900 mb-2">
      Assembly Template Builder
    </h1>
    <p class="text-gray-600">
      Create standardized assembly templates with predefined combo assemblies,
      unit, and overall structures.
    </p>
  </div>

  <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
    <!-- Creation Form -->
    <div class="bg-white rounded-lg shadow-sm border p-6">
      <h2 class="text-xl font-semibold text-gray-900 mb-4">
        Create New Template Project
      </h2>

      <form onsubmit={createTemplateProject} class="space-y-4">
        <div>
          <label
            for="instanceName"
            class="block text-sm font-medium text-gray-700 mb-1"
          >
            Instance Name *
          </label>
          <input
            id="instanceName"
            type="text"
            bind:value={instanceName}
            placeholder="e.g., CS446"
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            disabled={isCreating}
          />
          <p class="text-xs text-gray-500 mt-1">
            This will be used as a prefix for all generated assemblies (e.g.,
            "_CS446 OVERALL")
          </p>
        </div>

        <div>
          <label
            for="gridTemplateId"
            class="block text-sm font-medium text-gray-700 mb-1"
          >
            Grid Template ID *
          </label>
          <input
            id="gridTemplateId"
            type="text"
            bind:value={gridTemplateId}
            placeholder="e.g., grid-template-v1"
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            disabled={isCreating}
          />
          <p class="text-xs text-gray-500 mt-1">
            The grid template to use for assembly creation
          </p>
        </div>

        <div>
          <label
            for="notes"
            class="block text-sm font-medium text-gray-700 mb-1"
          >
            Notes (Optional)
          </label>
          <textarea
            id="notes"
            bind:value={notes}
            placeholder="Additional notes about this template project..."
            rows="3"
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            disabled={isCreating}
          ></textarea>
        </div>

        <button
          type="submit"
          disabled={isCreating ||
            !instanceName.trim() ||
            !gridTemplateId.trim()}
          class="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {#if isCreating}
            <span class="inline-flex items-center">
              <svg
                class="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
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
              Creating Template Project...
            </span>
          {:else}
            Create Template Project
          {/if}
        </button>
      </form>

      <!-- Template Structure Preview -->
      <div class="mt-6 p-4 bg-gray-50 rounded-md">
        <h3 class="text-sm font-medium text-gray-700 mb-2">
          Template Structure Preview
        </h3>
        <div class="text-xs text-gray-600 space-y-1">
          <div class="font-medium">Generated Assemblies:</div>
          <div class="ml-2">
            <div>• {instanceName || "CS###"} OVERALL (contains unit)</div>
            <div class="ml-2">
              └─ {instanceName || "CS###"} UNIT (contains all combo assemblies)
            </div>
            <div class="ml-4 space-y-0.5">
              <div>├─ {instanceName || "CS###"} AC ELECTRICAL COMBO ASM</div>
              <div>├─ {instanceName || "CS###"} BATH COMBO ASM</div>
              <div>├─ {instanceName || "CS###"} CEILING COMBO ASM</div>
              <div class="text-gray-400">... and 24 more combo assemblies</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Results Panel -->
    <div class="bg-white rounded-lg shadow-sm border p-6">
      <h2 class="text-xl font-semibold text-gray-900 mb-4">Creation Results</h2>

      {#if showResults && creationResult}
        <div class="space-y-4">
          <!-- Structure controls -->
          <div class="flex items-center gap-3">
            <a
              href="/projects/{creationResult.projectId}"
              class="px-3 py-1.5 text-sm rounded-md border bg-green-600 text-white hover:bg-green-700"
            >
              View All Layers
            </a>
            <button
              type="button"
              class="px-3 py-1.5 text-sm rounded-md border bg-gray-50 hover:bg-gray-100"
              onclick={() => (showStructureExpanded = !showStructureExpanded)}
            >
              {showStructureExpanded ? "Hide Structure" : "Show Structure"}
            </button>
            <button
              type="button"
              class="px-3 py-1.5 text-sm rounded-md border bg-blue-600 text-white hover:bg-blue-700"
              onclick={copyTcIdsOrdered}
            >
              Copy Ordered TC IDs
            </button>
          </div>

          {#if showStructureExpanded}
            <div class="p-3 bg-gray-50 border rounded-md">
              {#if overallAssembly}
                <div class="text-sm">
                  <div class="font-medium">
                    {formatAssemblyName(overallAssembly)}
                    <span class="text-xs text-gray-600"
                      >• TC:
                      <code class="bg-white border rounded px-1"
                        >{overallAssembly.teamcenterID}</code
                      >
                    </span>
                  </div>
                  {#if unitAssembly}
                    <div class="ml-4 mt-1">
                      <div class="font-medium">
                        {formatAssemblyName(unitAssembly)}
                        <span class="text-xs text-gray-600"
                          >• TC:
                          <code class="bg-white border rounded px-1"
                            >{unitAssembly.teamcenterID}</code
                          >
                        </span>
                      </div>
                      {#if orderedCombos.length}
                        <ul class="ml-4 mt-1 space-y-0.5">
                          {#each orderedCombos as combo}
                            <li class="list-disc ml-4">
                              {formatAssemblyName(combo)}
                              <span class="text-[11px] text-gray-600"
                                >• TC:
                                <code class="bg-white border rounded px-1"
                                  >{combo.teamcenterID}</code
                                >
                              </span>
                            </li>
                          {/each}
                        </ul>
                      {/if}
                    </div>
                  {/if}
                </div>
              {/if}
            </div>
          {/if}

          <div class="p-4 bg-green-50 border border-green-200 rounded-md">
            <div class="flex items-center">
              <svg
                class="h-5 w-5 text-green-400 mr-2"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fill-rule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                  clip-rule="evenodd"
                ></path>
              </svg>
              <h3 class="text-sm font-medium text-green-800">
                Template Project Created Successfully
              </h3>
            </div>
            <div class="mt-2 text-sm text-green-700">
              <p>
                Project ID: <code class="bg-green-100 px-1 rounded"
                  >{creationResult.projectId}</code
                >
              </p>
              <p>
                Generated {creationResult.generatedAssemblies.length} assemblies
              </p>
            </div>
          </div>

          <!-- Generated Assemblies List -->
          <div>
            <h3 class="text-sm font-medium text-gray-700 mb-3">
              Generated Assemblies & TC IDs
            </h3>
            <div class="space-y-2 max-h-96 overflow-y-auto">
              {#each creationResult.generatedAssemblies as assembly}
                <div
                  class="flex items-center justify-between p-3 bg-gray-50 rounded-md"
                >
                  <div class="flex-1">
                    <div class="font-medium text-sm text-gray-900">
                      {formatAssemblyName(assembly)}
                    </div>
                    <div class="text-xs text-gray-500 mt-1">
                      TC ID: <code class="bg-white px-1 rounded border"
                        >{assembly.teamcenterID}</code
                      >
                      • Revision: {assembly.revision}
                    </div>
                  </div>
                  <span
                    class="px-2 py-1 text-xs font-medium rounded-full {getAssemblyTypeColor(
                      assembly.type
                    )}"
                  >
                    {assembly.type.toUpperCase()}
                  </span>
                </div>
              {/each}
            </div>
          </div>

          <!-- Errors/Warnings -->
          {#if creationResult.errors && creationResult.errors.length > 0}
            <div class="p-4 bg-red-50 border border-red-200 rounded-md">
              <h3 class="text-sm font-medium text-red-800 mb-2">Errors</h3>
              <ul class="text-sm text-red-700 space-y-1">
                {#each creationResult.errors as error}
                  <li>• {error}</li>
                {/each}
              </ul>
            </div>
          {/if}

          {#if creationResult.warnings && creationResult.warnings.length > 0}
            <div class="p-4 bg-yellow-50 border border-yellow-200 rounded-md">
              <h3 class="text-sm font-medium text-yellow-800 mb-2">Warnings</h3>
              <ul class="text-sm text-yellow-700 space-y-1">
                {#each creationResult.warnings as warning}
                  <li>• {warning}</li>
                {/each}
              </ul>
            </div>
          {/if}
        </div>
      {:else}
        <div class="text-center py-8 text-gray-500">
          <svg
            class="mx-auto h-12 w-12 text-gray-400 mb-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
            ></path>
          </svg>
          <p>
            Creation results will appear here after generating a template
            project.
          </p>
        </div>
      {/if}
    </div>
  </div>

  <!-- Existing Template Projects -->
  {#if templateProjects.length > 0}
    <div class="mt-8 bg-white rounded-lg shadow-sm border p-6">
      <h2 class="text-xl font-semibold text-gray-900 mb-4">
        Existing Template Projects
      </h2>
      <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >Instance</th
              >
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >Project ID</th
              >
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >Grid Template</th
              >
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >Status</th
              >
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >Assemblies</th
              >
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >Created</th
              >
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >Actions</th
              >
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            {#each templateProjects as project}
              <tr>
                <td
                  class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900"
                >
                  {project.instanceName}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  <code class="bg-gray-100 px-1 rounded"
                    >{project.projectId}</code
                  >
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {project.gridTemplateId}
                </td>
                <td class="px-6 py-4 whitespace-nowrap">
                  <span
                    class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full
                    {project.creationStatus === 'completed'
                      ? 'bg-green-100 text-green-800'
                      : project.creationStatus === 'failed'
                        ? 'bg-red-100 text-red-800'
                        : project.creationStatus === 'in_progress'
                          ? 'bg-yellow-100 text-yellow-800'
                          : 'bg-gray-100 text-gray-800'}"
                  >
                    {project.creationStatus}
                  </span>
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {project.generatedAssemblies.length}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {new Date(project.createdAt).toLocaleDateString()}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  <div class="flex gap-2">
                    <a
                      href="/projects/{project.projectId}"
                      class="px-2 py-1 rounded border bg-green-600 text-white hover:bg-green-700 text-center"
                    >
                      View Layers
                    </a>
                    <button
                      type="button"
                      class="px-2 py-1 rounded border bg-gray-50 hover:bg-gray-100"
                      onclick={() => toggleProjectStructure(project)}
                    >
                      {expandedProjectId === (project as any).id
                        ? "Hide"
                        : "Show"} Structure
                    </button>
                    <button
                      type="button"
                      class="px-2 py-1 rounded border bg-blue-600 text-white hover:bg-blue-700"
                      onclick={() => copyProjectTcIdsOrdered(project)}
                    >
                      Copy TC IDs
                    </button>
                  </div>
                </td>
              </tr>
              {#if expandedProjectId === (project as any).id}
                {#if project.generatedAssemblies && project.generatedAssemblies.length}
                  {#key expandedProjectId}
                    <tr class="bg-gray-50">
                      <td colspan="7" class="px-6 py-4">
                        {#if getOverallAssembly(project.generatedAssemblies)}
                          <div class="text-sm">
                            <div class="font-medium">
                              {formatAssemblyName(
                                getOverallAssembly(project.generatedAssemblies)!
                              )}
                              <span class="text-xs text-gray-600"
                                >• TC:
                                <code class="bg-white border rounded px-1"
                                  >{getOverallAssembly(
                                    project.generatedAssemblies
                                  )?.teamcenterID}</code
                                >
                              </span>
                            </div>
                            {#if getUnitAssembly(project.generatedAssemblies)}
                              <div class="ml-4 mt-1">
                                <div class="font-medium">
                                  {formatAssemblyName(
                                    getUnitAssembly(
                                      project.generatedAssemblies
                                    )!
                                  )}
                                  <span class="text-xs text-gray-600"
                                    >• TC:
                                    <code class="bg-white border rounded px-1"
                                      >{getUnitAssembly(
                                        project.generatedAssemblies
                                      )?.teamcenterID}</code
                                    >
                                  </span>
                                </div>
                                {#if getCombosInUnitOrder(project.generatedAssemblies, getUnitAssembly(project.generatedAssemblies)).length}
                                  <ul class="ml-4 mt-1 space-y-0.5">
                                    {#each getCombosInUnitOrder(project.generatedAssemblies, getUnitAssembly(project.generatedAssemblies)) as combo}
                                      <li class="list-disc ml-4">
                                        {formatAssemblyName(combo)}
                                        <span class="text-[11px] text-gray-600"
                                          >• TC:
                                          <code
                                            class="bg-white border rounded px-1"
                                            >{combo.teamcenterID}</code
                                          >
                                        </span>
                                      </li>
                                    {/each}
                                  </ul>
                                {/if}
                              </div>
                            {/if}
                          </div>
                        {:else}
                          <div class="text-sm text-gray-500">
                            No assemblies available for this project.
                          </div>
                        {/if}
                      </td>
                    </tr>
                  {/key}
                {:else}
                  <tr class="bg-gray-50">
                    <td colspan="7" class="px-6 py-4 text-sm text-gray-500">
                      No assemblies available for this project.
                    </td>
                  </tr>
                {/if}
              {/if}
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/if}
</div>
