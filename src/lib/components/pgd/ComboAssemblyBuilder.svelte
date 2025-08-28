<script lang="ts">
  import { onMount } from "svelte";
  import { toast } from "svelte-sonner";
  import { placementMatrix2D as placementMatrix } from "$lib/combo-parts";

  export let productGroupsData: any = null;
  export let runData: any = null;
  export let currentProject: any = null;
  export let configUsageCounts: any = {};
  export let csysData: any[] = [];
  export let templateProject: import("$lib/types").TemplateProject | null =
    null;

  let loading = false;
  let error: string | null = null;
  let buildingCombo: string | null = null;
  let assembliesData: any[] = [];

  // Mapping from comboAssembly key to canonical assembly name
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

  // Group product groups by their comboAssembly configuration
  $: comboGroups = groupProductGroupsByCombo(productGroupsData, runData);

  // Fetch assemblies data
  async function fetchAssemblies() {
    try {
      const projectId = currentProject?.projectId;
      const url = projectId
        ? `/api/db/assemblies?projectId=${encodeURIComponent(projectId)}`
        : "/api/db/assemblies";

      const response = await fetch(url);
      const data = await response.json();
      assembliesData = Array.isArray(data) ? data : [];
      console.log(`[COMBO] Loaded ${assembliesData.length} assemblies`);
    } catch (err) {
      console.error("[COMBO] Failed to fetch assemblies:", err);
      assembliesData = [];
    }
  }

  function findTemplateComboAssembly(
    comboKey?: string,
    comboAssemblyName?: string
  ) {
    if (!templateProject?.generatedAssemblies) return null;
    const targetName = resolveComboAssemblyName(comboKey, comboAssemblyName);
    return (
      templateProject.generatedAssemblies.find(
        (a) =>
          a.type === "combo" &&
          (a.name === targetName || a.name.startsWith(`${targetName},`))
      ) || null
    );
  }

  async function handleBuildComboIntoTemplate(
    comboKey: string,
    comboGroup: any
  ) {
    if (buildingCombo) return;
    const target = findTemplateComboAssembly(
      comboGroup.comboAssembly,
      comboGroup.comboAssemblyName
    );
    if (!target?.teamcenterID) {
      toast.error(
        `No template assembly found for ${comboGroup.comboAssemblyName}`
      );
      return;
    }
    buildingCombo = comboKey;
    try {
      const parts: Array<{
        itemId: string;
        revision: string;
        xform: number[];
      }> = [];
      for (const productGroup of comboGroup.productGroups) {
        for (const configData of productGroup.configurations) {
          const itemId = extractItemIdFromKey(configData.configId);
          const revision = extractRevisionFromKey(configData.configId);
          const csysStatus = getConfigCsysStatus(itemId, revision);
          if (csysStatus.status === "no-data") {
            toast.error(`Missing CSYS for ${itemId} Rev ${revision}.`);
            continue;
          }
          for (const instance of configData.instances) {
            let position: [number, number] | null = null;
            let rotation = 0;
            if (instance.geometry?.coordinates) {
              if (instance.geometry.type === "point") {
                position = [
                  instance.geometry.coordinates[0],
                  instance.geometry.coordinates[1],
                ];
              } else if (instance.geometry.type === "polygon") {
                const coords =
                  instance.geometry.coordinates[0] ||
                  instance.geometry.coordinates;
                if (coords && coords.length > 0) {
                  const x =
                    coords.reduce((sum: number, c: number[]) => sum + c[0], 0) /
                    coords.length;
                  const y =
                    coords.reduce((sum: number, c: number[]) => sum + c[1], 0) /
                    coords.length;
                  position = [x, y];
                }
              }
            }
            if (instance.properties?.rotation !== undefined)
              rotation = instance.properties.rotation;
            if (!position) continue;
            const xform = placementMatrix({
              properties: {
                rotation,
                name: instance.properties?.name || `${itemId}_${revision}`,
                filename: "CONFIG",
                itemId,
                revision,
              },
              geometry: { type: "point", coordinates: position },
            });
            parts.push({ itemId, revision, xform });
          }
        }
      }
      if (parts.length === 0) {
        toast.error("No parts available to place in template combo assembly");
        return;
      }
      const resp = await fetch(`/api/atlantis/assembly?_env=local`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assemblyItemId: target.teamcenterID,
          assemblyRevision: target.revision ?? "00",
          parts,
        }),
      });
      if (!resp.ok) {
        const msg = await resp.text();
        throw new Error(`Add components failed: ${resp.status} ${msg}`);
      }
      toast.success(
        `Placed ${parts.length} parts into ${comboGroup.comboAssemblyName}`
      );
      await fetchAssemblies();
    } catch (err) {
      console.error("[COMBO] Template combo build failed", err);
      toast.error(
        `Combo build failed: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    } finally {
      buildingCombo = null;
    }
  }

  // Group product groups by their comboAssembly configuration
  function groupProductGroupsByCombo(pgData: any, runData: any) {
    if (!pgData?.datatypes?.productGroup) {
      return {};
    }

    const outputs: any[] = runData?.data?.data?.outputs ?? [];

    const comboGroups: Record<
      string,
      {
        comboAssembly: string;
        comboAssemblyName: string;
        productGroups: Array<{
          name: string;
          data: any;
          configurations: Array<{
            configId: string;
            config: any;
            instances: any[];
          }>;
        }>;
      }
    > = {};

    Object.entries(pgData.datatypes.productGroup).forEach(
      ([pgName, pg]: [string, any]) => {
        const comboAssembly: string | undefined = pg.content?.comboAssembly;
        const comboAssemblyName: string | undefined =
          pg.content?.comboAssemblyName;
        if (!comboAssembly) return; // only rely on key

        if (!comboGroups[comboAssembly]) {
          comboGroups[comboAssembly] = {
            comboAssembly,
            comboAssemblyName: resolveComboAssemblyName(
              comboAssembly,
              comboAssemblyName
            ),
            productGroups: [],
          };
        }

        const configurations: any[] = [];
        const cfgs = pg.content?.configurations || {};
        Object.entries(cfgs).forEach(([configId, config]: [string, any]) => {
          const instances = outputs.filter(
            (o: any) => o.properties?.productGroup?.itemRevision === configId
          );
          configurations.push({ configId, config, instances });
        });

        if (configurations.length > 0) {
          comboGroups[comboAssembly].productGroups.push({
            name: pgName,
            data: pg,
            configurations,
          });
        }
      }
    );

    // Keep groups even if instances are zero; they still belong to the combo
    return comboGroups;
  }

  // Extract item ID and revision from configuration key
  function extractItemIdFromKey(configKey: string): string {
    const parts = configKey.split("\\");
    return parts.length >= 1 ? parts[0] : "unknown";
  }

  function extractRevisionFromKey(configKey: string): string {
    const parts = configKey.split("\\");
    return parts.length === 2 && parts[1] !== "" ? parts[1] : "00";
  }

  // Get CSYS status for a configuration
  function getConfigCsysStatus(itemId: string, revision: string) {
    if (!csysData || csysData.length === 0) {
      return { status: "no-data", label: "NO CSYS" };
    }

    // First try to find exact match
    const exactMatch = csysData.find(
      (entry: any) => entry.itemId === itemId && entry.revision === revision
    );
    if (exactMatch) {
      if (exactMatch.finalized) {
        return { status: "finalized", label: "Finalized" };
      }
      return { status: "saved", label: "CSYS OK" };
    }

    // If no exact match, look for the most recent revision of this item
    const anyRevision = csysData
      .filter((entry: any) => entry.itemId === itemId)
      .sort((a: any, b: any) => {
        // Sort by revision number (descending) to get most recent
        const revA = parseInt(a.revision || "0", 10);
        const revB = parseInt(b.revision || "0", 10);
        return revB - revA;
      })[0];
    if (anyRevision) {
      if (anyRevision.finalized) {
        return { status: "finalized", label: "Finalized" };
      }
      return { status: "partial", label: `CSYS Rev ${anyRevision.revision}` };
    }

    return { status: "no-data", label: "NO CSYS" };
  }

  // Build combo assembly
  async function handleBuildCombo(comboKey: string, comboGroup: any) {
    if (buildingCombo) return;

    buildingCombo = comboKey;

    try {
      console.log(`[COMBO] Starting build for ${comboKey}`);

      const parts: Array<{
        itemId: string;
        revision: string;
        xform: number[];
      }> = [];

      // Process each product group in the combo
      for (const productGroup of comboGroup.productGroups) {
        console.log(`[COMBO] Processing product group: ${productGroup.name}`);

        // Process each configuration
        for (const configData of productGroup.configurations) {
          const itemId = extractItemIdFromKey(configData.configId);
          const revision = extractRevisionFromKey(configData.configId);

          console.log(
            `[COMBO] Processing config: ${configData.configId} (${itemId}/${revision})`
          );

          // Check CSYS status
          const csysStatus = getConfigCsysStatus(itemId, revision);
          if (csysStatus.status === "no-data") {
            toast.error(
              `Missing CSYS for ${itemId} Rev ${revision}. Please fetch CSYS data first.`
            );
            continue;
          }

          // Process each instance of this configuration
          for (const instance of configData.instances) {
            console.log(
              `[COMBO] Processing instance:`,
              instance.properties?.name
            );

            // Get position from the instance
            let position: [number, number] | null = null;
            let rotation = 0;

            // Try to get position from geometry or properties
            if (instance.geometry?.coordinates) {
              if (instance.geometry.type === "point") {
                position = [
                  instance.geometry.coordinates[0],
                  instance.geometry.coordinates[1],
                ];
              } else if (instance.geometry.type === "polygon") {
                // Calculate centroid for polygon
                const coords =
                  instance.geometry.coordinates[0] ||
                  instance.geometry.coordinates;
                if (coords && coords.length > 0) {
                  const x =
                    coords.reduce(
                      (sum: number, coord: number[]) => sum + coord[0],
                      0
                    ) / coords.length;
                  const y =
                    coords.reduce(
                      (sum: number, coord: number[]) => sum + coord[1],
                      0
                    ) / coords.length;
                  position = [x, y];
                }
              }
            }

            // Get rotation if available
            if (instance.properties?.rotation !== undefined) {
              rotation = instance.properties.rotation;
            }

            if (!position) {
              console.warn(
                `[COMBO] No position found for instance: ${instance.properties?.name}`
              );
              continue;
            }

            console.log(
              `[COMBO] Placing ${itemId} at [${position[0]}, ${position[1]}] with rotation ${rotation}°`
            );

            // Create placement matrix
            const xform = placementMatrix({
              properties: {
                rotation: rotation,
                name: instance.properties?.name || `${itemId}_${revision}`,
                filename: "CONFIG",
                itemId: itemId,
                revision: revision,
              },
              geometry: {
                type: "point",
                coordinates: position,
              },
            });

            parts.push({
              itemId,
              revision,
              xform,
            });
          }
        }
      }

      if (parts.length === 0) {
        toast.error("No parts available to place in combo assembly");
        return;
      }

      // Generate assembly name with project ID
      const assemblyName = `${comboGroup.comboAssemblyName} ${currentProject?.projectId?.toUpperCase() || "UNKNOWN"}`;

      // Build the combo assembly payload
      const payload = {
        assemblyName,
        assemblyDescription: `Combo assembly with ${parts.length} configurations from ${comboGroup.productGroups.length} product groups`,
        parts,
        documentType: "C",
      };

      console.log(`[COMBO] Placing combo with ${parts.length} parts...`);

      // Send to Atlantis
      const resp = await fetch("/api/atlantis/assembly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const responseData = await resp.json().catch(() => null);

      if (resp.ok && responseData?.data?.itemId) {
        toast.success(
          `Combo assembly created! TC ID: ${responseData.data.itemId}`
        );
        console.log("[COMBO] Assembly creation response:", responseData);

        // Save to database
        try {
          const dbPayload = {
            teamcenterID: responseData.data.itemId,
            revision: responseData.data.revision || "00",
            productGroup: comboKey, // Use combo key as product group
            data: {
              assemblyName,
              assemblyDescription: payload.assemblyDescription,
              uid: responseData.data.uid,
              originalPayload: payload,
              warnings: responseData.data.warnings || [],
              partCount: parts.length,
              isCombo: true,
              comboAssembly: comboKey,
              productGroupsIncluded: comboGroup.productGroups.map(
                (pg: any) => pg.name
              ),
            },
            notes: `Combo assembly: ${comboGroup.comboAssemblyName}`,
            projectId: currentProject?.projectId || null,
          };

          const dbResp = await fetch("/api/db/assemblies", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(dbPayload),
          });

          if (!dbResp.ok) {
            const dbError = await dbResp.text();
            console.error("[COMBO] Failed to save to database:", dbError);
            toast.error("Assembly created but failed to save to database");
          } else {
            console.log("[COMBO] Successfully saved to database");
            await fetchAssemblies();
          }
        } catch (dbErr) {
          console.error("[COMBO] Database save error:", dbErr);
          toast.error("Assembly created but failed to save to database");
        }
      } else {
        toast.error(
          `Combo assembly creation failed: ${responseData?.message || resp.statusText}`
        );
        console.error("[COMBO] Assembly creation failed:", responseData);
      }
    } catch (err) {
      console.error("[COMBO] Error during combo build:", err);
      toast.error(
        `Combo build error: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    } finally {
      buildingCombo = null;
    }
  }

  // Check if combo has existing assemblies
  function getExistingComboAssemblies(comboKey: string) {
    return assembliesData.filter(
      (assembly) => assembly.data?.comboAssembly === comboKey
    );
  }

  onMount(() => {
    fetchAssemblies();
  });

  // Refetch when project changes
  $: if (currentProject) {
    fetchAssemblies();
  }
