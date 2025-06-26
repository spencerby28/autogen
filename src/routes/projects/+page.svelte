<script lang="ts">
  import type { PageData } from "./$types";
  import { goto } from "$app/navigation";
  import {
    projects as projectsStore,
    filteredProjects,
  } from "$lib/stores/projects";
  import ProjectFilters from "$lib/components/projects/ProjectFilters.svelte";
  import ProjectCards from "$lib/components/projects/ProjectCards.svelte";
  import ProjectTable from "$lib/components/projects/ProjectTable.svelte";
  import ProjectModal from "$lib/components/projects/ProjectModal.svelte";
  import { onMount } from "svelte";
  import { page } from "$app/stores";

  let { data } = $props();
  const { projects: allProjects, filters, error } = data;

  // Initialise global store once
  onMount(() => {
    projectsStore.set(allProjects);
  });

  // Modal state
  let showModal = $state(false);
  let modalMode: "create" | "edit" = $state("create");
  let selectedProject: any = $state(null);

  const statusOptions: string[] = (filters.statuses ?? []) as string[];
  const assigneeOptions: string[] = (filters.assignees ?? []) as string[];

  function openCreateModal() {
    modalMode = "create";
    selectedProject = null;
    showModal = true;
  }

  function openEditModal(project: any) {
    modalMode = "edit";
    selectedProject = project;
    showModal = true;
  }

  function closeModal() {
    showModal = false;
    selectedProject = null;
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
  <div class="mb-8">
    <div>
      <h1 class="text-3xl font-cover  text-gray-900 mb-2">Projects</h1>
      <p class="text-gray-600"></p>
    </div>
  </div>

  {#if error}
    <div
      class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6"
    >
      {error}
    </div>
  {/if}

  <!-- <ProjectFilters
    search={(filters.currentSearch ?? "") as string}
    currentStatus={(filters.currentStatus ?? "") as string}
    currentAssignee={(filters.currentAssignee ?? "") as string}
    currentSortBy={filters.currentSortBy}
    currentSortOrder={filters.currentSortOrder as "asc" | "desc"}
    statuses={statusOptions}
    assignees={assigneeOptions}
    on:updateFilters={(e) => updateFilters(e.detail)}
  /> -->
  <ProjectCards projects={$filteredProjects} />

  <!-- <ProjectTable
    projects={$filteredProjects}
    on:edit={(e) => openEditModal(e.detail)}
  /> -->

  <div class="mt-4 text-sm text-gray-600">
    Showing {$filteredProjects.length} project{$filteredProjects.length !== 1
      ? "s"
      : ""}
  </div>
</div>

<ProjectModal
  open={showModal}
  mode={modalMode}
  project={selectedProject}
  {statusOptions}
  {assigneeOptions}
  on:close={closeModal}
  on:saved={() => {
    closeModal();
  }}
/>
