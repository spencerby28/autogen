<script lang="ts">
  import type { PageData } from "./$types";
  import { goto } from "$app/navigation";
  import {
    projects as projectsStore,
    filteredProjects,
  } from "$lib/stores/projects";
  import ProjectCard from "$lib/components/projects/ProjectCard.svelte";
  import ProjectModal from "$lib/components/projects/ProjectModal.svelte";
  import { onMount } from "svelte";
  import { page } from "$app/stores";

  let { data } = $props();
  const { projects: allProjects, filters, error, projectPlans } = data;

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
  <div class="mb-8 flex justify-between items-center">
    <div>
      <h1 class="text-3xl font-cover text-gray-900 mb-2">Projects</h1>
      <p class="text-gray-600">Manage and track your project portfolio</p>
    </div>
    <button
      class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
      on:click={openCreateModal}
    >
      New Project
    </button>
  </div>

  {#if error}
    <div
      class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6"
    >
      {error}
    </div>
  {/if}

  <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
    {#each $filteredProjects as project}
      <ProjectCard {project} on:edit={(e) => openEditModal(e.detail)} />
    {:else}
      <div class="col-span-full text-center text-gray-500 py-12">
        No projects found
      </div>
    {/each}
  </div>
</div>

<ProjectModal
  open={showModal}
  mode={modalMode}
  project={selectedProject}
  {statusOptions}
  {assigneeOptions}
  {projectPlans}
  on:close={closeModal}
  on:saved={() => {
    closeModal();
  }}
/>
