<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import { toast } from "svelte-sonner";

  // Props
  export let show = false;
  export let editingPart: any = null;
  export let systemTypes: Array<{ value: string; label: string }> = [];

  // Component state
  let formData = {
    tcId: "",
    name: "",
    systemType: "",
    description: "",
    manufacturer: "",
    modelNumber: "",
    notes: "",
  };

  let loading = false;
  let allowCustomSystemType = false;
  let customSystemType = "";

  const dispatch = createEventDispatcher();

  // Reset form when dialog opens/closes or editing part changes
  $: if (show || editingPart) {
    resetForm();
  }

  function resetForm() {
    if (editingPart) {
      // Edit mode - populate with existing data
      formData = {
        tcId: editingPart.tcId || "",
        name: editingPart.name || "",
        systemType: editingPart.systemType || "",
        description: editingPart.description || "",
        manufacturer: editingPart.manufacturer || "",
        modelNumber: editingPart.modelNumber || "",
        notes: editingPart.notes || "",
      };
    } else {
      // Create mode - reset to empty
      formData = {
        tcId: "",
        name: "",
        systemType: "",
        description: "",
        manufacturer: "",
        modelNumber: "",
        notes: "",
      };
    }
    allowCustomSystemType = false;
    customSystemType = "";
  }

  function handleClose() {
    show = false;
    dispatch("close");
  }

  async function handleSubmit() {
    // Validate required fields
    if (
      !formData.tcId.trim() ||
      !formData.name.trim() ||
      (!formData.systemType.trim() && !customSystemType.trim())
    ) {
      toast.error("TC ID, name, and system type are required");
      return;
    }

    loading = true;

    try {
      const submitData = {
        ...formData,
        systemType: allowCustomSystemType
          ? customSystemType
          : formData.systemType,
        createdBy: "current-user", // TODO: Replace with actual user from auth
      };

      const method = editingPart ? "PUT" : "POST";
      const url = "/api/parts-catalog";

      if (editingPart) {
        submitData.id = editingPart.id;
      }

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(submitData),
      });

      const result = await response.json();

      if (result.success) {
        toast.success(
          editingPart ? "Part updated successfully" : "Part added successfully"
        );
        dispatch("saved", result.data);
        handleClose();
      } else {
        toast.error(result.error || "Failed to save part");
      }
    } catch (error) {
      console.error("Error saving part:", error);
      toast.error("Failed to save part");
    } finally {
      loading = false;
    }
  }

  function handleSystemTypeChange() {
    if (formData.systemType === "custom") {
      allowCustomSystemType = true;
      formData.systemType = "";
    } else {
      allowCustomSystemType = false;
      customSystemType = "";
    }
  }
</script>

{#if show}
  <div
    class="fixed inset-0 bg-black/30 flex items-center justify-center z-50"
    on:click={handleClose}
    role="dialog"
    aria-labelledby="part-form-title"
  >
    <div
      class="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto"
      on:click|stopPropagation
    >
      <!-- Header -->
      <div class="px-6 py-4 border-b border-gray-200">
        <h3 id="part-form-title" class="text-lg font-medium text-gray-900">
          {editingPart ? "Edit Part" : "Add New Part"}
        </h3>
        <p class="mt-1 text-sm text-gray-600">
          {editingPart
            ? "Update the part information below"
            : "Add a new part to the catalog with TC ID for CSYS fetching"}
        </p>
      </div>

      <!-- Form -->
      <form on:submit|preventDefault={handleSubmit} class="px-6 py-4 space-y-4">
        <!-- TC ID (Required) -->
        <div>
          <label
            for="tcId"
            class="block text-sm font-medium text-gray-700 mb-1"
          >
            TC ID <span class="text-red-500">*</span>
          </label>
          <input
            id="tcId"
            type="text"
            bind:value={formData.tcId}
            placeholder="e.g., 028244"
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
          <p class="mt-1 text-xs text-gray-500">
            The Teamcenter ID used for CSYS fetching
          </p>
        </div>

        <!-- Name (Required) -->
        <div>
          <label
            for="name"
            class="block text-sm font-medium text-gray-700 mb-1"
          >
            Part Name <span class="text-red-500">*</span>
          </label>
          <input
            id="name"
            type="text"
            bind:value={formData.name}
            placeholder="e.g., Fire Sprinkler Head"
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>

        <!-- System Type (Required) -->
        <div>
          <label
            for="systemType"
            class="block text-sm font-medium text-gray-700 mb-1"
          >
            System Type <span class="text-red-500">*</span>
          </label>
          <select
            id="systemType"
            bind:value={formData.systemType}
            on:change={handleSystemTypeChange}
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required={!allowCustomSystemType}
          >
            <option value="">Select a system type</option>
            {#each systemTypes as type}
              <option value={type.value}>{type.label}</option>
            {/each}
            <option value="custom">+ Create New Group</option>
          </select>
        </div>

        <!-- Custom System Type -->
        {#if allowCustomSystemType}
          <div>
            <label
              for="customSystemType"
              class="block text-sm font-medium text-gray-700 mb-1"
            >
              New System Type <span class="text-red-500">*</span>
            </label>
            <input
              id="customSystemType"
              type="text"
              bind:value={customSystemType}
              placeholder="e.g., security, lighting"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            />
            <p class="mt-1 text-xs text-gray-500">
              This will create a new system group
            </p>
          </div>
        {/if}

        <!-- Description -->
        <div>
          <label
            for="description"
            class="block text-sm font-medium text-gray-700 mb-1"
          >
            Description
          </label>
          <textarea
            id="description"
            bind:value={formData.description}
            placeholder="Brief description of the part"
            rows="2"
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          ></textarea>
        </div>

        <!-- Manufacturer and Model Number (on same row) -->
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label
              for="manufacturer"
              class="block text-sm font-medium text-gray-700 mb-1"
            >
              Manufacturer
            </label>
            <input
              id="manufacturer"
              type="text"
              bind:value={formData.manufacturer}
              placeholder="e.g., Tyco, Victaulic"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          <div>
            <label
              for="modelNumber"
              class="block text-sm font-medium text-gray-700 mb-1"
            >
              Model Number
            </label>
            <input
              id="modelNumber"
              type="text"
              bind:value={formData.modelNumber}
              placeholder="e.g., TY-FRB"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        <!-- Notes -->
        <div>
          <label
            for="notes"
            class="block text-sm font-medium text-gray-700 mb-1"
          >
            Notes
          </label>
          <textarea
            id="notes"
            bind:value={formData.notes}
            placeholder="Additional notes or specifications"
            rows="2"
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          ></textarea>
        </div>
      </form>

      <!-- Footer -->
      <div
        class="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-end space-x-3"
      >
        <button
          type="button"
          on:click={handleClose}
          class="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
        >
          Cancel
        </button>
        <button
          type="button"
          on:click={handleSubmit}
          disabled={loading}
          class="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {#if loading}
            <svg
              class="animate-spin -ml-1 mr-2 h-4 w-4 text-white inline"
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
            {editingPart ? "Updating..." : "Adding..."}
          {:else}
            {editingPart ? "Update Part" : "Add Part"}
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}

