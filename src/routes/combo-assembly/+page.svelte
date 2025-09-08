<script lang="ts">
  import { derived, writable } from "svelte/store";
  import { page } from "$app/stores";
  import ComboAssemblyCard from "$lib/components/combo-assembly/ComboAssemblyCard.svelte";
  import type { PageData } from "./$types";
  import {
    productGroupsData,
    runData,
    csysData,
    assembliesData,
    usageCounts,
    loading,
    error,
    currentProjectId,
  } from "$lib/stores/project-data";

  // Get data from page load
  let { data }: { data: PageData } = $props();
  const { projects: allProjects } = data;

  // URL parameter handling
  const projectIdParam = derived(
    page,
    ($page) => $page.url.searchParams.get("project") || null
  );

  const planIdParam = derived(
    page,
    ($page) => $page.url.searchParams.get("planId") || null
  );

  const comboAssemblyParam = derived(
    page,
    ($page) => $page.url.searchParams.get("combo") || null
  );

  // Current project data
  const currentProject = derived([projectIdParam], ([$projectIdParam]) => {
    if (!$projectIdParam) return null;
    return (
      allProjects.find((p: any) => p.projectId === $projectIdParam) || null
    );
  });

  // Combo assembly structure derived from product groups data
  const comboAssemblies = derived(
    [productGroupsData, usageCounts, runData],
    ([$productGroupsData, $usageCounts, $runData]) => {
      if (!$productGroupsData?.datatypes?.productGroup) return [];

      // Group product groups by combo assembly
      const comboMap = new Map<
        string,
        {
          key: string;
          name: string;
          productGroups: Array<{
            name: string;
            data: any;
            usageCount: number;
            hasDirectUsage: boolean;
          }>;
          totalUsage: number;
          expanded: boolean;
        }
      >();

      Object.entries($productGroupsData.datatypes.productGroup).forEach(
        ([pgName, pgData]: [string, any]) => {
          const comboKey = pgData.content?.comboAssembly;
          const comboName = pgData.content?.comboAssemblyName;

          if (!comboKey) return; // Skip product groups without combo assembly

          // Resolve combo assembly name
          const resolvedName = resolveComboAssemblyName(comboKey, comboName);

          if (!comboMap.has(comboKey)) {
            comboMap.set(comboKey, {
              key: comboKey,
              name: resolvedName,
              productGroups: [],
              totalUsage: 0,
              expanded: false,
            });
          }

          const combo = comboMap.get(comboKey)!;
          const usageCount = $usageCounts[pgName]?.total || 0;
          const hasDirectUsage = ($usageCounts[pgName]?.direct || 0) > 0;

          combo.productGroups.push({
            name: pgName,
            data: pgData,
            usageCount,
            hasDirectUsage,
          });
          combo.totalUsage += usageCount;
        }
      );

      // Convert to array and sort by usage
      return Array.from(comboMap.values()).sort(
        (a, b) => b.totalUsage - a.totalUsage
      );
    }
  );

  // Combo assembly name mapping (from PGD page)
  const comboAssemblyMap: Record<string, string> = {
    ACElectricalCombo: "AC ELECTRICAL COMBO ASM",
    HVACCondensateCombo: "HVAC CONDENSATE COMBO ASM",
    HVACDuctCombo: "HVAC DUCT COMBO ASM",
    HVACRefrigerantCombo: "HVAC REFRIGERANT COMBO ASM",
    bathCombo: "BATH COMBO ASM",
    ceilingCombo: "CEILING COMBO ASM",
    closetCombo: "CLOSET COMBO ASM",
    deckCombo: "DECK COMBO ASM",
    facadeCombo: "FACADE COMBO ASM",
    finishFloorCombo: "FINISH FLOOR COMBO ASM",
    fireSprinklerCombo: "FIRE SPRINKLER COMBO ASM",
    fndAdapterCombo: "FDN ADAPTER COMBO ASM",
    foundationCombo: "FOUNDATION COMBO ASM",
    hSystemGroundCombo: "HSYSTEM GROUND COMBO ASM",
    hSystemRoofCombo: "HSYSTEM ROOF COMBO ASM",
    interiorFenestrationCombo: "FENESTRATION INTERIOR COMBO ASM",
    kitchenCombo: "KITCHEN COMBO ASM",
    mechClosetCombo: "MECH CLOSET COMBO ASM",
    mechDeckCombo: "MECH DECK COMBO ASM",
    roofCombo: "ROOFING COMBO ASM",
    siteUtilitiesCombo: "SITE UTILITIES COMBO ASM",
    supplyPlumbingCombo: "SUPPLY PLUMBING COMBO ASM",
    unplacedItemsCombo: "UNPLACED ITEMS COMBO ASM",
    vSystemExteriorCombo: "VSYSTEM EXTERIOR COMBO ASM",
    vSystemInteriorCombo: "VSYSTEM INTERIOR COMBO ASM",
    wallTileCombo: "WALL TILE COMBO ASM",
    wastePlumbingCombo: "WASTE PLUMBING COMBO ASM",
  };

  function resolveComboAssemblyName(
    comboKey?: string,
    providedName?: string
  ): string {
    if (comboKey && comboAssemblyMap[comboKey])
      return comboAssemblyMap[comboKey];
    if (providedName) return providedName;
    return comboKey || "Unknown Combo";
  }

  // Update current project ID in shared store when URL changes
  $effect(() => {
    const projectId = $projectIdParam;
    currentProjectId.set(projectId);
  });

  // Handle combo assembly expansion using runes
  let comboAssembliesState = $state([]);

  // Update state when derived store changes
  $effect(() => {
    comboAssembliesState = $comboAssemblies;
  });

  function toggleComboExpansion(comboKey: string) {
    comboAssembliesState = comboAssembliesState.map((combo: any) =>
      combo.key === comboKey ? { ...combo, expanded: !combo.expanded } : combo
    );
  }

  // No data fetching needed - using shared stores
