<script lang="ts">
  import { page } from "$app/stores";
  import { toast } from "svelte-sonner";
  import { onMount } from "svelte";
  import { writable, derived } from "svelte/store";
  import { CoverApi } from "$lib/services/cover-api.js";
  import type { PageData } from "./$types";
  import type { GeneratedAssembly } from "$lib/types";
  import type { RunApiResponse } from "$lib/types/api.types";
  import ProjectPlanSelector from "$lib/components/pgd/ProjectPlanSelector.svelte";

  export let data: PageData;

  $: templateProject = data.templateProject;
  $: projectId = data.projectId;

  // Product groups state
  let productGroups: Record<string, any> = {};
  let baseProductGroups: Record<string, any> = {}; // Original unfiltered data
  let loadingProductGroups = false;
  let expandedAssemblies = new Set<number>();

  // Run filtering state
  const runData = writable<RunApiResponse | null>(null);
  const projectPlans = writable<any[]>([]);
  const selectedProjectPlanId = writable<string | null>(null);
  const selectedRunIdStore = writable<string | null>(null);
  const overrideRunId = writable<string | null>(null);
  const runRevisions = writable<any[]>([]);
  let loadingRuns = false;

  // Usage counts from run data (enhanced like PGD page)
  const usageCounts = derived(runData, ($runData) => {
    const counts: Record<
      string,
      {
        total: number;
        direct: number;
        partRecipe: number;
        items: Set<string>;
        directItems: Set<string>;
        partRecipeItems: Set<string>;
      }
    > = {};

    if ($runData?.data?.data?.outputs) {
      $runData.data.data.outputs.forEach((output: any) => {
        // Check direct productGroup
        const pgData = output.properties?.productGroup;
        if (pgData) {
          const key = pgData.filename;
          if (!counts[key]) {
            counts[key] = {
              total: 0,
              direct: 0,
              partRecipe: 0,
              items: new Set(),
              directItems: new Set(),
              partRecipeItems: new Set(),
            };
          }
          counts[key].total += 1;
          counts[key].direct += 1;
          counts[key].items.add(output.properties.name);
          counts[key].directItems.add(output.properties.name);
        }

        // Check productGroups within partRecipe children
        const recipeChildren = output.properties?.partRecipe?.children;
        if (Array.isArray(recipeChildren)) {
          recipeChildren.forEach((child: any) => {
            const childPgData = child.properties?.productGroup;
            if (childPgData) {
              const key = childPgData.filename;
              if (!counts[key]) {
                counts[key] = {
                  total: 0,
                  direct: 0,
                  partRecipe: 0,
                  items: new Set(),
                  directItems: new Set(),
                  partRecipeItems: new Set(),
                };
              }
              counts[key].total += 1;
              counts[key].partRecipe += 1;
              counts[key].items.add(
                child.properties?.name || output.properties?.name
              );
              counts[key].partRecipeItems.add(
                child.properties?.name || output.properties?.name
              );
            }
          });
        }
      });
    }

    return counts;
  });

  // Add filtering state
  let showOnlyUsedInRun = false;

  function formatAssemblyName(assembly: GeneratedAssembly): string {
    return assembly.name.replace(/^_/, ""); // Remove leading underscore for display
  }

  function getAssemblyTypeColor(type: string): string {
    switch (type) {
      case "combo":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "unit":
        return "bg-green-100 text-green-800 border-green-200";
      case "overall":
        return "bg-purple-100 text-purple-800 border-purple-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  }

  function getAssemblyTypeIcon(type: string): string {
    switch (type) {
      case "combo":
        return "🔧"; // Wrench for combo assemblies
      case "unit":
        return "📦"; // Package for unit assembly
      case "overall":
        return "🏗️"; // Building for overall assembly
      default:
        return "⚙️";
    }
  }

  function getOverallAssembly(
    list: GeneratedAssembly[]
  ): GeneratedAssembly | null {
    return list.find((a) => a.type === "overall") ?? null;
  }

  function getUnitAssembly(
    list: GeneratedAssembly[]
  ): GeneratedAssembly | null {
    return list.find((a) => a.type === "unit") ?? null;
  }

  function getCombosInUnitOrder(
    list: GeneratedAssembly[],
    unit: GeneratedAssembly | null
  ): GeneratedAssembly[] {
    if (
      unit &&
      Array.isArray((unit as any).children) &&
      (unit as any).children.length
    ) {
      const idToAssembly = new Map(list.map((a) => [a.id, a] as const));
      return (unit as any).children
        .map((id: number) => idToAssembly.get(id))
        .filter(Boolean) as GeneratedAssembly[];
    }
    // Fallback to creation order
    return list.filter((a) => a.type === "combo");
  }

  // Derived ordered assemblies for display
  $: overallAssembly = getOverallAssembly(templateProject.generatedAssemblies);
  $: unitAssembly = getUnitAssembly(templateProject.generatedAssemblies);
  $: orderedCombos = getCombosInUnitOrder(
    templateProject.generatedAssemblies,
    unitAssembly
  );

  // Create ordered list for table display: Overall -> Unit -> Combos
  $: orderedAssemblies = [
    ...(overallAssembly ? [overallAssembly] : []),
    ...(unitAssembly ? [unitAssembly] : []),
    ...orderedCombos,
  ];

  // Load product groups and run data on mount
  onMount(async () => {
    console.log("🔍 TEMPLATE PROJECT:", templateProject);
    console.log(
      "🔍 GENERATED ASSEMBLIES:",
      templateProject.generatedAssemblies
    );

    // Log all combo assembly names
    const comboAssemblies = templateProject.generatedAssemblies.filter(
      (a) => a.type === "combo"
    );
    console.log(
      "🔍 COMBO ASSEMBLIES:",
      comboAssemblies.map((a) => ({
        name: a.name,
        extractedName: a.name
          .replace(/^_/, "")
          .replace(/, [A-Z0-9]+$/, "")
          .trim(),
      }))
    );

    // Load product groups first
    await fetchProductGroups();

    // Load project plans and run revisions with proper error handling
    try {
      await Promise.all([fetchProjectPlans(), fetchRunRevisions()]);
    } catch (error) {
      console.error("Error loading project/run data:", error);
    }
  });

  async function fetchProductGroups() {
    loadingProductGroups = true;
    try {
      const response = await fetch(
        "/api/postgres/revs/file/content?datatype=productGroup&_env=production"
      );
      if (response.ok) {
        const responseData = await response.json();
        console.log("🔍 RAW API RESPONSE:", responseData);

        // Extract the product groups from the nested structure
        if (
          responseData.success &&
          responseData.data?.datatypes?.productGroup
        ) {
          baseProductGroups = responseData.data.datatypes.productGroup;
          productGroups = { ...baseProductGroups }; // Start with all groups
          console.log("🔍 EXTRACTED PRODUCT GROUPS:", productGroups);
          console.log(
            "🔍 Number of product groups:",
            Object.keys(productGroups).length
          );

          // Log a sample product group to see the structure
          const sampleKey = Object.keys(productGroups)[0];
          if (sampleKey) {
            console.log(
              "🔍 SAMPLE PRODUCT GROUP:",
              sampleKey,
              productGroups[sampleKey]
            );
          }
        } else {
          console.error("Unexpected API response structure:", responseData);
          toast.error("Unexpected API response format");
        }
      } else {
        console.error("Failed to fetch product groups:", response.statusText);
        toast.error("Failed to load product groups");
      }
    } catch (error) {
      console.error("Error fetching product groups:", error);
      toast.error("Error loading product groups");
    } finally {
      loadingProductGroups = false;
    }
  }

  async function fetchProjectPlans() {
    try {
      // Check if CoverApi is available
      if (typeof CoverApi === "undefined") {
        console.log("CoverApi not available yet, skipping project plans fetch");
        return;
      }

      const result = await CoverApi.Postgres.$revs_file_content({
        params: { datatype: "projectPlan" },
      });
      if (result.error) {
        console.error("Error fetching project plans:", result.error);
        projectPlans.set([]);
      } else {
        const plans = Object.entries(result.data.datatypes.projectPlan).map(
          ([key, value]: [string, any]) => {
            // Safely extract runId from buildings object
            const buildings = value?.content?.buildings || {};

            // Find the first building that has a run with runId
            let runId = null;
            for (const buildingKey in buildings) {
              const building = buildings[buildingKey];
              if (building?.run?.runId) {
                runId = building.run.runId;
                break;
              }
            }

            return {
              id: key,
              name: key,
              runId,
            };
          }
        );
        projectPlans.set(plans);

        // If template project has a project plan ID, select it
        if (templateProject.projectPlanId) {
          selectedProjectPlanId.set(templateProject.projectPlanId);
        }
      }
    } catch (error) {
      console.error("Error fetching project plans:", error);
      projectPlans.set([]);
    }
  }

  async function fetchRunRevisions() {
    try {
      // Check if CoverApi is available
      if (typeof CoverApi === "undefined") {
        console.log("CoverApi not available yet, skipping run revisions fetch");
        return;
      }

      // For now, skip run revisions due to API issues - user can input run ID manually
      console.log("Skipping run revisions fetch - use manual run ID input");
      runRevisions.set([]);
    } catch (error) {
      console.error("Error fetching run revisions:", error);
      runRevisions.set([]);
    }
  }

  async function fetchRunData(runId: string) {
    if (!runId) return;

    // Check if CoverApi is available
    if (typeof CoverApi === "undefined") {
      console.error("CoverApi not available");
      toast.error("API not available yet");
      return;
    }

    loadingRuns = true;
    try {
      const result = await CoverApi.Bob.run({
        params: {
          id: runId,
          usecase: "cadGeneration",
        },
      });

      runData.set(result);

      // Filter product groups based on run data
      filterProductGroupsByRun(result);

      toast.success(`Run data loaded: ${runId}`);
    } catch (error) {
      console.error("Error fetching run data:", error);
      toast.error("Failed to load run data");
    } finally {
      loadingRuns = false;
    }
  }

  function filterProductGroupsByRun(runResponse: RunApiResponse | null) {
    if (!runResponse?.data?.data?.outputs) {
      // No run data, show all product groups
      productGroups = { ...baseProductGroups };
      return;
    }

    const usedProductGroups: Record<string, any> = {};
    const outputs = runResponse.data.data.outputs;

    // Find all product groups used in the run
    outputs.forEach((output: any) => {
      const pgData = output.properties?.productGroup;
      if (pgData && pgData.filename) {
        const filename = pgData.filename;
        if (baseProductGroups[filename]) {
          if (!usedProductGroups[filename]) {
            usedProductGroups[filename] = { ...baseProductGroups[filename] };

            // Filter configurations to only show those used in the run
            if (usedProductGroups[filename].content?.configurations) {
              const usedConfigs: Record<string, any> = {};

              // Find the specific configuration used
              if (pgData.itemRevision) {
                const configKey = Object.keys(
                  usedProductGroups[filename].content.configurations
                ).find((key) => key.includes(pgData.itemRevision));

                if (configKey) {
                  usedConfigs[configKey] =
                    usedProductGroups[filename].content.configurations[
                      configKey
                    ];
                }
              }

              usedProductGroups[filename].content.configurations = usedConfigs;
            }
          }
        }
      }
    });

    productGroups = usedProductGroups;
    console.log("🔍 FILTERED PRODUCT GROUPS BY RUN:", productGroups);
  }

  // Mapping from shorthand keys to full combo assembly names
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
    roofCombo: "ROOF COMBO ASM",
    siteUtilitiesCombo: "SITE UTILITIES COMBO ASM",
    supplyPlumbingCombo: "SUPPLY PLUMBING COMBO ASM",
    unplacedItemsCombo: "UNPLACED ITEMS COMBO ASM",
    vSystemExteriorCombo: "VSYSTEM EXTERIOR COMBO ASM",
    vSystemInteriorCombo: "VSYSTEM INTERIOR COMBO ASM",
    wallTileCombo: "WALL TILE COMBO ASM",
    wastePlumbingCombo: "WASTE PLUMBING COMBO ASM",
  };

  // Get product groups for a combo assembly (always returns all matches)
  function getProductGroupsForAssembly(assembly: GeneratedAssembly) {
    if (assembly.type !== "combo") return [];

    // Extract the combo assembly name from the generated assembly name
    // e.g., "AC ELECTRICAL COMBO ASM, CS446" -> "AC ELECTRICAL COMBO ASM"
    const comboName = assembly.name
      .replace(/^_/, "") // Remove leading underscore
      .replace(/, [A-Z0-9]+$/, "") // Remove instance suffix like ", CS446"
      .trim();

    const matchingGroups: Array<{ name: string; data: any; usageData?: any }> =
      [];
    const currentUsageCounts = $usageCounts; // Get current value

    for (const [groupName, groupData] of Object.entries(productGroups)) {
      const content = (groupData as any)?.content;
      const comboAssemblyKey = content?.comboAssembly;
      const mappedComboName = comboAssemblyKey
        ? comboAssemblyMap[comboAssemblyKey]
        : null;

      // Map the shorthand key to the full combo assembly name
      if (
        comboAssemblyKey &&
        comboAssemblyMap[comboAssemblyKey] === comboName
      ) {
        // Include usage data if available
        const usageData = currentUsageCounts[groupName];

        matchingGroups.push({
          name: groupName,
          data: groupData,
          usageData,
        });
      }
    }

    return matchingGroups;
  }

  function toggleAssemblyExpansion(assemblyId: number) {
    if (expandedAssemblies.has(assemblyId)) {
      expandedAssemblies.delete(assemblyId);
    } else {
      expandedAssemblies.add(assemblyId);
    }
    expandedAssemblies = new Set(expandedAssemblies); // Trigger reactivity
  }

  function getConfigurationCount(productGroupData: any): number {
    return Object.keys(productGroupData?.content?.configurations || {}).length;
  }

  // Build state tracking
  let buildingConfigurations = new Set<string>();

  async function buildConfiguration(
    assembly: GeneratedAssembly,
    productGroupName: string,
    configurationKey: string,
    configurationData: any
  ) {
    const buildKey = `${assembly.id}-${productGroupName}-${configurationKey}`;

    if (buildingConfigurations.has(buildKey)) return;

    buildingConfigurations.add(buildKey);
    buildingConfigurations = new Set(buildingConfigurations); // Trigger reactivity

    try {
      const { itemId, revision } = configurationData.properties;

      // Get world position from run data if available
      let worldPosition = [0, 0, 0]; // Default position
      if ($runData?.data?.data?.outputs) {
        const matchingOutput = $runData.data.data.outputs.find(
          (output: any) => {
            const pgData = output.properties?.productGroup;
            return pgData?.itemRevision === `${itemId}\\${revision}`;
          }
        );

        if (matchingOutput?.properties?.worldPosition) {
          worldPosition = matchingOutput.properties.worldPosition;
        }
      }

      // PATCH request to insert component into existing assembly
      const patchResponse = await fetch(
        `/api/atlantis/assembly/${assembly.teamcenterID}?_env=local`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            operation: "addComponent",
            component: {
              itemId,
              revision,
              worldPosition,
              xform: [
                1,
                0,
                0,
                0,
                0,
                1,
                0,
                0,
                0,
                0,
                1,
                0,
                worldPosition[0],
                worldPosition[1],
                worldPosition[2],
                1,
              ],
            },
          }),
        }
      );

      if (patchResponse.ok) {
        const result = await patchResponse.json();
        toast.success(
          `Successfully added ${productGroupName} (${itemId}) to ${formatAssemblyName(assembly)}`
        );
        console.log("✅ Component added:", result);
      } else {
        const errorText = await patchResponse.text();
        throw new Error(
          `Failed to add component: ${patchResponse.status} ${errorText}`
        );
      }
    } catch (error) {
      console.error("❌ Build error:", error);
      toast.error(
        `Failed to build ${productGroupName}: ${error instanceof Error ? error.message : "Unknown error"}`
      );
    } finally {
      buildingConfigurations.delete(buildKey);
      buildingConfigurations = new Set(buildingConfigurations); // Trigger reactivity
    }
  }

  async function copyTcIdsOrdered() {
    const lines: string[] = [];
    if (overallAssembly?.teamcenterID)
      lines.push(overallAssembly.teamcenterID + ",");
    if (unitAssembly?.teamcenterID) lines.push(unitAssembly.teamcenterID + ",");
    for (const combo of orderedCombos) {
      if (combo.teamcenterID) lines.push(combo.teamcenterID + ",");
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success("TC IDs copied in hierarchical order");
    } catch (e) {
      toast.error("Failed to copy TC IDs");
    }
  }

  async function copyAllTcIds() {
    const tcIds = templateProject.generatedAssemblies
      .map((assembly) => assembly.teamcenterID)
      .filter(Boolean)
      .join(", ");

    try {
      await navigator.clipboard.writeText(tcIds);
      toast.success("All TC IDs copied to clipboard");
    } catch (e) {
      toast.error("Failed to copy TC IDs");
    }
  }

  async function copyAssemblyNames() {
    const names = orderedAssemblies
      .map((assembly) => formatAssemblyName(assembly))
      .join("\n");

    try {
      await navigator.clipboard.writeText(names);
      toast.success("Assembly names copied to clipboard");
    } catch (e) {
      toast.error("Failed to copy assembly names");
    }
  }

  async function copyAssemblyNamesWithProductGroups() {
    const lines: string[] = [];

    for (const assembly of orderedAssemblies) {
      // Add the assembly name as a markdown header
      lines.push(`## ${formatAssemblyName(assembly)}`);

      // For combo assemblies, add their product groups as a list
      if (assembly.type === "combo") {
        const matchingGroups = getProductGroupsForAssembly(assembly);
        const filteredMatchingGroups = showOnlyUsedInRun
          ? matchingGroups.filter((g) => g.usageData)
          : matchingGroups;

        if (filteredMatchingGroups.length > 0) {
          for (const { name } of filteredMatchingGroups) {
            lines.push(`- ${name}`);
          }
        } else {
          lines.push("- *No product groups*");
        }
      } else {
        // For overall and unit assemblies, indicate their role
        if (assembly.type === "overall") {
          lines.push("- *Root assembly containing unit assembly*");
        } else if (assembly.type === "unit") {
          lines.push(
            `- *Container for ${orderedCombos.length} combo assemblies*`
          );
        }
      }

      // Add empty line between assemblies for better readability
      lines.push("");
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success("Assembly names with product groups copied as Markdown");
    } catch (e) {
      toast.error("Failed to copy assembly names with product groups");
    }
  }