</script>

<div class="space-y-6">
  <h2 class="text-lg font-bold">Combo Assembly Builder 🏗️</h2>

  {#if loading}
    <p class="text-gray-500">Loading combo configurations...</p>
  {:else if error}
    <p class="text-red-600 text-sm">{error}</p>
  {:else if Object.keys(comboGroups).length === 0}
    <p class="text-gray-500">
      No combo assembly configurations found in product groups.
    </p>
  {:else}
    <div class="space-y-4">
      {#each Object.entries(comboGroups) as [comboKey, comboGroup]}
        {@const existingAssemblies = getExistingComboAssemblies(comboKey)}
        {@const totalConfigurations = comboGroup.productGroups.reduce(
          (sum, pg) => sum + pg.configurations.length,
          0
        )}
        {@const totalInstances = comboGroup.productGroups.reduce(
          (sum, pg) =>
            sum +
            pg.configurations.reduce(
              (configSum, config) => configSum + config.instances.length,
              0
            ),
          0
        )}

        <div class="bg-gray-50 border rounded-lg overflow-hidden">
          <!-- Combo Header -->
          <div class="bg-gray-100 px-4 py-3 border-b">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-3">
                <div class="flex items-center gap-2">
                  <h3 class="font-semibold text-gray-900">
                    {resolveComboAssemblyName(
                      comboGroup.comboAssembly,
                      comboGroup.comboAssemblyName
                    )}
                  </h3>
                  {#if templateProject}
                    {@const targetAsm = findTemplateComboAssembly(
                      comboGroup.comboAssembly,
                      comboGroup.comboAssemblyName
                    )}
                    {#if targetAsm}
                      <span
                        class="text-xs text-purple-700 bg-purple-100 px-2 py-0.5 rounded"
                      >
                        Template TC: {targetAsm.teamcenterID}
                      </span>
                    {/if}
                  {/if}
                </div>
                <span class="text-sm text-gray-600">
                  ({comboGroup.productGroups.length} product groups, {totalConfigurations}
                  configs, {totalInstances} instances)
                </span>
              </div>
              <div class="flex gap-2 items-center">
                {#if existingAssemblies.length > 0}
                  <div class="flex items-center gap-2 text-sm">
                    <span class="text-gray-600">Built:</span>
                    {#each existingAssemblies as assembly}
                      <span
                        class="px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-medium"
                      >
                        TC: {assembly.teamcenterID} Rev: {assembly.revision}
                      </span>
                    {/each}
                  </div>
                {/if}
                {#if templateProject}
                  <button
                    class="inline-flex items-center px-3 py-1.5 text-sm font-medium rounded bg-purple-600 hover:bg-purple-700 text-white disabled:opacity-50"
                    on:click={() =>
                      handleBuildComboIntoTemplate(comboKey, comboGroup)}
                    disabled={buildingCombo === comboKey}
                    title="Place into pre-created template combo assembly"
                  >
                    {#if buildingCombo === comboKey}
                      Building...
                    {:else}
                      Build Into Template
                    {/if}
                  </button>
                {:else}
                  <button
                    class="inline-flex items-center px-3 py-1.5 text-sm font-medium rounded bg-purple-600 hover:bg-purple-700 text-white disabled:opacity-50"
                    on:click={() => handleBuildCombo(comboKey, comboGroup)}
                    disabled={buildingCombo === comboKey}
                  >
                    {#if buildingCombo === comboKey}
                      Building...
                    {:else}
                      Build Combo Assembly
                    {/if}
                  </button>
                {/if}
              </div>
            </div>
          </div>

          <!-- Product Groups -->
          <div class="space-y-0">
            {#each comboGroup.productGroups as productGroup}
              <details class="bg-white border-b last:border-b-0">
                <summary
                  class="flex items-center justify-between p-3 cursor-pointer hover:bg-gray-50"
                >
                  <div class="flex items-center gap-2">
                    <svg
                      class="w-4 h-4 text-gray-400 group-open:rotate-90 transition-transform"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M9 5l7 7-7 7"
                      />
                    </svg>
                    <div class="flex flex-col">
                      <div class="flex items-center gap-2">
                        <span class="font-medium text-gray-900"
                          >{productGroup.name}</span
                        >
                        <span
                          class="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium"
                        >
                          {productGroup.configurations.length} configs
                        </span>
                      </div>
                      <div class="text-xs text-gray-500">
                        {productGroup.configurations.reduce(
                          (sum, config) => sum + config.instances.length,
                          0
                        )} total instances
                      </div>
                    </div>
                  </div>
                </summary>

                <div class="p-3 bg-gray-50">
                  <div class="space-y-3">
                    {#each productGroup.configurations as configData}
                      {@const itemId = extractItemIdFromKey(
                        configData.configId
                      )}
                      {@const revision = extractRevisionFromKey(
                        configData.configId
                      )}
                      {@const csysStatus = getConfigCsysStatus(
                        itemId,
                        revision
                      )}

                      <div class="bg-white rounded border p-3">
                        <div class="flex items-center justify-between mb-2">
                          <div class="flex items-center gap-2">
                            <span class="font-medium text-sm"
                              >{configData.config.properties?.configName ||
                                configData.configId}</span
                            >
                            <span
                              class="px-1.5 py-0.5 bg-gray-100 text-gray-700 rounded text-xs font-mono"
                            >
                              {itemId} Rev {revision}
                            </span>
                            <span
                              class="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs"
                            >
                              {configData.instances.length}x instances
                            </span>
                          </div>
                          <span
                            class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium {csysStatus.status ===
                              'saved' || csysStatus.status === 'finalized'
                              ? 'bg-green-100 text-green-800'
                              : csysStatus.status === 'partial'
                                ? 'bg-yellow-100 text-yellow-800'
                                : 'bg-red-100 text-red-800'}"
                          >
                            {csysStatus.label}
                          </span>
                        </div>
                        <!-- Configuration parameters -->
                        {#if configData.config.configuration && Object.keys(configData.config.configuration).length > 0}
                          <div class="text-xs text-gray-600 mb-2">
                            <strong>Configuration:</strong>
                            {#each Object.entries(configData.config.configuration) as [key, value]}
                              <span class="ml-2">{key}: {value}</span>
                            {/each}
                          </div>
                        {/if}

                        <!-- Instance details -->
                        <details class="mt-2">
                          <summary
                            class="text-xs text-blue-600 cursor-pointer hover:text-blue-800"
                          >
                            View {configData.instances.length} instances
                          </summary>
                          <div class="mt-2 space-y-1">
                            {#each configData.instances as instance, i}
                              <div class="text-xs bg-gray-50 p-2 rounded">
                                <div class="font-medium">
                                  {instance.properties?.name ||
                                    `Instance ${i + 1}`}
                                </div>
                                {#if instance.geometry?.coordinates}
                                  <div class="text-gray-600">
                                    Position: [{instance.geometry.coordinates[0]?.toFixed?.(
                                      2
                                    ) || "N/A"}, {instance.geometry.coordinates[1]?.toFixed?.(
                                      2
                                    ) || "N/A"}]
                                  </div>
                                {/if}
                                {#if instance.properties?.rotation !== undefined}
                                  <div class="text-gray-600">
                                    Rotation: {instance.properties.rotation}°
                                  </div>
                                {/if}
                              </div>
                            {/each}
                          </div>
                        </details>
                      </div>
                    {/each}
                  </div>
                </div>
              </details>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>