</script>

<div class="max-w-7xl mx-auto p-6 space-y-6">
  <!-- Header -->
  <div class="bg-white rounded-lg p-6">
    <div class="flex justify-between items-center mb-4">
      <div>
        {#if $currentProject}
          <h1 class="text-4xl font-cover text-gray-900 mb-2">
            {$currentProject.projectId.toUpperCase()} - Combo Assemblies
          </h1>
          <div class="flex items-center gap-4">
            <span class="text-lg text-gray-600">
              Layout: {$currentProject.name}
            </span>
            {#if $currentProject.tcId}
              <span
                class="inline-flex items-center px-3 py-1 rounded-md text-sm font-cover bg-purple-100 text-purple-800"
              >
                TC ID: {$currentProject.tcId}
              </span>
            {/if}
          </div>
        {:else}
          <h1 class="text-4xl font-cover text-gray-900 mb-2">
            Combo Assemblies
          </h1>
        {/if}
      </div>

      <div class="flex items-center space-x-4">
        {#if $comboAssemblyParam}
          <span class="text-sm text-blue-600 bg-blue-50 px-3 py-1 rounded-md">
            Focused: {$comboAssemblyParam}
          </span>
        {/if}
        <a
          href="/pgd{$currentProject || $planIdParam
            ? `?${new URLSearchParams({
                ...($currentProject?.projectId && {
                  project: $currentProject.projectId,
                }),
                ...($planIdParam && { planId: $planIdParam }),
              }).toString()}`
            : ''}"
          class="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
        >
          Back to PGD View
        </a>
      </div>
    </div>
  </div>

  <!-- Loading State -->
  {#if $loading}
    <div class="bg-white shadow-sm border border-gray-200 rounded-lg p-8">
      <div class="flex items-center justify-center space-x-3">
        <div
          class="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"
        ></div>
        <span class="text-gray-600">Loading combo assemblies...</span>
      </div>
    </div>
  {/if}

  <!-- Error State -->
  {#if $error}
    <div class="bg-red-50 border border-red-200 rounded-lg p-6">
      <div class="flex items-center space-x-3">
        <div class="flex-shrink-0">
          <svg
            class="h-5 w-5 text-red-400"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fill-rule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clip-rule="evenodd"
            />
          </svg>
        </div>
        <div>
          <h3 class="text-sm font-medium text-red-800">
            Error loading combo assemblies
          </h3>
          <p class="text-sm text-red-700 mt-1">{$error}</p>
        </div>
      </div>
    </div>
  {/if}

  <!-- Combo Assemblies List -->
  {#if $comboAssemblies && $comboAssemblies.length > 0 && !$loading}
    <div class="space-y-4">
      <!-- Summary -->
      <div class="bg-white rounded-lg p-4 border border-gray-200">
        <div class="flex justify-between items-center">
          <h2 class="text-xl font-semibold text-gray-900">
            {$comboAssemblies.length} Combo Assemblies
          </h2>
          <div class="text-sm text-gray-600">
            Total usage: {$comboAssemblies.reduce(
              (sum, combo) => sum + combo.totalUsage,
              0
            )} parts
          </div>
        </div>
      </div>

      <!-- Combo Assembly Cards -->
      {#each comboAssembliesState as combo (combo.key)}
        {#if !$comboAssemblyParam || $comboAssemblyParam === combo.key}
          <ComboAssemblyCard
            {combo}
            currentProject={$currentProject}
            runData={$runData}
            csysData={$csysData || []}
            assembliesData={$assembliesData}
            on:toggleExpansion={() => toggleComboExpansion(combo.key)}
          />
        {/if}
      {/each}
    </div>
  {:else if !$loading}
    <div class="bg-white shadow-sm border border-gray-200 rounded-lg p-8">
      <div class="text-center">
        <p class="text-gray-600">No combo assemblies found for this project.</p>
        {#if $currentProject}
          <p class="text-sm text-gray-500 mt-2">
            Make sure the project has run data with combo assembly information.
          </p>
        {/if}
      </div>
    </div>
  {/if}
</div>
