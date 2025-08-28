<script lang="ts">
  import { createEventDispatcher } from "svelte";

  // Props
  export let show = false;
  export let title = "";
  export let description = "";
  export let confirmText = "Confirm";
  export let cancelText = "Cancel";
  export let loading = false;
  export let items: Array<{
    itemId: string;
    name: string;
    currentRevision: string;
    newRevision?: string;
    useNextRevision?: boolean;
    revisionSource?: "csys" | "config";
  }> = [];
  // Add new prop for CSYS data to enable filtering
  export let csysData: Array<{
    itemId: string;
    revision: string;
    finalized?: boolean;
  }> = [];
  // Add prop to control whether to show the "Only Missing CSYS" button
  export let showMissingCsysFilter = false;

  // Add notes field
  export let notes: string = "";

  // NEW: optional UI/behavior to send into an existing assembly (template)
  export let allowSendIntoAssembly: boolean = false;
  export let sendIntoAssembly: boolean = false;
  export let templateTargetInfo: {
    name?: string;
    teamcenterID?: string;
    revision?: string;
  } | null = null;

  // Flag indicating the "Use for ALL" action has been executed
  let revisionAppliedAll = false;

  // Store original items to allow filtering back and forth
  let originalItems: typeof items = [];
  let showingOnlyMissing = false;

  // Reset flag when modal is closed
  $: if (!show) {
    revisionAppliedAll = false;
    showingOnlyMissing = false;
    originalItems = [];
  }

  // Events
  const dispatch = createEventDispatcher<{
    confirm: { items: typeof items; notes: string; sendIntoAssembly?: boolean };
    cancel: void;
  }>();

  // Initialize items with useNextRevision set to true by default
  $: if (show && items.length > 0) {
    // Store original items on first show
    if (originalItems.length === 0) {
      originalItems = [...items];
    }

    items = items.map((item) => {
      // Determine whether we should auto-increment this row
      const useNext = item.useNextRevision ?? true;
      // Calculate the suggested next revision once
      const suggestedNext = String(Number(item.currentRevision) + 1).padStart(
        2,
        "0"
      );

      return {
        ...item,
        // Ensure the flag is always defined so the checkbox stays in sync
        useNextRevision: useNext,
        // Only set newRevision automatically when auto-increment is enabled **and**
        // the field has not been manually provided. This avoids clobbering user input
        newRevision: useNext ? suggestedNext : item.newRevision,
      };
    });
  }

  // Apply a typed revision to every row, disabling auto-increment everywhere
  function applyRevisionToAll(revision: string) {
    if (!revision) return;
    items = items.map((it) => ({
      ...it,
      useNextRevision: false,
      newRevision: revision,
    }));
    revisionAppliedAll = true;
  }

  // Handle confirm with items, notes, and optional send flag
  const handleConfirm = () => {
    dispatch("confirm", { items, notes, sendIntoAssembly });
  };

  // Handle cancel
  const handleCancel = () => {
    dispatch("cancel");
  };

  // Handle click outside
  const handleClickOutside = (event: MouseEvent) => {
    const modal = event.target as HTMLElement;
    if (modal.classList.contains("modal-backdrop")) {
      handleCancel();
    }
  };

  // Handle checkbox change
  function handleCheckboxChange(index: number) {
    const item = items[index];
    const newUseNextRevision = !item.useNextRevision;

    items[index] = {
      ...item,
      useNextRevision: newUseNextRevision,
      newRevision: newUseNextRevision
        ? String(Number(item.currentRevision) + 1).padStart(2, "0")
        : undefined,
    };

    items = [...items]; // Trigger reactivity
  }

  // Helper function to calculate next revision
  const getNextRevision = (currentRevision: string): string => {
    return String(Number(currentRevision) + 1).padStart(2, "0");
  };

  // Helper function to check if an item is missing CSYS
  function itemMissingCsys(item: (typeof items)[0]): boolean {
    if (!csysData || csysData.length === 0) return true;

    // Check if there's an exact match for this item and revision
    const exactMatch = csysData.find(
      (entry) =>
        entry.itemId === item.itemId && entry.revision === item.currentRevision
    );
    if (exactMatch) return false;

    // Check if there's any revision of this item (use most recent)
    const anyRevision = csysData
      .filter((entry) => entry.itemId === item.itemId)
      .sort((a, b) => {
        // Sort by revision number (descending) to get most recent
        const revA = parseInt(a.revision || "0", 10);
        const revB = parseInt(b.revision || "0", 10);
        return revB - revA;
      })[0];
    return !anyRevision;
  }

  // Function to toggle between showing all items and only missing CSYS
  function toggleMissingCsysFilter() {
    if (showingOnlyMissing) {
      // Show all items again
      items = [...originalItems];
      showingOnlyMissing = false;
    } else {
      // Show only items missing CSYS
      items = originalItems.filter(itemMissingCsys);
      showingOnlyMissing = true;
    }
  }
</script>

