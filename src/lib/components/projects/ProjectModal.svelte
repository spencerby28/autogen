<script lang="ts">
  import { createEventDispatcher, onMount } from "svelte";
  import { invalidateAll } from "$app/navigation";
  import type { Project } from "$lib/types/project";

  const dispatch = createEventDispatcher();

  let { open, mode, project, statusOptions, assigneeOptions, projectPlans } =
    $props();

  let isSubmitting = $state(false);
  let modalError = $state("");

  function defaultForm(): Project {
    return {
      projectId: "",
      name: "",
      status: "Not started",
      assignee: "",
      priority: 1,
      tcId: "",
      notes: "",
      project_plan_id: "",
    } as Project;
  }

  let formData = $state<Project>(defaultForm());

  // Update local form data whenever modal opens or project changes
  $effect(() => {
    if (mode === "edit" && project) {
      formData = { ...project } as Project;
    } else if (mode === "create") {
      formData = defaultForm();
    }
  });

  function close() {
    modalError = "";
    dispatch("close");
  }

  async function handleSubmit() {
    if (isSubmitting) return;
    modalError = "";

    if (mode === "create") {
      if (
        !formData.projectId.trim() ||
        !formData.name.trim() ||
        !formData.assignee.trim()
      ) {
        modalError = "Project ID, name, and assignee are required";
        return;
      }
    }

    isSubmitting = true;

    try {
      const url = "/api/projects";
      const method = mode === "create" ? "POST" : "PATCH";
      const body =
        mode === "create" ? formData : { id: project?.id, ...formData };

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to save project");
      }

      await invalidateAll();
      dispatch("saved");
    } catch (err) {
      modalError = err instanceof Error ? err.message : "An error occurred";
    } finally {
      isSubmitting = false;
    }
  }
</script>

{#if open}
  <div
    class="modal-backdrop fixed inset-0 bg-black/30 flex items-center justify-center p-4 z-50"
    on:click={() => close()}
  >
    <div
      class="modal-content bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto"
      on:click|stopPropagation
    >
      <div class="p-6">
        <div class="flex justify-between items-center mb-4">
          <h2 class="text-xl font-semibold text-gray-900">
            {mode === "create"
              ? "Create Project"
              : `CS${formData.projectId.toUpperCase()}`}
          </h2>
          <button class="text-gray-400 hover:text-gray-600" on:click={close}>
            <svg
              class="w-6 h-6"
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
        </div>

        {#if modalError}
          <div
            class="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded mb-4 text-sm"
          >
            {modalError}
          </div>
        {/if}

        <form class="space-y-4" on:submit|preventDefault={handleSubmit}>
          {#if mode === "create"}
            <div>
              <label
                for="projectId"
                class="block text-sm font-medium text-gray-700 mb-1"
                >Project ID *</label
              >
              <input
                id="projectId"
                type="text"
                bind:value={formData.projectId}
                placeholder="e.g., 446-a, 448"
                class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required={mode === "create"}
              />
            </div>
          {/if}

          <div>
            <label
              for="name"
              class="block text-sm font-medium text-gray-700 mb-1 italic"
              >Sold Layout Title</label
            >
            <input
              id="name"
              type="text"
              bind:value={formData.name}
              disabled={mode === "edit"}
              placeholder="e.g., 446 ADU A"
              class="w-full px-3 py-2 border border-gray-300 bg-gray-100 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              required={mode === "create"}
            />
          </div>

          <div>
            <label
              for="status"
              class="block text-sm font-medium text-gray-700 mb-1">Status</label
            >
            <select
              id="status"
              bind:value={formData.status}
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {#each statusOptions as s}
                <option value={s}>{s}</option>
              {/each}
            </select>
          </div>

          <div>
            <label
              for="assignee"
              class="block text-sm font-medium text-gray-700 mb-1"
              >Assignee *</label
            >
            <select
              id="assignee"
              bind:value={formData.assignee}
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              required={mode === "create"}
            >
              <option value="" disabled>Select an assignee</option>
              {#each assigneeOptions as a}
                <option value={a}>{a}</option>
              {/each}
            </select>
          </div>

          <div>
            <label
              for="priority"
              class="block text-sm font-medium text-gray-700 mb-1"
              >Priority</label
            >
            <input
              id="priority"
              type="number"
              bind:value={formData.priority}
              min="1"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label
              for="tcId"
              class="block text-sm font-medium text-gray-700 mb-1"
              >Teamcenter ID</label
            >
            <input
              id="tcId"
              type="text"
              bind:value={formData.tcId}
              placeholder="e.g., 035669"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label
              for="project_plan_id"
              class="block text-sm font-medium text-gray-700 mb-1"
              >Project Plan</label
            >
            <select
              id="project_plan_id"
              bind:value={formData.project_plan_id}
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="" disabled>Select a project plan</option>
              {#each projectPlans as plan}
                <option value={plan}>{plan}</option>
              {/each}
            </select>
          </div>

          <div>
            <label
              for="notes"
              class="block text-sm font-medium text-gray-700 mb-1">Notes</label
            >
            <textarea
              id="notes"
              bind:value={formData.notes}
              rows="3"
              placeholder="Additional notes..."
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            ></textarea>
          </div>

          <div class="flex gap-3 pt-4">
            <button
              type="button"
              class="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
              on:click={close}>Cancel</button
            >
            <button
              type="submit"
              class="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isSubmitting}
            >
              {#if isSubmitting}
                <span class="flex items-center justify-center">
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
                  Saving...
                </span>
              {:else}
                {mode === "create" ? "Create Project" : "Save Changes"}
              {/if}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
{/if}

<style>
  .modal-backdrop {
    backdrop-filter: blur(4px);
  }
  .modal-content {
    animation: modal-slide-in 0.2s ease-out;
  }
  @keyframes modal-slide-in {
    from {
      transform: translateY(-10px);
      opacity: 0;
    }
    to {
      transform: translateY(0);
      opacity: 1;
    }
  }
</style>
