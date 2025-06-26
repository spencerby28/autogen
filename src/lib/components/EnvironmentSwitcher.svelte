<script lang="ts">
  import { onMount } from "svelte";
  import {
    selectedEnvironment,
    currentEnvironmentConfig,
    environmentConfigs,
    updateEnvironmentAvailability,
    checkEnvironmentAvailability,
    type Environment,
  } from "$lib/stores/environment.js";

  let checkingAvailability = false;
  let availabilityStatus: Record<Environment, boolean> = {
    local: false,
    dev: true,
    prod: true,
  };

  $: currentEnv = $selectedEnvironment;
  $: currentConfig = $currentEnvironmentConfig;

  onMount(async () => {
    await checkAllEnvironments();
  });

  const checkAllEnvironments = async () => {
    checkingAvailability = true;

    for (const env of Object.keys(environmentConfigs) as Environment[]) {
      availabilityStatus[env] = await checkEnvironmentAvailability(env);
    }

    checkingAvailability = false;
  };

  const switchEnvironment = (env: Environment) => {
    selectedEnvironment.set(env);
  };

  const getStatusColor = (env: Environment) => {
    if (checkingAvailability) return "bg-yellow-500";
    return availabilityStatus[env] ? "bg-green-500" : "bg-red-500";
  };

  const getStatusText = (env: Environment) => {
    if (checkingAvailability) return "Checking...";
    return availabilityStatus[env] ? "Available" : "Unavailable";
  };
</script>

<div class="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
  <div class="flex items-center justify-between mb-4">
    <h3 class="text-lg font-semibold text-gray-900">Environment</h3>
    <button
      on:click={checkAllEnvironments}
      disabled={checkingAvailability}
      class="text-sm text-blue-600 hover:text-blue-800 disabled:opacity-50"
    >
      {checkingAvailability ? "Checking..." : "Refresh"}
    </button>
  </div>

  <!-- Current Environment Display -->
  <div class="mb-4 p-3 bg-gray-50 rounded-lg">
    <div class="flex items-center justify-between">
      <div>
        <p class="font-medium text-gray-900">{currentConfig.name}</p>
        <p class="text-sm text-gray-600">{currentConfig.description}</p>
        <p class="text-xs text-gray-500 font-mono">
          {currentConfig.postgresApi}
        </p>
      </div>
      <div class="flex items-center space-x-2">
        <div class="w-3 h-3 rounded-full {getStatusColor(currentEnv)}"></div>
        <span class="text-sm text-gray-600">{getStatusText(currentEnv)}</span>
      </div>
    </div>
  </div>

  <!-- Environment Buttons -->
  <div class="space-y-2">
    {#each Object.entries(environmentConfigs) as [envKey, config]}
      {@const env = envKey as Environment}
      <button
        on:click={() => switchEnvironment(env)}
        class="w-full text-left p-3 rounded-lg border transition-colors {env ===
        currentEnv
          ? 'border-blue-500 bg-blue-50'
          : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'}"
      >
        <div class="flex items-center justify-between">
          <div class="flex-1">
            <div class="flex items-center space-x-3">
              <div class="w-2 h-2 rounded-full {getStatusColor(env)}"></div>
              <div>
                <p class="font-medium text-gray-900">{config.name}</p>
                <p class="text-sm text-gray-600">{config.description}</p>
              </div>
            </div>
          </div>
          {#if env === currentEnv}
            <div class="text-blue-600">
              <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fill-rule="evenodd"
                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                  clip-rule="evenodd"
                ></path>
              </svg>
            </div>
          {/if}
        </div>
      </button>
    {/each}
  </div>

  <!-- API Endpoints -->
  <div class="mt-4 pt-4 border-t border-gray-200">
    <h4 class="text-sm font-medium text-gray-900 mb-2">API Endpoints</h4>
    <div class="space-y-1 text-xs text-gray-600">
      <div class="flex justify-between">
        <span>Postgres/Revs:</span>
        <span class="font-mono">{currentConfig.postgresApi}</span>
      </div>
      {#if currentConfig.atlantisApi}
        <div class="flex justify-between">
          <span>Atlantis:</span>
          <span class="font-mono">{currentConfig.atlantisApi}</span>
        </div>
      {/if}
      {#if currentConfig.hyperApi}
        <div class="flex justify-between">
          <span>Hyper:</span>
          <span class="font-mono">{currentConfig.hyperApi}</span>
        </div>
      {/if}
    </div>
  </div>
</div>