</script>

<svelte:head>
  <title>Project {projectId} - Assembly Layers | Template Builder</title>
</svelte:head>

<div class="container mx-auto p-6 max-w-7xl">
  <!-- Header -->
  <div class="mb-8">
    <div class="flex items-center gap-2 text-sm text-gray-600 mb-2">
      <a href="/template-builder" class="hover:text-blue-600"
        >Template Builder</a
      >
      <span>→</span>
      <span class="font-medium">Project {projectId}</span>
    </div>

    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-3xl font-bold text-gray-900">
          {templateProject.instanceName} Assembly Layers
        </h1>
        <p class="text-gray-600 mt-1">
          Template project with {templateProject.generatedAssemblies.length} generated
          assemblies
        </p>
      </div>

      <div class="flex items-center gap-2">
        <span
          class="px-3 py-1 text-sm rounded-full
          {templateProject.creationStatus === 'completed'
            ? 'bg-green-100 text-green-800'
            : templateProject.creationStatus === 'failed'
              ? 'bg-red-100 text-red-800'
              : templateProject.creationStatus === 'in_progress'
                ? 'bg-yellow-100 text-yellow-800'
                : 'bg-gray-100 text-gray-800'}"
        >
          {templateProject.creationStatus}
        </span>
      </div>
    </div>
  </div>

  <!-- Project Info Card -->
  <div class="bg-white rounded-lg shadow-sm border p-6 mb-6">
    <h2 class="text-lg font-semibold text-gray-900 mb-4">
      Project Information
    </h2>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div>
        <dt class="text-sm font-medium text-gray-500">Instance Name</dt>
        <dd class="mt-1 text-sm text-gray-900">
          {templateProject.instanceName}
        </dd>
      </div>
      <div>
        <dt class="text-sm font-medium text-gray-500">Grid Template ID</dt>
        <dd class="mt-1 text-sm text-gray-900">
          {templateProject.gridTemplateId}
        </dd>
      </div>
      <div>
        <dt class="text-sm font-medium text-gray-500">Created</dt>
        <dd class="mt-1 text-sm text-gray-900">
          {new Date(templateProject.createdAt).toLocaleDateString()}
        </dd>
      </div>
    </div>
    {#if templateProject.notes}
      <div class="mt-4">
        <dt class="text-sm font-medium text-gray-500">Notes</dt>
        <dd class="mt-1 text-sm text-gray-900">{templateProject.notes}</dd>
      </div>
    {/if}
  </div>

  <!-- Run Selection Bar -->
  <div class="bg-white rounded-lg shadow-sm border p-4 mb-6">
    <div class="flex items-center justify-between">
      <h2 class="text-lg font-semibold text-gray-900 mb-4">Run Selection</h2>
      {#if templateProject.projectPlanId}
        <div class="text-sm text-gray-600">
          Associated with project plan: {templateProject.projectPlanId}
        </div>
      {:else}
        <div class="text-sm text-gray-500">
          Enter a run ID to analyze which product groups were actually generated
        </div>
      {/if}
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <ProjectPlanSelector
          {projectPlans}
          {selectedProjectPlanId}
          disabled={false}
        />
      </div>
      <div>
        <label
          for="manual-run-id"
          class="block text-sm font-medium text-gray-700 mb-2"
        >
          Enter Run ID to Analyze
        </label>
        <div class="flex gap-2">
          <input
            id="manual-run-id"
            type="text"
            placeholder="e.g., run_20241220_143022"
            class="block w-full rounded-md border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-blue-500"
            bind:value={$overrideRunId}
          />
          <button
            type="button"
            class="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md disabled:opacity-50"
            disabled={!$overrideRunId || loadingRuns}
            on:click={() => $overrideRunId && fetchRunData($overrideRunId)}
          >
            {#if loadingRuns}
              Loading...
            {:else}
              Load Run
            {/if}
          </button>
        </div>
        <div class="mt-1 text-xs text-gray-500">
          You can find run IDs in the PGD page or from recent runs in your
          project
        </div>
        {#if $runData}
          <div class="mt-2 text-sm text-green-600">
            ✓ Run loaded: {$overrideRunId}
          </div>
        {/if}
      </div>
    </div>
  </div>

  <!-- Action Bar -->
  <div class="bg-white rounded-lg shadow-sm border p-4 mb-6">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-3">
        <h2 class="text-lg font-semibold text-gray-900">Assembly Layers</h2>
        {#if loadingProductGroups}
          <div class="flex items-center gap-2 text-sm text-blue-600">
            <svg class="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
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
            Loading product groups...
          </div>
        {/if}
        {#if loadingRuns}
          <div class="flex items-center gap-2 text-sm text-orange-600">
            <svg class="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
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
            Loading run data...
          </div>
        {/if}
        {#if $usageCounts && Object.keys($usageCounts).length > 0}
          <div class="text-sm text-green-600 bg-green-50 px-2 py-1 rounded">
            Run loaded: {Object.keys($usageCounts).length} product groups used
          </div>
          <button
            type="button"
            class="px-3 py-1 text-sm font-medium rounded border transition-colors
              {showOnlyUsedInRun
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}"
            on:click={() => (showOnlyUsedInRun = !showOnlyUsedInRun)}
          >
            {showOnlyUsedInRun ? "Show All" : "Show Only Used in Run"}
          </button>
        {/if}
      </div>
      <div class="flex gap-2">
        <button
          type="button"
          class="px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md border"
          on:click={copyAssemblyNames}
        >
          Copy Names
        </button>
        <button
          type="button"
          class="px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md border"
          on:click={copyAssemblyNamesWithProductGroups}
        >
          Copy Names + Product Groups
        </button>
        <button
          type="button"
          class="px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md border"
          on:click={copyAllTcIds}
        >
          Copy All TC IDs
        </button>
        <button
          type="button"
          class="px-3 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
          on:click={copyTcIdsOrdered}
        >
          Copy Ordered TC IDs
        </button>
      </div>
    </div>
  </div>

  <!-- Assembly Layers Table -->
  <div class="bg-white rounded-lg shadow-sm border overflow-hidden">
    <div class="overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200 table-fixed">
        <thead class="bg-gray-50">
          <tr>
            <th
              class="w-16 px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
            >
              #
            </th>
            <th
              class="w-24 px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
            >
              Type
            </th>
            <th
              class="w-80 px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
            >
              Assembly Name
            </th>
            <th
              class="w-32 px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
            >
              Teamcenter ID
            </th>
            <th
              class="w-20 px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
            >
              Revision
            </th>
            <th
              class="w-24 px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
            >
              Created
            </th>
            <th
              class="w-24 px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
            >
              Hierarchy
            </th>
            <th
              class="w-32 px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
            >
              Product Groups
            </th>
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
          {#each orderedAssemblies as assembly, index}
            <tr class="hover:bg-gray-50 transition-colors">
              <!-- Index -->
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {index + 1}
              </td>

              <!-- Type -->
              <td class="px-6 py-4 whitespace-nowrap">
                <div class="flex items-center gap-2">
                  <span class="text-lg"
                    >{getAssemblyTypeIcon(assembly.type)}</span
                  >
                  <span
                    class="px-2 py-1 text-xs font-medium rounded border {getAssemblyTypeColor(
                      assembly.type
                    )}"
                  >
                    {assembly.type.toUpperCase()}
                  </span>
                </div>
              </td>

              <!-- Assembly Name -->
              <td class="px-6 py-4">
                <div class="text-sm font-medium text-gray-900 break-all">
                  {formatAssemblyName(assembly)}
                </div>
                {#if assembly.type !== "combo"}
                  <div class="text-xs text-gray-500 mt-1">
                    {assembly.type === "overall"
                      ? "Contains unit assembly"
                      : assembly.type === "unit"
                        ? `Contains ${orderedCombos.length} combo assemblies`
                        : ""}
                  </div>
                {/if}
              </td>

              <!-- Teamcenter ID -->
              <td class="px-6 py-4 whitespace-nowrap">
                <code
                  class="px-2 py-1 text-sm font-mono bg-gray-100 border rounded"
                >
                  {assembly.teamcenterID}
                </code>
              </td>

              <!-- Revision -->
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                {assembly.revision}
              </td>

              <!-- Created -->
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {new Date(assembly.createdAt).toLocaleDateString()}
              </td>

              <!-- Hierarchy -->
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {#if assembly.type === "overall"}
                  <span class="text-purple-600 font-medium">Root</span>
                {:else if assembly.type === "unit"}
                  <span class="text-green-600">→ Overall</span>
                {:else if assembly.type === "combo"}
                  <span class="text-blue-600">→ Unit</span>
                {/if}
              </td>

              <!-- Product Groups -->
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {#if assembly.type === "combo"}
                  {#if loadingProductGroups}
                    <div class="flex items-center gap-2">
                      <svg
                        class="animate-spin h-4 w-4 text-gray-400"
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
                      <span class="text-xs text-gray-400">Loading...</span>
                    </div>
                  {:else}
                    {@const matchingGroups =
                      getProductGroupsForAssembly(assembly)}
                    {@const filteredMatchingGroups = showOnlyUsedInRun
                      ? matchingGroups.filter((g) => g.usageData)
                      : matchingGroups}
                    {#if filteredMatchingGroups.length > 0}
                      <button
                        type="button"
                        class="flex items-center gap-2 px-2 py-1 text-xs bg-blue-50 text-blue-700 rounded hover:bg-blue-100"
                        on:click={() => toggleAssemblyExpansion(assembly.id)}
                      >
                        <span
                          class="transform transition-transform {expandedAssemblies.has(
                            assembly.id
                          )
                            ? 'rotate-90'
                            : ''}"
                        >
                          ▶
                        </span>
                        {filteredMatchingGroups.length} product group{filteredMatchingGroups.length >
                        1
                          ? "s"
                          : ""}{showOnlyUsedInRun &&
                        $usageCounts &&
                        Object.keys($usageCounts).length > 0
                          ? " (used in run)"
                          : ""}
                      </button>
                    {:else}
                      <span class="text-xs text-gray-400"
                        >No product groups</span
                      >
                    {/if}
                  {/if}
                {:else}
                  <span class="text-xs text-gray-400">—</span>
                {/if}
              </td>
            </tr>

            <!-- Collapsible Product Groups Row -->
            {#if assembly.type === "combo" && expandedAssemblies.has(assembly.id)}
              {@const matchingGroups = getProductGroupsForAssembly(assembly)}
              {@const filteredMatchingGroups = showOnlyUsedInRun
                ? matchingGroups.filter((g) => g.usageData)
                : matchingGroups}
              {#if filteredMatchingGroups.length > 0}
                <tr
                  class="bg-blue-50 animate-in slide-in-from-top-2 duration-200"
                >
                  <td colspan="8" class="px-6 py-4">
                    <div class="space-y-3 max-w-full overflow-hidden">
                      <h4 class="text-sm font-medium text-blue-900 mb-2">
                        Product Groups for {formatAssemblyName(assembly)}:
                      </h4>
                      {#each filteredMatchingGroups as { name, data, usageData }}
                        <div
                          class="bg-white rounded border p-3 {usageData
                            ? 'ring-2 ring-blue-200 bg-blue-50'
                            : ''}"
                        >
                          <div class="flex items-center justify-between mb-2">
                            <h5
                              class="text-sm font-medium text-gray-900 truncate flex-1 mr-4"
                            >
                              {name}
                              {#if usageData}
                                <span
                                  class="ml-2 text-xs text-blue-600 font-medium"
                                >
                                  ✓ Used in run
                                </span>
                              {/if}
                            </h5>
                            <div class="flex items-center gap-2 flex-shrink-0">
                              <span
                                class="px-2 py-1 text-xs bg-gray-100 text-gray-600 rounded whitespace-nowrap"
                              >
                                {data.content?.system || "Unknown System"}
                              </span>
                              <span
                                class="px-2 py-1 text-xs bg-green-100 text-green-700 rounded whitespace-nowrap"
                              >
                                {getConfigurationCount(data)} configurations
                              </span>
                            </div>
                          </div>
                          {#if data.content?.description}
                            <p class="text-xs text-gray-600 mb-2">
                              {data.content.description}
                            </p>
                          {/if}
                          <div class="text-xs text-gray-500">
                            <strong>Prefix:</strong>
                            {data.content?.prefix || "N/A"} •
                            <strong>Combo Assembly:</strong>
                            {comboAssemblyMap[data.content?.comboAssembly] ||
                              data.content?.comboAssembly ||
                              "N/A"}
                          </div>
                          {#if data.content?.parameters}
                            <div class="mt-2 text-xs">
                              <strong class="text-gray-700">Parameters:</strong>
                              <div class="mt-1 flex flex-wrap gap-1">
                                {#each Object.entries(data.content.parameters) as [paramName, paramData]}
                                  <span
                                    class="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs"
                                  >
                                    {paramName}: {Array.isArray(
                                      paramData.values
                                    )
                                      ? paramData.values.join(", ")
                                      : "N/A"}
                                  </span>
                                {/each}
                              </div>
                            </div>
                          {/if}

                          <!-- Enhanced Usage Information from Run Data -->
                          {#if usageData}
                            <div class="mt-3 border-t pt-3">
                              <div class="bg-blue-50 p-3 rounded">
                                <div class="flex justify-between items-start">
                                  <div>
                                    <div
                                      class="text-sm font-medium text-blue-900 mb-1"
                                    >
                                      Run Usage Statistics:
                                    </div>
                                    <div class="text-sm text-blue-800">
                                      Used {usageData.total} times total
                                    </div>
                                    {#if usageData.direct > 0}
                                      <div class="text-xs text-blue-700 mt-1">
                                        • {usageData.direct} direct instances
                                      </div>
                                    {/if}
                                    {#if usageData.partRecipe > 0}
                                      <div class="text-xs text-blue-700 mt-1">
                                        • {usageData.partRecipe} via part recipes
                                      </div>
                                    {/if}
                                  </div>
                                  <div
                                    class="text-xs text-blue-600 bg-blue-100 px-2 py-1 rounded"
                                  >
                                    ✓ In Run
                                  </div>
                                </div>
                                {#if usageData.items.size > 0}
                                  <div class="mt-2 text-xs text-blue-700">
                                    <strong>Generated items:</strong>
                                    <div
                                      class="mt-1 flex flex-wrap gap-1 max-h-16 overflow-y-auto"
                                    >
                                      {#each Array.from(usageData.items).slice(0, 10) as item}
                                        <span
                                          class="px-1 py-0.5 bg-blue-100 text-blue-800 rounded text-xs"
                                        >
                                          {item}
                                        </span>
                                      {/each}
                                      {#if usageData.items.size > 10}
                                        <span class="text-blue-600">
                                          +{usageData.items.size - 10} more...
                                        </span>
                                      {/if}
                                    </div>
                                  </div>
                                {/if}
                              </div>
                            </div>
                          {/if}
                        </div>
                      {/each}
                    </div>
                  </td>
                </tr>
              {/if}
            {/if}
          {/each}
        </tbody>
      </table>
    </div>
  </div>

  <!-- Assembly Hierarchy Visualization -->
  {#if orderedAssemblies.length > 0}
    <div class="mt-8 bg-white rounded-lg shadow-sm border p-6">
      <h2 class="text-lg font-semibold text-gray-900 mb-4">
        Assembly Hierarchy
      </h2>
      <div
        class="text-sm font-mono bg-gray-50 p-4 rounded border overflow-x-auto"
      >
        {#if overallAssembly}
          <div class="text-purple-600 font-bold">
            📁 {formatAssemblyName(overallAssembly)}
            <span class="text-gray-500">({overallAssembly.teamcenterID})</span>
          </div>
          {#if unitAssembly}
            <div class="ml-4 mt-1 text-green-600 font-bold">
              ├─ 📦 {formatAssemblyName(unitAssembly)}
              <span class="text-gray-500">({unitAssembly.teamcenterID})</span>
            </div>
            {#each orderedCombos as combo, index}
              <div class="ml-8 mt-0.5 text-blue-600">
                {index === orderedCombos.length - 1 ? "└─" : "├─"} 🔧 {formatAssemblyName(
                  combo
                )}
                <span class="text-gray-500">({combo.teamcenterID})</span>
              </div>
            {/each}
          {/if}
        {/if}
      </div>
    </div>
  {/if}

  <!-- Statistics -->
  <div class="mt-8 grid grid-cols-1 md:grid-cols-4 gap-4">
    <div class="bg-white rounded-lg shadow-sm border p-4">
      <div class="flex items-center">
        <div class="flex-shrink-0">
          <span class="text-2xl">📊</span>
        </div>
        <div class="ml-3">
          <p class="text-sm font-medium text-gray-500">Total Assemblies</p>
          <p class="text-2xl font-semibold text-gray-900">
            {templateProject.generatedAssemblies.length}
          </p>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow-sm border p-4">
      <div class="flex items-center">
        <div class="flex-shrink-0">
          <span class="text-2xl">🔧</span>
        </div>
        <div class="ml-3">
          <p class="text-sm font-medium text-gray-500">Combo Assemblies</p>
          <p class="text-2xl font-semibold text-blue-600">
            {orderedCombos.length}
          </p>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow-sm border p-4">
      <div class="flex items-center">
        <div class="flex-shrink-0">
          <span class="text-2xl">📦</span>
        </div>
        <div class="ml-3">
          <p class="text-sm font-medium text-gray-500">Unit Assemblies</p>
          <p class="text-2xl font-semibold text-green-600">
            {unitAssembly ? 1 : 0}
          </p>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow-sm border p-4">
      <div class="flex items-center">
        <div class="flex-shrink-0">
          <span class="text-2xl">🏗️</span>
        </div>
        <div class="ml-3">
          <p class="text-sm font-medium text-gray-500">Overall Assemblies</p>
          <p class="text-2xl font-semibold text-purple-600">
            {overallAssembly ? 1 : 0}
          </p>
        </div>
      </div>
    </div>
  </div>
</div>
