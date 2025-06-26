<script lang="ts">
  import type { Project } from "$lib/types/project";
  import ProjectCard from "./ProjectCard.svelte";

  export let projects: Project[] = [];
</script>

<div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
  {#each projects as project}
    <ProjectCard {project} />
  {:else}
    <div class="col-span-full text-center text-gray-500">No projects found</div>
  {/each}
</div>
