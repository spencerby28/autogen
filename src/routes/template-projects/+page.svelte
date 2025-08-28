<script lang="ts">
  import type { PageData } from "./$types";
  import { goto } from "$app/navigation";
  import TemplateProjectTable from "$lib/components/template-projects/TemplateProjectTable.svelte";
  import { page } from "$app/stores";

  let { data } = $props();
  const {
    templateProjects: initialTemplateProjects,
    projectPlans,
    filters,
    error,
  } = data;

  // Make template projects reactive so we can update them without page refresh
  let templateProjects = $state(initialTemplateProjects);

  function handleProjectUpdated(event: any) {
    const updatedProject = event.detail;
    // Update the template project in our local state
    templateProjects = templateProjects.map((tp) =>
      tp.id === updatedProject.id ? updatedProject : tp
    );
  }

  function updateFilters(params: Record<string, string | null>) {
    const url = new URL($page.url);

    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        url.searchParams.set(key, value);
      } else {
        url.searchParams.delete(key);
      }
    });

    goto(url.toString());
  }
</script>

<div class="container mx-auto p-6">
  <div class="mb-8 flex justify-between items-center">
    <div>
      <h1 class="text-3xl font-cover text-gray-900 mb-2">Projects</h1>
      <p class="text-gray-600">
        Manage and assign project plans to your projects
      </p>
    </div>
    <a
      href="/template-builder"
      class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors flex items-center gap-2"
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
          d="M12 4v16m8-8H4"
        ></path>
      </svg>
      Template Builder
    </a>
  </div>

  {#if error}
    <div
      class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6"
    >
      {error}
    </div>
  {/if}

  <TemplateProjectTable
    {templateProjects}
    {projectPlans}
    on:update={handleProjectUpdated}
  />
</div>
