<script lang="ts">
  import { goto } from "$app/navigation";
  import { createEventDispatcher } from "svelte";
  import type { Project } from "$lib/types/project";
  import { getStatusBadgeClass, getAssigneeNickname } from "$lib/utils/project";

  const dispatch = createEventDispatcher();
  export let projects: Project[] = [];
</script>

<div class="bg-white rounded-lg shadow overflow-hidden">
  <table class="min-w-full divide-y divide-gray-200">
    <thead class="bg-gray-50">
      <tr>
        <th
          class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >Priority</th
        >
        <th
          class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >Project</th
        >
        <th
          class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >Status</th
        >
        <th
          class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >Assignee</th
        >
        <th
          class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >Missing CSYS</th
        >
        <th
          class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
          >TC ID</th
        >
        <th class="relative px-6 py-3"><span class="sr-only">Actions</span></th>
      </tr>
    </thead>
    <tbody class="bg-white divide-y divide-gray-200">
      {#each projects as project}
        <tr
          class="hover:bg-gray-50 cursor-pointer transition-colors"
          on:click={() =>
            goto(
              `/pgd?project=${encodeURIComponent(project.projectId)}&file=${encodeURIComponent(project.name)}`
            )}
        >
          <td
            class="px-6 py-4 whitespace-nowrap text-lg font-bold text-gray-900"
            >#{project.priority}</td
          >
          <td class="px-6 py-4 whitespace-nowrap">
            <div>
              <div class="text-md font-medium text-gray-900">
                {project.projectId.toUpperCase()}
              </div>
              <div class="text-sm text-gray-500">{project.name}</div>
            </div>
          </td>
          <td class="px-6 py-4 whitespace-nowrap">
            <span
              class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full {getStatusBadgeClass(
                project.status
              )}">{project.status}</span
            >
          </td>
          <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900"
            >{getAssigneeNickname(project.assignee)}</td
          >
          <td class="px-6 py-4 whitespace-nowrap">
            {#if project.metadata?.missingCsys && project.metadata.missingCsys.length > 0}
              <span
                class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800"
                >{project.metadata.missingCsys.length}</span
              >
            {:else}
              <span class="text-xs text-gray-400">0</span>
            {/if}
          </td>
          <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500"
            >{project.tcId || "-"}</td
          >
          <td
            class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium"
          >
            <div class="flex gap-2 justify-end">
              <button
                class="text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-gray-100"
                on:click|stopPropagation={() => dispatch("edit", project)}
                title="More options"
              >
                <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z"
                  ></path>
                </svg>
              </button>
            </div>
          </td>
        </tr>
      {:else}
        <tr>
          <td colspan="7" class="px-6 py-4 text-center text-gray-500"
            >No projects found</td
          >
        </tr>
      {/each}
    </tbody>
  </table>
</div>
