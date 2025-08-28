<script lang="ts">
  let assemblyItemId = "";
  let partId = "";
  let responseText = "";
  let loading = false;

  async function addPart() {
    loading = true;
    try {
      const response = await fetch("/api/atlantis/assembly", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          AssemblyItemId: assemblyItemId,
          Parts: [
            {
              Action: "add",
              ItemId: partId,
              Revision: "LATEST",
              Xform: [
                1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0,
                10.0, 20.0, 30.0, 1.0,
              ],
            },
          ],
        }),
      });
      responseText = await response.text();
    } catch (error) {
      if (error instanceof Error) {
        responseText = error.message;
      } else {
        responseText = "An unknown error occurred";
      }
    } finally {
      loading = false;
    }
  }

  async function removePart() {
    loading = true;
    try {
      const response = await fetch("/api/atlantis/assembly", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          AssemblyItemId: assemblyItemId,
          Parts: [
            {
              Action: "remove",
              ItemId: partId,
            },
          ],
        }),
      });
      responseText = await response.text();
    } catch (error) {
      if (error instanceof Error) {
        responseText = error.message;
      } else {
        responseText = "An unknown error occurred";
      }
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>Atlantis Assembly Patch Test</title>
</svelte:head>

<div class="container mx-auto p-4">
  <h1 class="text-2xl font-bold mb-4">Atlantis Assembly Patch Test</h1>

  <div class="space-y-4">
    <div>
      <label for="assembly-id" class="block text-sm font-medium text-gray-700"
        >Assembly Item ID</label
      >
      <input
        type="text"
        id="assembly-id"
        class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
        bind:value={assemblyItemId}
        placeholder="YOUR-ASSEMBLY-ID"
      />
    </div>

    <div>
      <label for="part-id" class="block text-sm font-medium text-gray-700"
        >Part Item ID</label
      >
      <input
        type="text"
        id="part-id"
        class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
        bind:value={partId}
        placeholder="PART-TO-ADD-ID"
      />
    </div>

    <div class="flex space-x-2">
      <button
        on:click={addPart}
        disabled={loading || !assemblyItemId || !partId}
        class="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
      >
        {loading ? "Adding..." : "Add Part"}
      </button>
      <button
        on:click={removePart}
        disabled={loading || !assemblyItemId || !partId}
        class="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50"
      >
        {loading ? "Removing..." : "Remove Part"}
      </button>
    </div>
  </div>

  {#if responseText}
    <div class="mt-6">
      <h2 class="text-lg font-medium">Server Response</h2>
      <pre
        class="mt-2 p-4 bg-gray-100 rounded-md text-sm overflow-x-auto">{@html responseText}</pre>
    </div>
  {/if}
</div>
