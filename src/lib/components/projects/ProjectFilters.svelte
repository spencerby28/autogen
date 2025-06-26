<script lang="ts">
  import { createEventDispatcher } from "svelte";
  const dispatch = createEventDispatcher();

  export let search: string = "";
  export let currentStatus: string = "";
  export let currentAssignee: string = "";
  export let currentSortBy: string = "priority";
  export let currentSortOrder: "asc" | "desc" = "asc";
  export let statuses: string[] = [];
  export let assignees: string[] = [];

  function update(param: Record<string, string | null>) {
    dispatch("updateFilters", param);
  }
</script>

<div class="bg-white p-4 rounded-lg shadow mb-6">
  <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
    <!-- Search -->
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">Search</label>
      <input
        type="text"
        placeholder="Search projects..."
        value={search}
        on:input={(e) => update({ search: e.currentTarget.value || null })}
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    </div>

    <!-- Status -->
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">Status</label>
      <select
        value={currentStatus || ""}
        on:change={(e) => update({ status: e.currentTarget.value || null })}
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        <option value="">All Statuses</option>
        {#each statuses as s}
          <option value={s}>{s}</option>
        {/each}
      </select>
    </div>

    <!-- Assignee -->
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1"
        >Assignee</label
      >
      <select
        value={currentAssignee || ""}
        on:change={(e) => update({ assignee: e.currentTarget.value || null })}
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        <option value="">All Assignees</option>
        {#each assignees as a}
          <option value={a}>{a}</option>
        {/each}
      </select>
    </div>

    <!-- Sort -->
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">Sort By</label
      >
      <div class="flex gap-2">
        <select
          value={currentSortBy}
          on:change={(e) => update({ sortBy: e.currentTarget.value })}
          class="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="priority">Priority</option>
          <option value="name">Name</option>
          <option value="status">Status</option>
          <option value="assignee">Assignee</option>
          <option value="createdAt">Created Date</option>
        </select>
        <button
          on:click={() =>
            update({ sortOrder: currentSortOrder === "asc" ? "desc" : "asc" })}
          class="px-3 py-2 border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          title="Toggle sort order"
        >
          {#if currentSortOrder === "asc"}
            <svg
              class="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M7 11l5-5m0 0l5 5m-5-5v12"
              ></path>
            </svg>
          {:else}
            <svg
              class="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M17 13l-5 5m0 0l-5-5m5 5V6"
              ></path>
            </svg>
          {/if}
        </button>
      </div>
    </div>
  </div>
</div>
