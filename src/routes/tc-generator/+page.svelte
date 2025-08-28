<script lang="ts">
  import { createSingleComponentAssembly } from "$lib/tc-generator";
  import { onMount } from "svelte";

  let assemblyName = "";
  let assemblyDescription = "";
  let componentItemId = "";
  let componentRevision = "00";
  let isLoading = false;
  let result: any = null;
  let error = "";

  async function generateAssembly() {
    if (
      !assemblyName.trim() ||
      !componentItemId.trim() ||
      !componentRevision.trim()
    ) {
      error = "Please fill in all required fields";
      return;
    }

    isLoading = true;
    error = "";
    result = null;

    try {
      const response = await createSingleComponentAssembly(
        assemblyName,
        assemblyDescription || assemblyName,
        componentItemId,
        componentRevision
      );

      if (response.ok) {
        const data = (response as any).resultData;
        if (data?.success) {
          result = {
            itemId: data.data.itemId,
            revisionId: data.data.revisionId,
            uid: data.data.uid,
            warnings: data.data.warnings || [],
          };
        } else {
          error = data?.message || "Failed to create assembly";
        }
      } else {
        const errorData = await response.text();
        error = `HTTP ${response.status}: ${errorData}`;
      }
    } catch (err) {
      error = `Network error: ${err.message}`;
    } finally {
      isLoading = false;
    }
  }

  function reset() {
    assemblyName = "";
    assemblyDescription = "";
    componentItemId = "";
    componentRevision = "00";
    result = null;
    error = "";
  }
</script>

<svelte:head>
  <title>TC ID Generator</title>
</svelte:head>

<div class="container mx-auto p-6 max-w-2xl">
  <h1 class="text-3xl font-bold mb-6">TC ID Generator</h1>
  <p class="text-gray-600 mb-8">
    Create a new Teamcenter assembly containing a single component placed at
    world origin (0,0,0).
  </p>

  <form on:submit|preventDefault={generateAssembly} class="space-y-6">
    <div>
      <label
        for="assemblyName"
        class="block text-sm font-medium text-gray-700 mb-2"
      >
        Assembly Name *
      </label>
      <input
        id="assemblyName"
        type="text"
        bind:value={assemblyName}
        placeholder="Enter assembly name"
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        required
      />
    </div>

    <div>
      <label
        for="assemblyDescription"
        class="block text-sm font-medium text-gray-700 mb-2"
      >
        Assembly Description
      </label>
      <textarea
        id="assemblyDescription"
        bind:value={assemblyDescription}
        placeholder="Optional description (defaults to assembly name)"
        rows="3"
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
      ></textarea>
    </div>

    <div class="grid grid-cols-2 gap-4">
      <div>
        <label
          for="componentItemId"
          class="block text-sm font-medium text-gray-700 mb-2"
        >
          Component TC ID *
        </label>
        <input
          id="componentItemId"
          type="text"
          bind:value={componentItemId}
          placeholder="e.g. 009494"
          class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>

      <div>
        <label
          for="componentRevision"
          class="block text-sm font-medium text-gray-700 mb-2"
        >
          Component Revision *
        </label>
        <input
          id="componentRevision"
          type="text"
          bind:value={componentRevision}
          placeholder="00"
          class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>
    </div>

    <div class="flex space-x-4">
      <button
        type="submit"
        disabled={isLoading}
        class="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isLoading ? "Generating..." : "Generate TC ID"}
      </button>

      <button
        type="button"
        on:click={reset}
        class="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
      >
        Reset
      </button>
    </div>
  </form>

  {#if error}
    <div class="mt-6 p-4 bg-red-50 border border-red-200 rounded-md">
      <h3 class="text-red-800 font-medium">Error</h3>
      <p class="text-red-700 mt-1">{error}</p>
    </div>
  {/if}

  {#if result}
    <div class="mt-6 p-4 bg-green-50 border border-green-200 rounded-md">
      <h3 class="text-green-800 font-medium mb-3">
        ✅ Assembly Created Successfully
      </h3>
      <div class="space-y-2 text-sm">
        <div>
          <span class="font-medium text-green-800">New TC ID:</span>
          <span class="text-green-700 font-mono">{result.itemId}</span>
        </div>
        <div>
          <span class="font-medium text-green-800">Revision:</span>
          <span class="text-green-700 font-mono">{result.revisionId}</span>
        </div>
        <div>
          <span class="font-medium text-green-800">UID:</span>
          <span class="text-green-700 font-mono text-xs">{result.uid}</span>
        </div>
        {#if result.warnings && result.warnings.length > 0}
          <div class="mt-3">
            <span class="font-medium text-orange-800">Warnings:</span>
            <ul class="list-disc list-inside text-orange-700 mt-1">
              {#each result.warnings as warning}
                <li>{warning}</li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>
    </div>
  {/if}

  <div class="mt-8 p-4 bg-blue-50 border border-blue-200 rounded-md">
    <h3 class="text-blue-800 font-medium mb-2">How it works</h3>
    <ul class="text-blue-700 text-sm space-y-1">
      <li>• Creates a new assembly in Teamcenter</li>
      <li>• Places the specified component at world origin (0,0,0)</li>
      <li>• Uses identity matrix transformation (no rotation/translation)</li>
      <li>• Records the assembly in the local database for tracking</li>
    </ul>
  </div>
</div>

<style>
  .container {
    min-height: calc(100vh - 4rem);
  }
</style>
