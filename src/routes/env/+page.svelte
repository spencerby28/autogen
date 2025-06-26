<script lang="ts">
  import { onMount } from "svelte";
  import EnvironmentSwitcher from "$lib/components/EnvironmentSwitcher.svelte";
  import {
    selectedEnvironment,
    currentEnvironmentConfig,
    environmentConfigs,
    updateEnvironmentAvailability,
    type Environment,
  } from "$lib/stores/environment.js";
  

  let revsTestResults: {
    available: boolean;
    endpoints: Array<{
      name: string;
      method: string;
      description: string;
      status: "available" | "error" | "untested";
      error?: string;
    }>;
    summary: string;
  } | null = null;
  let testingRevs = false;

  $: currentEnv = $selectedEnvironment;
  $: currentConfig = $currentEnvironmentConfig;


  const checkAllEnvironments = async () => {
    await updateEnvironmentAvailability();
  };


</script>

<svelte:head>
  <title>Environment Configuration - autogen</title>
</svelte:head>

<div class="max-w-4xl mx-auto py-8 px-4">
  <!-- Header -->
  <div class="mb-8">
    <h1 class="text-3xl font-bold text-gray-900 mb-2">
      Environment Configuration
    </h1>
    <p class="text-gray-600">
      Manage API environment settings and test connectivity to different
      deployment environments.
    </p>
  </div>

  <!-- Current Environment Status -->
  <div class="mb-8 p-6 bg-blue-50 border border-blue-200 rounded-lg">
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-xl font-semibold text-blue-900">Current Environment</h2>
      <div class="flex items-center space-x-3">
        <span
          class="px-3 py-1 text-sm font-medium rounded-full {currentEnv ===
          'local'
            ? 'bg-yellow-100 text-yellow-800'
            : currentEnv === 'dev'
              ? 'bg-blue-100 text-blue-800'
              : 'bg-green-100 text-green-800'}"
        >
          {currentEnv.toUpperCase()}
        </span>
        <button
          on:click={checkAllEnvironments}
          class="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          Refresh All
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div>
        <h3 class="font-semibold text-blue-900 mb-2">Environment Details</h3>
        <div class="space-y-2 text-sm">
          <div class="flex justify-between">
            <span class="text-blue-700">Name:</span>
            <span class="font-medium">{currentConfig.name}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-blue-700">Description:</span>
            <span class="font-medium">{currentConfig.description}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-blue-700">Status:</span>
            <span
              class="font-medium {currentConfig.available
                ? 'text-green-600'
                : 'text-red-600'}"
            >
              {currentConfig.available ? "Available" : "Unavailable"}
            </span>
          </div>
        </div>
      </div>

      <div>
        <h3 class="font-semibold text-blue-900 mb-2">API Endpoints</h3>
        <div class="space-y-2 text-sm">
          <div class="flex justify-between">
            <span class="text-blue-700">Postgres/Revs:</span>
            <span class="font-mono text-xs">{currentConfig.postgresApi}</span>
          </div>
          {#if currentConfig.atlantisApi}
            <div class="flex justify-between">
              <span class="text-blue-700">Atlantis:</span>
              <span class="font-mono text-xs">{currentConfig.atlantisApi}</span>
            </div>
          {/if}
          {#if currentConfig.hyperApi}
            <div class="flex justify-between">
              <span class="text-blue-700">Hyper:</span>
              <span class="font-mono text-xs">{currentConfig.hyperApi}</span>
            </div>
          {/if}
        </div>
      </div>
    </div>
  </div>

  <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
    <!-- Environment Switcher -->
    <div>
      <h2 class="text-xl font-semibold text-gray-900 mb-4">
        Switch Environment
      </h2>
      <EnvironmentSwitcher />
    </div>
  </div>

  <!-- Environment Comparison -->
  <div class="mt-8">
    <h2 class="text-xl font-semibold text-gray-900 mb-4">
      Environment Comparison
    </h2>
    <div
      class="bg-white rounded-lg shadow border border-gray-200 overflow-hidden"
    >
      <div class="overflow-x-auto">
        <table class="w-full">
          <thead class="bg-gray-50">
            <tr>
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                Environment
              </th>
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                Status
              </th>
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                Postgres API
              </th>
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                Atlantis API
              </th>
              <th
                class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
              >
                Hyper API
              </th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            {#each Object.entries(environmentConfigs) as [envKey, config]}
              {@const env = envKey as Environment}
              <tr class:bg-blue-50={env === currentEnv}>
                <td class="px-6 py-4 whitespace-nowrap">
                  <div class="flex items-center">
                    <span
                      class="px-2 py-1 text-xs font-medium rounded-full {env ===
                      'local'
                        ? 'bg-yellow-100 text-yellow-800'
                        : env === 'dev'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-green-100 text-green-800'}"
                    >
                      {env.toUpperCase()}
                    </span>
                    {#if env === currentEnv}
                      <span class="ml-2 text-xs text-blue-600 font-medium">
                        (Current)
                      </span>
                    {/if}
                  </div>
                  <div class="text-sm text-gray-600 mt-1">{config.name}</div>
                </td>
                <td class="px-6 py-4 whitespace-nowrap">
                  <span
                    class="px-2 py-1 text-xs rounded-full {config.available
                      ? 'bg-green-100 text-green-800'
                      : 'bg-red-100 text-red-800'}"
                  >
                    {config.available ? "Available" : "Unavailable"}
                  </span>
                </td>
                <td
                  class="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-600"
                >
                  {config.postgresApi}
                </td>
                <td
                  class="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-600"
                >
                  {config.atlantisApi || "N/A"}
                </td>
                <td
                  class="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-600"
                >
                  {config.hyperApi || "N/A"}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  </div>
</div>
