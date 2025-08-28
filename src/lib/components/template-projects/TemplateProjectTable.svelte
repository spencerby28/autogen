<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import { goto } from "$app/navigation";

  const dispatch = createEventDispatcher();

  let {
    templateProjects,
    projectPlans,
  }: {
    templateProjects: any[];
    projectPlans: string[];
  } = $props();

  // Sort template projects by ID (lowest to highest)
  const sortedTemplateProjects = $derived(
    [...templateProjects].sort((a, b) => {
      // Handle both numeric and string IDs
      if (typeof a.id === "number" && typeof b.id === "number") {
        return a.id - b.id;
      }
      return String(a.id).localeCompare(String(b.id));
    })
  );

  let editingProjectId = $state<string | null>(null);
  let isUpdating = $state(false);

  // Image error state tracking
  let imageErrors = $state<Record<string, boolean>>({});

  function handleProjectPlanClick(event: Event, templateProject: any) {
    event.stopPropagation(); // Prevent row click from firing
    editingProjectId = templateProject.id;
  }

  function handleProjectPlanChange(
    templateProject: any,
    newPlanId: string | null
  ) {
    if (isUpdating) return;

    isUpdating = true;

    // Send PATCH request
    fetch("/api/template-projects", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: templateProject.id,
        projectPlanId: newPlanId || null,
      }),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to update project plan");
        }
        return response.json();
      })
      .then((result) => {
        // Dispatch update event to parent
        dispatch("update", result.data);
        editingProjectId = null;
      })
      .catch((error) => {
        console.error("Error updating project plan:", error);
        // You could add toast notification here if desired
      })
      .finally(() => {
        isUpdating = false;
      });
  }

  function handleCancelEdit() {
    editingProjectId = null;
  }

  function handleImageError(templateProjectId: string) {
    imageErrors[templateProjectId] = true;
  }

  function getImageSrc(templateProject: any) {
    // Use instanceName for image mapping, similar to projectId in ProjectCard
    const imageName = templateProject.instanceName
      .replace(/^CS/, "")
      .toUpperCase();
    return `/images/${imageName}.webp`;
  }

  function handleRowClick(templateProject: any) {
    // Don't navigate if we're in edit mode for this row
    if (editingProjectId === templateProject.id) {
      return;
    }

    // Navigate to pgd page with project and plan parameters
    const params = new URLSearchParams();
    params.set("project", templateProject.projectId);

    if (templateProject.projectPlanId) {
      params.set("planId", templateProject.projectPlanId);
    }

    goto(`/pgd?${params.toString()}`);
  }

  function getStatusBadgeClass(status: string) {
    switch (status) {
      case "completed":
        return "bg-green-100 text-green-800";
      case "failed":
        return "bg-red-100 text-red-800";
      case "in_progress":
        return "bg-yellow-100 text-yellow-800";
      case "pending":
        return "bg-gray-100 text-gray-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  }

  function getProjectPlanName(planId: string | null) {
    if (!planId || !projectPlans.includes(planId)) {
      return "⚠️ Missing Plan";
    }
    return planId;
  }

  function getParentAssemblyTcId(templateProject: any) {
    if (
      !templateProject.generatedAssemblies ||
      templateProject.generatedAssemblies.length === 0
    ) {
      return "N/A";
    }

    // Find the OVERALL assembly (parent assembly)
    const overallAssembly = templateProject.generatedAssemblies.find(
      (assembly: any) => assembly.type === "overall"
    );

    return overallAssembly ? overallAssembly.teamcenterID : "N/A";
  }
</script>

<div class="bg-white shadow-md rounded-lg overflow-hidden">
  <div class="overflow-x-auto">
    <table class="min-w-full divide-y divide-gray-200">
      <thead class="bg-gray-50">
        <tr>
          <th
            class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >
            Image
          </th>
          <th
            class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >
            Instance Name
          </th>
          <th
            class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >
            TC ID
          </th>
          <th
            class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >
            Project Plan
          </th>
          <th
            class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >
            Grid Template
          </th>
          <th
            class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >
            Status
          </th>
          <th
            class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >
            Assemblies
          </th>
          <th
            class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >
            Created
          </th>
        </tr>
      </thead>
      <tbody class="bg-white divide-y divide-gray-200">
        {#each sortedTemplateProjects as templateProject}
          <tr
            class="hover:bg-gray-50 cursor-pointer"
            on:click={() => handleRowClick(templateProject)}
          >
            <td class="px-6 py-4 whitespace-nowrap">
              <div class="w-16 h-16 flex-shrink-0 overflow-hidden rounded-md">
                <img
                  src={imageErrors[templateProject.id]
                    ? "/images/cover.png"
                    : getImageSrc(templateProject)}
                  alt={templateProject.instanceName}
                  class="w-full h-full object-cover"
                  loading="lazy"
                  on:error={() => handleImageError(templateProject.id)}
                />
              </div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
              <div class="text-sm font-medium text-gray-900">
                {templateProject.instanceName}
              </div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
              <div class="text-sm text-gray-900">
                {getParentAssemblyTcId(templateProject)}
              </div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
              {#if editingProjectId === templateProject.id}
                <div class="flex items-center justify-between min-w-0">
                  <select
                    class="text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500 flex-1 min-w-0"
                    disabled={isUpdating}
                    on:change={(e) =>
                      handleProjectPlanChange(
                        templateProject,
                        (e.target as HTMLSelectElement).value === "none"
                          ? null
                          : (e.target as HTMLSelectElement).value
                      )}
                    on:click={(e) => e.stopPropagation()}
                    on:keydown={(e) => {
                      if (e.key === "Escape") {
                        handleCancelEdit();
                      }
                    }}
                  >
                    <option value="none">⚠️ Missing Plan</option>
                    {#each projectPlans as plan}
                      <option
                        value={plan}
                        selected={templateProject.projectPlanId === plan}
                      >
                        {plan}
                      </option>
                    {/each}
                  </select>
                  {#if !isUpdating}
                    <button
                      class="text-gray-400 hover:text-gray-600 ml-2 flex-shrink-0"
                      on:click={(e) => {
                        e.stopPropagation();
                        handleCancelEdit();
                      }}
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
                          d="M6 18L18 6M6 6l12 12"
                        ></path>
                      </svg>
                    </button>
                  {/if}
                  {#if isUpdating}
                    <div class="flex items-center ml-2 flex-shrink-0">
                      <svg
                        class="animate-spin h-4 w-4 text-blue-500"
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
                    </div>
                  {/if}
                </div>
              {:else}
                <div
                  class="text-sm cursor-pointer hover:bg-gray-100 px-2 py-1 rounded transition-colors min-h-[1.5rem] flex items-center {templateProject.projectPlanId
                    ? 'text-blue-600'
                    : 'text-red-500 font-medium'}"
                  on:click={(e) => handleProjectPlanClick(e, templateProject)}
                >
                  {getProjectPlanName(templateProject.projectPlanId)}
                </div>
              {/if}
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
              <div class="text-sm text-gray-900">
                {templateProject.gridTemplateId}
              </div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
              <span
                class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full {getStatusBadgeClass(
                  templateProject.creationStatus
                )}"
              >
                {templateProject.creationStatus.replace("_", " ")}
              </span>
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
              {templateProject.generatedAssemblies?.length || 0}
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
              {new Date(templateProject.createdAt).toLocaleDateString()}
            </td>
          </tr>
        {:else}
          <tr>
            <td colspan="7" class="px-6 py-4 text-center text-gray-500">
              No template projects found
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>