{#if show}
  <div
    class="modal-backdrop fixed inset-0 bg-black/30 flex items-center justify-center z-50"
    on:click={handleClickOutside}
  >
    <div
      class="modal-content bg-white rounded-lg shadow-xl w-full max-w-3xl mx-4 overflow-hidden"
      on:click|stopPropagation
    >
      <!-- Header -->
      <div class="px-6 py-4 border-b border-gray-200">
        <h3 class="text-lg font-medium text-gray-900">{title}</h3>
        {#if description}
          <p class="mt-1 text-sm text-gray-600">{description}</p>
        {/if}

        {#if showMissingCsysFilter && originalItems.length > 0}
          <div class="mt-3 flex items-center gap-2">
            <button
              type="button"
              on:click={toggleMissingCsysFilter}
              class="inline-flex items-center px-3 py-1 text-xs font-medium rounded-md transition-colors {showingOnlyMissing
                ? 'text-white bg-red-600 hover:bg-red-700'
                : 'text-red-700 bg-red-100 hover:bg-red-200'}"
            >
              <svg
                class="w-3 h-3 mr-1"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              {showingOnlyMissing ? "Show All Items" : "Only Missing CSYS"}
            </button>
            {#if showingOnlyMissing}
              <span class="text-xs text-gray-500">
                Showing {items.length} of {originalItems.length} items
              </span>
            {/if}
          </div>
        {/if}

        {#if allowSendIntoAssembly && templateTargetInfo}
          <div class="mt-3 p-3 bg-purple-50 border border-purple-200 rounded">
            <label
              class="inline-flex items-center gap-2 text-sm text-purple-900"
            >
              <input type="checkbox" bind:checked={sendIntoAssembly} />
              <span>Send into template assembly</span>
            </label>
            <div class="mt-1 text-xs text-purple-800">
              Target: <span class="font-medium"
                >{templateTargetInfo.name || "Unknown"}</span
              >
              {#if templateTargetInfo.teamcenterID}
                <span class="ml-2"
                  >TC ID: <code>{templateTargetInfo.teamcenterID}</code></span
                >
              {/if}
              {#if templateTargetInfo.revision}
                <span class="ml-2"
                  >Rev: <code>{templateTargetInfo.revision}</code></span
                >
              {/if}
            </div>
          </div>
        {/if}
      </div>

      <!-- Items List -->
      <div class="px-6 py-4 space-y-4">
        <!-- Notes Field -->
        <div class="space-y-2">
          <label for="notes" class="block text-sm font-medium text-gray-700">
            Notes
            <span class="text-gray-400 font-normal ml-1">(optional)</span>
          </label>
          <div class="relative">
            <textarea
              id="notes"
              bind:value={notes}
              rows="3"
              class="block w-full resize-y min-h-[80px] px-4 py-3 text-sm border-gray-300 rounded-lg shadow-sm transition duration-150 ease-in-out
                placeholder:text-gray-400
                focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500
                hover:border-gray-400
                bg-white
                disabled:opacity-50 disabled:cursor-not-allowed
                font-sans"
              placeholder="Add any notes or comments about this assembly..."
            ></textarea>
            <div
              class="absolute inset-0 pointer-events-none rounded-lg"
              aria-hidden="true"
            >
              <div
                class="absolute bottom-0 right-0 pointer-events-none mr-2 mb-2 text-xs text-gray-400"
              >
                {notes?.length || 0}/1000
              </div>
            </div>
          </div>
          <p class="mt-1 text-xs text-gray-500">
            Add any relevant information about this assembly that might be
            helpful for future reference.
          </p>
        </div>

        <div class="overflow-y-auto max-h-96">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th
                  class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                  >Item ID</th
                >
                <th
                  class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                  >Name</th
                >
                <th
                  class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                  >Current Rev</th
                >
                <th
                  class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                  >Next Rev</th
                >
                <th
                  class="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
                  >Auto Increment</th
                >
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200">
              {#each items as item, i}
                <tr class="hover:bg-gray-50">
                  <td class="px-3 py-2 whitespace-nowrap text-sm text-gray-900"
                    >{item.itemId}</td
                  >
                  <td class="px-3 py-2 whitespace-nowrap text-sm text-gray-500"
                    >{item.name}</td
                  >
                  <td class="px-3 py-2 whitespace-nowrap text-sm text-gray-500">
                    <div class="flex items-center gap-1">
                      {item.currentRevision}
                      {#if item.revisionSource === "csys"}
                        <span
                          class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-purple-100 text-purple-800"
                          >CSYS</span
                        >
                      {/if}
                    </div>
                  </td>
                  <td class="px-3 py-2 whitespace-nowrap">
                    {#if item.useNextRevision}
                      <div class="text-sm text-gray-500">
                        {getNextRevision(item.currentRevision)}
                      </div>
                    {:else}
                      <div class="flex items-center space-x-2">
                        <input
                          type="text"
                          bind:value={items[i].newRevision}
                          placeholder={getNextRevision(item.currentRevision)}
                          class="block w-20 text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                        />

                        {#if items.length > 1 && items[i].newRevision && !revisionAppliedAll}
                          <button
                            type="button"
                            on:click={() =>
                              applyRevisionToAll(items[i].newRevision!)}
                            class="px-2 py-1 text-xs font-medium text-blue-700 bg-blue-100 hover:bg-blue-200 rounded"
                          >
                            Use {items[i].newRevision} for ALL
                          </button>
                        {/if}
                      </div>
                    {/if}
                  </td>
                  <td class="px-3 py-2 whitespace-nowrap text-center">
                    <label
                      class="inline-flex items-center space-x-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={item.useNextRevision}
                        on:change={() => handleCheckboxChange(i)}
                        class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded cursor-pointer"
                      />
                      <span class="text-xs text-gray-500">Auto</span>
                    </label>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Footer -->
      <div
        class="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-between items-center"
      >
        <div class="text-sm text-gray-500">
          {items.length} items to process
          <span class="ml-2 text-blue-600">
            ({items.filter((i) => i.useNextRevision).length} auto-increment)
          </span>
        </div>
        <div class="flex space-x-3">
          <button
            type="button"
            on:click={handleCancel}
            disabled={loading}
            class="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            on:click={handleConfirm}
            disabled={loading}
            class="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 flex items-center"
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
              Processing...
            {:else}
              {confirmText}
            {/if}
          </button>
        </div>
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
