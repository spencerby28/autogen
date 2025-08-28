<script lang="ts">
  import { onMount } from "svelte";
  import { CoverApi } from "$lib/services/cover-api.js";
  import {
    extractWrappers,
    addPartToBatch,
    batchParts,
    type WrapperEntry,
    type ChildPart,
    countUniqueParts,
    transformWrapperToCentered,
    buildRecipe,
  } from "$lib/utils/recipe";
  import { toast } from "svelte-sonner";
  import { placementMatrix2D as placementMatrix } from "$lib/combo-parts";
  import { comboRecipes } from "$lib/hardcoded/recipes";
  import { mmToGrid } from "$lib/utils/grid-convert";

  export let runData: any = null;
  export let currentProject: any = null;

  let loading = false;
  let error: string | null = null;
  let wrappers: WrapperEntry[] = [];
  let csysData: any[] = [];
  let assembliesData: any[] = [];
  let transformedWrappers: Array<{
    wrapper: WrapperEntry;
    hash: string;
    payload: any;
    hashInput: any;
    parts: Array<{
      itemId: string;
      revision: string;
      name: string;
      count: number;
      csysRevision?: string;
    }>;
    existingAssembly?: any;
    assemblyMatches: any[];
  }> = [];

  // Track which wrappers have their RAW data expanded
  let expandedRaw: Set<string> = new Set();
  // Track which wrappers have their HASH data expanded
  let expandedHash: Set<string> = new Set();

  let buildingPlaceWorld = false;
  let buildingComboRecipe: string | null = null;
  let placeWorldResponse: any = null;
  let comboAssemblies: any[] = [];

  // Add function to fetch assemblies
  async function fetchAssemblies() {
    try {
      // Note: We intentionally don't filter by projectId here because we want to find matching
      // assembly hashes across ALL projects - that's the whole point of configuration hashes
      const response = await fetch(`/api/db/assemblies`);
      const data = await response.json();
      assembliesData = Array.isArray(data) ? data : [];
      console.log(
        `[DEBUG] Refreshed assemblies data, found ${assembliesData.length} assemblies`
      );
    } catch (err) {
      console.error("Failed to fetch assemblies:", err);
    }
  }

  // Extract wrappers whenever the provided run data changes
  $: if (runData) {
    const outputs = runData?.data?.data?.outputs ?? [];
    wrappers = extractWrappers(outputs as any);
  } else {
    wrappers = [];
    transformedWrappers = [];
  }

  // Transform wrappers once we have both wrappers AND csys data ready
  $: if (wrappers.length > 0 && csysData.length > 0) {
    transformWrappers();
  }

  // Group transformed wrappers by recipe name, then by hash
  $: groupedByRecipe = transformedWrappers.reduce(
    (acc, t) => {
      const recipeName = t.wrapper.recipeName;
      const hash = t.hash;

      if (!acc[recipeName]) {
        acc[recipeName] = {};
      }
      if (!acc[recipeName][hash]) {
        acc[recipeName][hash] = [];
      }
      acc[recipeName][hash].push(t);
      return acc;
    },
    {} as Record<string, Record<string, typeof transformedWrappers>>
  );

  // Filter combo assemblies for current project
  $: comboAssemblies = assembliesData.filter((assembly) => {
    return (
      assembly.data?.isCombo === true &&
      assembly.projectId === currentProject?.projectId
    );
  });

  // Helper to find combo assemblies by recipe name
  function getComboAssembliesByRecipe(recipeName: string): any[] {
    return comboAssemblies.filter(
      (assembly) =>
        assembly.productGroup === recipeName ||
        assembly.data?.recipeUsed === recipeName
    );
  }

  // Helper to find assemblies with exact hash match (from combo page)
  async function getAssembliesByHash(hash: string): Promise<any[]> {
    if (!hash || hash === "NEEDS_CSYS") {
      console.log(`[DEBUG] getAssembliesByHash early return:`, {
        hash,
      });
      return [];
    }

    console.log(`[DEBUG] Searching for hash: ${hash}`);

    try {
      // Use the assemblies endpoint with hash parameter to find matches across ALL projects
      const response = await fetch(`/api/db/assemblies?hash=${hash}`);
      if (!response.ok) {
        console.error(`[DEBUG] Hash lookup failed: ${response.statusText}`);
        return [];
      }

      const matches = await response.json();
      if (!Array.isArray(matches)) {
        console.error(`[DEBUG] Invalid response format for hash lookup`);
        return [];
      }

      console.log(`[DEBUG] Found ${matches.length} matches for hash: ${hash}`);

      // Results are already sorted by updatedAt, createdAt from the server
      return matches;
    } catch (err) {
      console.error(`[DEBUG] Hash lookup error:`, err);
      return [];
    }
  }

  async function loadRun(id: string) {
    try {
      loading = true;
      error = null;

      // Fetch run data, CSYS data, and assemblies in parallel
      const [runResp, csysResp, assembliesResp] = await Promise.all([
        CoverApi.Bob.run({
          params: { id, usecase: "cadGeneration" },
        }),
        fetch("/api/db"),
        fetch(`/api/db/assemblies?projectId=${currentProject?.projectId}`),
      ]);

      const outputs = runResp?.data?.data?.outputs ?? [];
      const csysJson = await csysResp.json();
      csysData = Array.isArray(csysJson) ? csysJson : [];

      const assembliesJson = await assembliesResp.json();
      assembliesData = Array.isArray(assembliesJson) ? assembliesJson : [];

      console.log(
        `[DEBUG] Loaded ${assembliesData.length} assemblies from database`
      );
      console.log(
        `[DEBUG] Assembly names:`,
        assembliesData.map((a) => a.data?.assemblyName).filter(Boolean)
      );

      wrappers = extractWrappers(outputs as any);
    } catch (err) {
      console.error("Kitchen fetch failed", err);
      error = err instanceof Error ? err.message : String(err);
    } finally {
      loading = false;
    }
  }

  async function transformWrappers() {
    try {
      const transformed = await Promise.all(
        wrappers.map(async (wrapper) => {
          const result = await transformWrapperToCentered(wrapper, csysData);

          // Check for existing assemblies with this hash
          const assemblyMatches = await getAssembliesByHash(result.hash);
          const existingAssembly = assemblyMatches[0]; // Most recent match

          return {
            wrapper,
            ...result,
            existingAssembly,
            assemblyMatches,
          };
        })
      );
      transformedWrappers = transformed;
    } catch (err) {
      console.error("Transform failed", err);
    }
  }

  function handleAdd(wrapper: WrapperEntry) {
    if (!wrapper.children.length) return;
    wrapper.children.forEach((c) => addPartToBatch(c.itemId, c.revision));
    toast.success(
      `${wrapper.recipeName} added (${wrapper.children.length} parts)`
    );
  }

  function toggleRawView(wrapperId: string) {
    if (expandedRaw.has(wrapperId)) {
      expandedRaw.delete(wrapperId);
    } else {
      expandedRaw.add(wrapperId);
    }
    expandedRaw = new Set(expandedRaw); // Trigger reactivity
  }

  function toggleHashView(wrapperId: string) {
    if (expandedHash.has(wrapperId)) {
      expandedHash.delete(wrapperId);
    } else {
      expandedHash.add(wrapperId);
    }
    expandedHash = new Set(expandedHash); // Trigger reactivity
  }

  async function handleBuild(
    payload: any,
    recipeName: string,
    hash: string,
    wrapper: WrapperEntry
  ) {
    try {
      // Generate the assembly name based on recipe naming schema
      const assemblyName = generateRecipeAssemblyName(wrapper);

      console.log(`[BUILD] Generated assembly name: ${assemblyName}`);
      console.log(
        `[BUILD] Original payload assemblyName: ${payload?.assemblyName}`
      );

      // Modify payload to use the generated name
      if (payload && payload.assemblyName) {
        payload.assemblyName = assemblyName;
        console.log(
          `[BUILD] Updated payload assemblyName to: ${payload.assemblyName}`
        );
      } else {
        console.log(`[BUILD] No assemblyName field in payload to update`);
      }

      const result = await buildRecipe(
        payload,
        recipeName,
        hash,
        currentProject?.projectId
      );

      if (result.success) {
        toast.success(
          `Build completed for ${assemblyName}! TC ID: ${result.dbRecord?.teamcenterID || "Pending"}`
        );
        console.log("Build response:", result);

        // Refresh assemblies data to show the new build
        try {
          const assembliesResp = await fetch("/api/db/assemblies");
          const assembliesJson = await assembliesResp.json();
          assembliesData = Array.isArray(assembliesJson) ? assembliesJson : [];

          // Re-transform wrappers to update assembly matches
          await transformWrappers();

          toast.success("Assembly data refreshed");
        } catch (refreshError) {
          console.error("Failed to refresh assembly data:", refreshError);
        }
      } else {
        toast.error(result.message);
        console.error("Build error:", result.error);
      }
    } catch (err) {
      toast.error(`Build request failed: ${err}`);
      console.error("Build request error:", err);
    }
  }

  // Add helper placeholders below existing script helpers
  async function handleBuildCombo(hashGroups: Record<string, any>) {
    try {
      // Get recipe name from first wrapper
      const firstHash = Object.keys(hashGroups)[0];
      const firstWrapper = hashGroups[firstHash]?.[0];
      if (!firstWrapper) {
        toast.error("No wrappers found in hash groups");
        return;
      }

      const recipeName = firstWrapper.wrapper.recipeName;
      const recipe = comboRecipes.find((r) => r.recipeName === recipeName);

      buildingComboRecipe = recipeName;

      // Step 1: Build any missing assemblies
      const buildPromises: Promise<any>[] = [];
      const hashesToBuild: string[] = [];

      for (const [hash, wrappers] of Object.entries(hashGroups)) {
        if (hash === "NEEDS_CSYS") {
          console.log(`[COMBO] Skipping hash ${hash} - needs CSYS`);
          continue;
        }

        const wrapper = wrappers[0];
        const hasExisting =
          wrapper.existingAssembly || wrapper.assemblyMatches.length > 0;

        if (!hasExisting) {
          console.log(`[COMBO] Need to build assembly for hash ${hash}`);
          hashesToBuild.push(hash);

          buildPromises.push(
            buildRecipe(
              wrapper.payload,
              recipeName,
              hash,
              currentProject?.projectId
            )
          );
        } else {
          console.log(`[COMBO] Assembly already exists for hash ${hash}`);
        }
      }

      // Wait for all builds to complete
      if (buildPromises.length > 0) {
        toast.info(`Building ${buildPromises.length} assemblies...`);
        const buildResults = await Promise.all(buildPromises);

        // Check for failures
        const failures = buildResults.filter((r) => !r.success);
        if (failures.length > 0) {
          toast.error(
            `${failures.length} builds failed. Check console for details.`
          );
          console.error("Build failures:", failures);
        } else {
          toast.success(
            `All ${buildPromises.length} assemblies built successfully!`
          );
        }

        // Refresh assemblies data
        const assembliesResp = await fetch("/api/db/assemblies");
        const assembliesJson = await assembliesResp.json();
        assembliesData = Array.isArray(assembliesJson) ? assembliesJson : [];

        // Re-transform wrappers to update assembly matches
        await transformWrappers();
      }

      // Step 2: Place all unique assemblies in a combo
      const parts: Array<{
        itemId: string;
        revision: string;
        xform: number[];
      }> = [];

      // Collect all wrappers from all hash groups
      const allWrappers: any[] = [];
      for (const [hash, wrappers] of Object.entries(hashGroups)) {
        if (hash === "NEEDS_CSYS") continue;
        allWrappers.push(...wrappers);
      }

      // Generate combo assembly name
      let comboAssemblyName = "Recipe Combo Assembly";
      if (recipe) {
        comboAssemblyName =
          recipe.comboPartPrefix?.replace(/ASM/i, "COMBO ASM") || recipeName;
      }
      const assemblyName = `${comboAssemblyName} ${currentProject?.projectId?.toUpperCase() || "UNKNOWN"}`;

      // Process each unique hash group
      const processedHashes = new Set<string>();

      for (const [hash, wrappers] of Object.entries(hashGroups)) {
        if (hash === "NEEDS_CSYS") continue;

        // Find assembly to place
        let assemblyToUse: { itemId: string; revision: string } | null = null;

        // Check for existing assembly (including newly built ones)
        const assemblyMatches = await getAssembliesByHash(hash);
        if (assemblyMatches.length > 0) {
          const latest = assemblyMatches[0];
          assemblyToUse = {
            itemId: latest.teamcenterID,
            revision: latest.revision,
          };
          console.log(
            `[COMBO] Using assembly for hash ${hash}: ${assemblyToUse.itemId}`
          );
        } else {
          console.warn(`[COMBO] No assembly found for hash ${hash}`);
          continue;
        }

        // Process each instance of this hash group
        for (const transformedWrapper of wrappers) {
          const wrapper = transformedWrapper.wrapper;

          // Prefer the traditional "casing" child but fall back to the first polygon-geometry child
          const casingChild = wrapper.children.find((child: ChildPart) =>
            child.name.toLowerCase().includes("casing")
          );
          const polygonChild = wrapper.children.find(
            (child: ChildPart) =>
              child.geometry?.type?.toLowerCase() === "polygon"
          );
          const placementChild = casingChild || polygonChild;

          let centerPos: [number, number] | null = null;
          const absPos = wrapper.properties?.absoluteCenterPosition;
          if (absPos && Array.isArray(absPos) && absPos.length === 2) {
            centerPos = [absPos[0], absPos[1]];
            console.log(
              `[COMBO] Using absoluteCenterPosition for ${wrapper.recipeName} instance: [${centerPos[0]}, ${centerPos[1]}]`
            );
          } else if (placementChild && placementChild.geometry) {
            const centroid = centroidOfGeometry(placementChild.geometry);
            if (centroid) centerPos = centroid;
          }

          if (!centerPos) {
            console.warn(
              `[COMBO] No position found for ${wrapper.recipeName} instance`
            );
            continue;
          }

          const rotation = placementChild?.rotation ?? 0;
          console.log(
            `[COMBO] Using casing rotation for ${wrapper.recipeName} instance: ${rotation}°`
          );

          // Create placement matrix for this instance
          const xform = placementMatrix({
            properties: {
              rotation: rotation,
              name: generateRecipeAssemblyName(wrapper),
              filename: "ASSEMBLY",
              itemId: assemblyToUse.itemId,
              revision: assemblyToUse.revision,
            },
            geometry: {
              type: "point",
              coordinates: centerPos,
            },
          });

          parts.push({
            itemId: assemblyToUse.itemId,
            revision: assemblyToUse.revision,
            xform,
          });

          console.log(
            `[COMBO] Added instance of ${generateRecipeAssemblyName(wrapper)} at [${centerPos[0]}, ${centerPos[1]}] with rotation ${rotation}°`
          );
        }
      }

      if (parts.length === 0) {
        toast.error("No assemblies available to place in combo");
        return;
      }

      // Build the combo placement payload
      const payload = {
        assemblyName,
        assemblyDescription: `Combo assembly with ${parts.length} unique ${recipeName} configurations`,
        parts,
        documentType: "C",
      };

      console.log(
        `[COMBO] Placing combo with ${parts.length} unique assemblies...`
      );

      // Send to Atlantis
      const resp = await fetch("/api/atlantis/assembly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const responseData = await resp.json().catch(() => null);
      placeWorldResponse = responseData;

      if (resp.ok && responseData?.data?.itemId) {
        toast.success(
          `Combo created with ${parts.length} unique assemblies! TC ID: ${responseData.data.itemId}`
        );
        console.log("[COMBO] Combo placement response:", responseData);

        // Save to database like individual assemblies
        try {
          const dbPayload = {
            teamcenterID: responseData.data.itemId,
            revision: responseData.data.revision || "00",
            productGroup: recipeName, // Use recipe name as product group
            data: {
              assemblyName,
              assemblyDescription: payload.assemblyDescription,
              uid: responseData.data.uid,
              originalPayload: payload,
              warnings: responseData.data.warnings || [],
              partCount: parts.length,
              isCombo: true, // Flag to identify combo assemblies
              recipeUsed: recipeName,
              hashesIncluded: Object.keys(hashGroups).filter(
                (h) => h !== "NEEDS_CSYS"
              ),
            },
            notes: `Combo assembly with ${parts.length} unique ${recipeName} configurations`,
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
            // Refresh assemblies data to show the new combo
            await fetchAssemblies();
          }
        } catch (dbErr) {
          console.error("[COMBO] Database save error:", dbErr);
          toast.error("Assembly created but failed to save to database");
        }
      } else {
        toast.error(
          `Combo placement failed: ${responseData?.message || resp.statusText}`
        );
        console.error("[COMBO] Combo placement failed:", responseData);
      }
    } catch (err) {
      console.error("[COMBO] Error during combo build:", err);
      toast.error(
        `Combo build error: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    } finally {
      buildingComboRecipe = null;
    }
  }

  async function handlePlacePartial(wrappers: any[]) {
    if (wrappers.length === 0) {
      toast.error("No wrappers to place");
      return;
    }

    buildingPlaceWorld = true;

    try {
      const parts: Array<{
        itemId: string;
        revision: string;
        xform: number[];
      }> = [];

      // Determine the combo assembly name based on the recipe
      let comboAssemblyName = "Recipe Combo Assembly";
      if (wrappers.length > 0 && wrappers[0].wrapper) {
        const firstRecipe = comboRecipes.find(
          (r) => r.recipeName === wrappers[0].wrapper.recipeName
        );
        if (firstRecipe) {
          // Use the combo prefix and replace "ASM" with "COMBO ASM"
          comboAssemblyName =
            firstRecipe.comboPartPrefix?.replace(/ASM/i, "COMBO ASM") ||
            "Recipe Combo Assembly";
        }
      }

      // Add project ID
      const assemblyName = `${comboAssemblyName} ${currentProject?.projectId?.toUpperCase() || "UNKNOWN"}`;

      // Process each wrapper
      for (const transformedWrapper of wrappers) {
        const wrapper = transformedWrapper.wrapper;
        const hash = transformedWrapper.hash;

        // Skip if no hash or needs CSYS
        if (!hash || hash === "NEEDS_CSYS") {
          console.log(`[Place] Skipping ${wrapper.recipeName} - needs CSYS`);
          continue;
        }

        // Prefer the traditional "casing" child but fall back to the first polygon-geometry child
        const casingChild = wrapper.children.find((child: ChildPart) =>
          child.name.toLowerCase().includes("casing")
        );
        const polygonChild = wrapper.children.find(
          (child: ChildPart) =>
            child.geometry?.type?.toLowerCase() === "polygon"
        );
        const placementChild = casingChild || polygonChild;

        // Get placement position
        let centerPos: [number, number] | null = null;

        // First try absoluteCenterPosition
        const absPos = wrapper.properties?.absoluteCenterPosition;
        if (absPos && Array.isArray(absPos) && absPos.length === 2) {
          centerPos = [absPos[0], absPos[1]];
          console.log(
            `[Place] Using absoluteCenterPosition for ${wrapper.recipeName}: [${centerPos[0]}, ${centerPos[1]}]`
          );
        } else if (placementChild && placementChild.geometry) {
          // Fallback to casing centroid
          const centroid = centroidOfGeometry(placementChild.geometry);
          if (centroid) {
            centerPos = centroid;
            console.log(
              `[Place] Using casing centroid for ${wrapper.recipeName}: [${centerPos[0]}, ${centerPos[1]}]`
            );
          }
        }

        if (!centerPos) {
          console.warn(
            `[Place] No valid position found for ${wrapper.recipeName} (no absoluteCenterPosition or casing centroid)`
          );
          continue;
        }

        // Get rotation from casing child
        const rotation = placementChild?.rotation ?? 0;
        console.log(
          `[Place] Using casing rotation for ${wrapper.recipeName}: ${rotation}°`
        );

        // Find the assembly to place
        let assemblyToUse: { itemId: string; revision: string } | null = null;

        // Check for existing assembly
        if (transformedWrapper.existingAssembly) {
          assemblyToUse = {
            itemId: transformedWrapper.existingAssembly.teamcenterID,
            revision: transformedWrapper.existingAssembly.revision,
          };
          console.log(
            `[Place] Using existing assembly for ${wrapper.recipeName}: ${assemblyToUse.itemId}`
          );
        } else {
          // Check if it was built in this session
          const matchingAssemblies = transformedWrapper.assemblyMatches || [];
          if (matchingAssemblies.length > 0) {
            const latest = matchingAssemblies[0];
            assemblyToUse = {
              itemId: latest.teamcenterID,
              revision: latest.revision,
            };
            console.log(
              `[Place] Using matched assembly for ${wrapper.recipeName}: ${assemblyToUse.itemId}`
            );
          } else {
            console.warn(
              `[Place] No assembly found for ${wrapper.recipeName} (hash: ${hash})`
            );
            continue;
          }
        }

        if (assemblyToUse) {
          // Create placement matrix using position and casing rotation
          const xform = placementMatrix({
            properties: {
              rotation: rotation,
              name: wrapper.recipeName,
              filename: "WRAPPER",
              itemId: assemblyToUse.itemId,
              revision: assemblyToUse.revision,
            },
            geometry: {
              type: "point",
              coordinates: centerPos,
            },
          });

          parts.push({
            itemId: assemblyToUse.itemId,
            revision: assemblyToUse.revision,
            xform,
          });

          console.log(
            `[Place] Added ${wrapper.recipeName} at position [${centerPos[0]}, ${centerPos[1]}] with rotation ${rotation}°`
          );
        }
      }

      if (parts.length === 0) {
        toast.error("No assemblies available to place");
        return;
      }

      // Build the placement payload
      const payload = {
        assemblyName,
        assemblyDescription: `Auto placement of ${parts.length} recipe assemblies`,
        parts,
        documentType: "C",
      };

      console.log(`[Place] Placing ${parts.length} assemblies...`);

      // Send to Atlantis
      const resp = await fetch("/api/atlantis/assembly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const responseData = await resp.json().catch(() => null);
      placeWorldResponse = responseData;

      if (resp.ok && responseData?.data?.itemId) {
        toast.success(
          `Successfully placed ${parts.length} assemblies! TC ID: ${responseData.data.itemId}`
        );
        console.log("[Place] Placement response:", responseData);
      } else {
        toast.error(
          `Placement failed: ${responseData?.message || resp.statusText}`
        );
        console.error("[Place] Placement failed:", responseData);
      }
    } catch (err) {
      console.error("[Place] Error during placement:", err);
      toast.error(
        `Placement error: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    } finally {
      buildingPlaceWorld = false;
    }
  }

  // -------- Geometry helpers --------
  type Point = [number, number];
  type Polygon = number[][];

  function centroidOfPolygon(coords: number[][]): Point {
    let area = 0;
    let cx = 0;
    let cy = 0;
    const n = coords.length;
    for (let i = 0; i < n; i++) {
      const [x0, y0] = coords[i];
      const [x1, y1] = coords[(i + 1) % n];
      const cross = x0 * y1 - x1 * y0;
      area += cross;
      cx += (x0 + x1) * cross;
      cy += (y0 + y1) * cross;
    }
    area *= 0.5;
    if (Math.abs(area) < 1e-10) {
      // Degenerate polygon – fallback to average of points
      const xs = coords.map((c) => c[0]);
      const ys = coords.map((c) => c[1]);
      return [
        xs.reduce((a, b) => a + b, 0) / xs.length,
        ys.reduce((a, b) => a + b, 0) / ys.length,
      ];
    }
    cx /= 6 * area;
    cy /= 6 * area;
    return [cx, cy];
  }

  function centroidOfPoint(coords: number[]): Point {
    return [coords[0], coords[1]];
  }

  function centroidOfGeometry(geometry: any): Point | null {
    try {
      const type = geometry.type.toLowerCase();
      const coords: any = geometry.coordinates;

      if (type === "polygon") {
        // Expect number[][] (outer ring) or number[][][] (GeoJSON [[ring]])
        if (Array.isArray(coords[0]) && typeof coords[0][0] === "number") {
          return centroidOfPolygon(coords as number[][]);
        }
        // If [[ring]] structure
        if (
          Array.isArray(coords[0]) &&
          Array.isArray(coords[0][0]) &&
          typeof coords[0][0][0] === "number"
        ) {
          return centroidOfPolygon(coords[0] as number[][]);
        }
      } else if (type === "point") {
        return centroidOfPoint(coords as number[]);
      }
    } catch (err) {
      console.error("Failed to calculate centroid:", err);
    }
    return null;
  }

  // Generate assembly name based on combo recipe naming schema
  // Example: For a sliding fenestration with:
  //   - frameLength: 3630 from casing FES-2 (maps to "6G")
  //   - column.seal: finds OCC-1 with seal: true (maps to "OCC-S")
  //   - column.zurring: finds ILC-5 with zurring: true (maps to "ILC-Z")
  // Result: "SLIDING FEN ASM, 6G, ILC-Z, OCC-S"
  // Note: For part families like "column", it checks ALL matching children
  function generateRecipeAssemblyName(wrapper: WrapperEntry): string {
    console.log(`[NAMING] Starting name generation for wrapper:`, {
      recipeName: wrapper.recipeName,
      properties: wrapper.properties,
      children: wrapper.children.map((c) => ({
        name: c.name,
        itemId: c.itemId,
      })),
    });

    // Find matching combo recipe
    const recipe = comboRecipes.find(
      (r) => r.recipeName === wrapper.recipeName
    );
    if (!recipe) {
      console.log(
        `[NAMING] No recipe found for ${wrapper.recipeName}, using fallback`
      );
      return wrapper.recipeName; // Fallback to original name
    }

    console.log(`[NAMING] Found recipe:`, {
      recipeName: recipe.recipeName,
      comboPartPrefix: recipe.comboPartPrefix,
      comboPartSuffix: recipe.comboPartSuffix,
      nameSubstitutions: recipe.nameSubstitutions,
    });

    let assemblyName = recipe.comboPartPrefix || wrapper.recipeName;

    // Process the suffix template
    if (recipe.comboPartSuffix) {
      let suffix = recipe.comboPartSuffix;

      // First, collect all tokens that reference part families
      const tokenRegex = /{([^}]+)}/g;
      const partFamilyTokens: Record<string, string[]> = {};
      let match;

      while ((match = tokenRegex.exec(recipe.comboPartSuffix)) !== null) {
        const token = match[1];
        const parts = token.split(".");

        if (parts.length > 1) {
          const familyName = parts[0];
          const propertyName = parts[1];

          if (!partFamilyTokens[familyName]) {
            partFamilyTokens[familyName] = [];
          }
          partFamilyTokens[familyName].push(propertyName);
          console.log(
            `[NAMING] Found part family token: ${familyName}.${propertyName}`
          );
        }
      }

      // Process each part family once with all its properties
      const processedFamilies = new Set<string>();

      // Replace tokens with actual values
      suffix = suffix.replace(tokenRegex, (match, token) => {
        console.log(`[NAMING] Processing token: ${token}`);

        // Handle nested properties like "column.zurring"
        const parts = token.split(".");
        let value: any = undefined;
        let alreadyProcessed = false;

        // First check if it's referencing a child part property
        if (parts.length > 1) {
          // Find the child by name (first part of the token)
          const childName = parts[0];
          const propertyName = parts[1];

          console.log(`[NAMING] Looking for ${childName}.${propertyName}`);

          // Check if this is the first property of a part family we're processing
          if (
            partFamilyTokens[childName] &&
            !processedFamilies.has(childName)
          ) {
            processedFamilies.add(childName);

            // Check if this references a part family in the recipe
            const partFamilyEntry = Object.entries(
              recipe.productGroups || {}
            ).find(
              ([key, group]: [string, any]) => group.partFamily === childName
            );

            if (partFamilyEntry) {
              console.log(
                `[NAMING] Found part family "${childName}" in recipe`
              );

              // Find ALL children matching this part family
              const matchingChildren =
                wrapper.properties?.partRecipe?.children?.filter((c: any) => {
                  const childFilename = c.properties?.productGroup?.filename;
                  return Object.entries(recipe.productGroups || {}).some(
                    ([key, group]: [string, any]) =>
                      group.partFamily === childName &&
                      group.productGroupName === childFilename
                  );
                }) || [];

              console.log(
                `[NAMING] Found ${matchingChildren.length} children matching part family "${childName}"`
              );

              // Collect values from each instance with ALL properties
              const instanceValues: string[] = [];

              for (const recipeChild of matchingChildren) {
                console.log(`[NAMING] Checking child:`, {
                  name: recipeChild.properties?.name,
                  productGroupName: recipeChild.properties?.productGroup?.name,
                  filename: recipeChild.properties?.productGroup?.filename,
                  properties: recipeChild.properties,
                });

                // Find the product group entry for this child to get its prefix
                let childPrefix = "";
                const childFilename =
                  recipeChild.properties?.productGroup?.filename;

                // Find which product group entry matches this child
                const productGroupEntry = Object.entries(
                  recipe.productGroups || {}
                ).find(
                  ([key, group]: [string, any]) =>
                    group.productGroupName === childFilename
                );

                if (productGroupEntry) {
                  const [key, group] = productGroupEntry as [string, any];
                  childPrefix = group.productGroupPrefix || "";
                  console.log(
                    `[NAMING] Using prefix "${childPrefix}" from recipe definition for ${childFilename}`
                  );
                } else {
                  // Fallback: extract from child name if not in recipe
                  const childNameProp = recipeChild.properties?.name;
                  if (childNameProp && typeof childNameProp === "string") {
                    const dashIndex = childNameProp.indexOf("-");
                    if (dashIndex > 0) {
                      childPrefix = childNameProp.substring(0, dashIndex);
                      console.log(
                        `[NAMING] Fallback: extracted prefix "${childPrefix}" from child name "${childNameProp}"`
                      );
                    }
                  }
                }

                // Collect ALL properties for this instance
                const instancePropertyValues: string[] = [];

                for (const propName of partFamilyTokens[childName]) {
                  // Check for the property
                  const propValue =
                    recipeChild.properties?.[propName] ||
                    recipeChild.properties?.productGroup?.[propName];

                  if (propValue !== undefined) {
                    console.log(
                      `[NAMING] Found ${propName} = ${propValue} in child ${recipeChild.properties?.name}`
                    );

                    // Apply substitutions if available
                    if (recipe.nameSubstitutions) {
                      const substitutions = recipe.nameSubstitutions[propName];

                      if (substitutions) {
                        let finalValue = "";

                        if (
                          typeof substitutions === "object" &&
                          !Array.isArray(substitutions)
                        ) {
                          // Mapping substitution
                          const mappedValue = (
                            substitutions as Record<string, any>
                          )[String(propValue)];
                          if (mappedValue !== undefined) {
                            finalValue = String(mappedValue);
                            console.log(
                              `[NAMING] Substituting ${propValue} -> ${finalValue}`
                            );
                          }
                        } else if (typeof substitutions === "string") {
                          // Boolean substitution
                          const isTruthy =
                            propValue === true || propValue === "true";
                          if (isTruthy) {
                            finalValue = substitutions;
                            console.log(
                              `[NAMING] Boolean substitution for ${propValue}: ${finalValue}`
                            );
                          }
                        }

                        if (finalValue) {
                          instancePropertyValues.push(finalValue);
                        }
                      }
                    }
                  }
                }

                // Build the instance value with all collected properties
                if (childPrefix) {
                  let instanceValue = childPrefix;
                  if (instancePropertyValues.length > 0) {
                    // Sort property values for consistency (e.g., S before Z)
                    instancePropertyValues.sort();
                    instanceValue = `${childPrefix}-${instancePropertyValues.join("")}`;
                  }
                  instanceValues.push(instanceValue);
                  console.log(
                    `[NAMING] Added instance value: "${instanceValue}"`
                  );
                }
              }

              // Join all instance values without deduplication
              value = instanceValues.join(", ");
              console.log(
                `[NAMING] Collected values for ${childName} part family: "${value}"`
              );

              // Mark that we've already handled substitutions and prefixes
              alreadyProcessed = true;
            }
          } else if (processedFamilies.has(childName)) {
            // This part family was already processed, return empty string
            console.log(
              `[NAMING] Part family "${childName}" already processed, returning empty`
            );
            return "";
          } else {
            console.log(
              `[NAMING] "${childName}" is not a part family, using single child lookup`
            );

            // Look in partRecipe children first
            const recipeChild = wrapper.properties?.partRecipe?.children?.find(
              (c: any) =>
                c.properties?.productGroup?.name
                  ?.toLowerCase()
                  .includes(childName.toLowerCase()) ||
                c.properties?.name
                  ?.toLowerCase()
                  .includes(childName.toLowerCase())
            );

            if (recipeChild) {
              console.log(`[NAMING] Found recipe child:`, {
                name: recipeChild.properties?.name,
                productGroupName: recipeChild.properties?.productGroup?.name,
                properties: recipeChild.properties,
                productGroup: recipeChild.properties?.productGroup,
              });

              // Get prefix from recipe definition if available
              let childPrefix = "";
              const childFilename =
                recipeChild.properties?.productGroup?.filename;

              // Find which product group entry matches this child
              const productGroupEntry = Object.entries(
                recipe.productGroups || {}
              ).find(
                ([key, group]: [string, any]) =>
                  group.productGroupName === childFilename
              );

              if (productGroupEntry) {
                const [key, group] = productGroupEntry as [string, any];
                childPrefix = group.productGroupPrefix || "";
                console.log(
                  `[NAMING] Using prefix "${childPrefix}" from recipe definition`
                );
              } else {
                // Fallback: extract from child name (e.g., "OCC" from "OCC-1")
                const childNameProp = recipeChild.properties?.name;
                if (childNameProp && typeof childNameProp === "string") {
                  const dashIndex = childNameProp.indexOf("-");
                  if (dashIndex > 0) {
                    childPrefix = childNameProp.substring(0, dashIndex);
                    console.log(
                      `[NAMING] Fallback: extracted prefix "${childPrefix}" from child name "${childNameProp}"`
                    );
                  }
                }
              }

              // Check multiple property locations
              value =
                recipeChild.properties?.[propertyName] ||
                recipeChild.properties?.productGroup?.[propertyName] ||
                recipeChild[propertyName];

              console.log(
                `[NAMING] Found ${childName}.${propertyName} in recipe child: ${value}`
              );

              // Store the prefix with the value for later substitution
              if (value !== undefined && childPrefix) {
                // Create a special marker to indicate this needs prefix handling
                value = { _prefixed: true, prefix: childPrefix, value: value };
                console.log(
                  `[NAMING] Marked value for prefix handling:`,
                  value
                );
              }
            }

            // If not found in recipe children, check wrapper.children
            if (value === undefined) {
              console.log(
                `[NAMING] Not found in recipe children, checking wrapper.children`
              );
              const child = wrapper.children.find((c) =>
                c.name.toLowerCase().includes(childName.toLowerCase())
              );
              if (child) {
                console.log(`[NAMING] Found wrapper child:`, {
                  name: child.name,
                  itemId: child.itemId,
                  properties: (child as any).properties || {},
                });

                // Check if we can find the corresponding recipe child to get the prefix
                let childPrefix = "";
                const correspondingRecipeChild =
                  wrapper.properties?.partRecipe?.children?.find(
                    (rc: any) =>
                      rc.properties?.productGroup?.itemId === child.itemId
                  );

                if (correspondingRecipeChild) {
                  const childFilename =
                    correspondingRecipeChild.properties?.productGroup?.filename;

                  // Try to get prefix from recipe definition first
                  const productGroupEntry = Object.entries(
                    recipe.productGroups || {}
                  ).find(
                    ([key, group]: [string, any]) =>
                      group.productGroupName === childFilename
                  );

                  if (productGroupEntry) {
                    const [key, group] = productGroupEntry as [string, any];
                    childPrefix = group.productGroupPrefix || "";
                    console.log(
                      `[NAMING] Using prefix "${childPrefix}" from recipe definition for wrapper child`
                    );
                  } else if (correspondingRecipeChild.properties?.name) {
                    // Fallback to extracting from name
                    const childNameProp =
                      correspondingRecipeChild.properties.name;
                    const dashIndex = childNameProp.indexOf("-");
                    if (dashIndex > 0) {
                      childPrefix = childNameProp.substring(0, dashIndex);
                      console.log(
                        `[NAMING] Fallback: found prefix "${childPrefix}" from corresponding recipe child "${childNameProp}"`
                      );
                    }
                  }
                }

                // Look for the property - it might be on the child directly
                value = (child as any)[propertyName];
                console.log(
                  `[NAMING] Found ${childName}.${propertyName} in wrapper child: ${value}`
                );

                // Apply prefix if found
                if (value !== undefined && childPrefix) {
                  value = {
                    _prefixed: true,
                    prefix: childPrefix,
                    value: value,
                  };
                  console.log(
                    `[NAMING] Marked wrapper child value for prefix handling:`,
                    value
                  );
                }
              }
            }
          }
        } else {
          // Single property name - check multiple locations
          console.log(`[NAMING] Looking for single property: ${token}`);

          // For single properties, check the parent product group defined in the recipe
          let parentChild = null;
          if (recipe.parentProductGroup) {
            console.log(
              `[NAMING] Looking for parent product group: ${recipe.parentProductGroup}`
            );

            parentChild = wrapper.properties?.partRecipe?.children?.find(
              (c: any) =>
                c.properties?.productGroup?.filename ===
                recipe.parentProductGroup
            );

            if (parentChild) {
              console.log(
                `[NAMING] Found parent child from recipe definition:`,
                {
                  name: parentChild.properties?.name,
                  productGroupName: parentChild.properties?.productGroup?.name,
                  filename: parentChild.properties?.productGroup?.filename,
                }
              );

              // Check parent properties first
              value =
                parentChild.properties?.[token] ||
                parentChild.properties?.productGroup?.[token];

              if (value !== undefined) {
                console.log(
                  `[NAMING] Found ${token} in parent child: ${value}`
                );
              }
            } else {
              console.log(
                `[NAMING] Warning: Parent product group "${recipe.parentProductGroup}" not found in children`
              );
            }
          }

          // If not found in parent, fall back to wrapper properties
          if (value === undefined) {
            value =
              wrapper.properties?.[token] ||
              wrapper.properties?.partRecipe?.[token] ||
              wrapper[token as keyof WrapperEntry];

            console.log(
              `[NAMING] Looking for ${token} in wrapper properties: found value ${value}`
            );
          }
        }

        // Apply name substitutions if available
        if (
          value !== undefined &&
          recipe.nameSubstitutions &&
          !alreadyProcessed
        ) {
          const substitutionKey = parts[parts.length - 1];
          const substitutions = recipe.nameSubstitutions[substitutionKey];

          // Check if this is a prefixed value
          let prefix = "";
          let actualValue = value;
          if (value && typeof value === "object" && value._prefixed) {
            prefix = value.prefix;
            actualValue = value.value;
            console.log(
              `[NAMING] Processing prefixed value: prefix="${prefix}", value="${actualValue}"`
            );
          }

          if (substitutions) {
            if (
              typeof substitutions === "object" &&
              !Array.isArray(substitutions)
            ) {
              // It's a mapping object
              const mappedValue = (substitutions as Record<string, any>)[
                String(actualValue)
              ];
              if (mappedValue !== undefined) {
                console.log(
                  `[NAMING] Substituting ${actualValue} -> ${mappedValue}`
                );
                value = prefix ? `${prefix}-${mappedValue}` : mappedValue;
                console.log(`[NAMING] Final substituted value: ${value}`);
              } else if ((substitutions as any).useGridSize === true) {
                // Dynamic grid-size conversion when explicit mapping not found
                const mmVal =
                  typeof actualValue === "string"
                    ? parseFloat(actualValue)
                    : Number(actualValue);
                if (!Number.isNaN(mmVal)) {
                  const gridVal = mmToGrid(mmVal);
                  value = prefix ? `${prefix}-${gridVal}` : gridVal;
                  console.log(
                    `[NAMING] Converted ${actualValue}mm to grid string ${gridVal}`
                  );
                } else {
                  // Fallback when value is not numeric
                  value = prefix ? `${prefix}-${actualValue}` : actualValue;
                }
              } else {
                // No substitution found, use original value with prefix if applicable
                value = prefix ? `${prefix}-${actualValue}` : actualValue;
              }
            } else if (typeof substitutions === "string") {
              // Handle boolean strings properly
              const isTruthy = actualValue === true || actualValue === "true";
              const substitutedValue = isTruthy ? substitutions : "";
              value =
                prefix && substitutedValue
                  ? `${prefix}-${substitutedValue}`
                  : substitutedValue;
              console.log(
                `[NAMING] Boolean substitution for ${actualValue}: ${substitutedValue}, final: ${value}`
              );
            }
          } else if (prefix) {
            // No substitutions defined, but we have a prefix
            value = `${prefix}-${actualValue}`;
            console.log(`[NAMING] No substitution, using prefix: ${value}`);
          }
        } else if (
          value &&
          typeof value === "object" &&
          value._prefixed &&
          !alreadyProcessed
        ) {
          // Handle prefixed values even when no substitutions are defined
          value = `${value.prefix}-${value.value}`;
          console.log(
            `[NAMING] No substitutions defined, using prefixed value: ${value}`
          );
        }

        return value !== undefined && value !== null ? String(value) : "";
      });

      // Clean up multiple commas and trailing commas
      suffix = suffix
        .replace(/,\s*,/g, ",")
        .replace(/,\s*$/, "")
        .replace(/^\s*,/, "")
        .trim();
      if (suffix) {
        assemblyName += ", " + suffix;
      }
    }

    console.log(`[NAMING] Generated assembly name: ${assemblyName}`);
    return assemblyName;
  }

  // --- Fetch CSYS & assemblies for the current project (Kitchen no longer downloads run data) ---
  async function fetchProjectData() {
    try {
      loading = true;

      const [csysResp, assembliesResp] = await Promise.all([
        fetch("/api/db"),
        fetch(`/api/db/assemblies?projectId=${currentProject?.projectId}`),
      ]);

      const csysJson = await csysResp.json();
      csysData = Array.isArray(csysJson) ? csysJson : [];

      const assembliesJson = await assembliesResp.json();
      assembliesData = Array.isArray(assembliesJson) ? assembliesJson : [];

      console.log(
        `[DEBUG] Loaded ${assembliesData.length} assemblies from database`
      );
    } catch (err) {
      console.error("Kitchen project data fetch failed", err);
      error = err instanceof Error ? err.message : String(err);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    fetchProjectData();
  });

  // Refetch when the project context changes
  $: if (currentProject) {
    fetchProjectData();
  }
</script>

<div class="space-y-4">
  <h2 class="text-lg font-bold">Welcome, Chef! 👨‍🍳</h2>

  {#if loading}
    <p class="text-gray-500">Loading run data…</p>
  {:else if error}
    <p class="text-red-600 text-sm">{error}</p>
  {:else if wrappers.length === 0}
    <p class="text-gray-500">
      No wrapped recipes found in run data. Are you sure you revisioned the run?
    </p>
  {:else}
    <div class="space-y-4">
      {#each Object.entries(groupedByRecipe) as [recipeName, hashGroups]}
        {@const totalInstances = Object.values(hashGroups).flat().length}
        {@const existingCombos = getComboAssembliesByRecipe(recipeName)}
        <div class="bg-gray-50 border rounded-lg overflow-hidden">
          <!-- Recipe Header -->
          <div class="bg-gray-100 px-4 py-3 border-b">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-3">
                <h3 class="font-semibold text-gray-900">{recipeName}</h3>
                <span class="text-sm text-gray-600"
                  >({totalInstances} instances, {Object.keys(hashGroups).length}
                  unique)</span
                >
              </div>
              <div class="flex gap-2">
                {#if existingCombos.length > 0}
                  <div class="flex items-center gap-2 text-sm">
                    <span class="text-gray-600">Combo Built:</span>
                    {#each existingCombos as combo}
                      <span
                        class="px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-medium"
                      >
                        TC: {combo.teamcenterID} Rev: {combo.revision}
                      </span>
                    {/each}
                  </div>
                {/if}
                <button
                  class="inline-flex items-center px-3 py-1.5 text-sm font-medium rounded bg-purple-600 hover:bg-purple-700 text-white disabled:opacity-50"
                  on:click={() => handleBuildCombo(hashGroups)}
                  disabled={Object.values(hashGroups)
                    .flat()
                    .some((t) => t.hash === "NEEDS_CSYS") ||
                    buildingComboRecipe === recipeName}
                >
                  {#if buildingComboRecipe === recipeName}
                    Building Combo...
                  {:else}
                    Build Combo
                  {/if}
                </button>
              </div>
            </div>
          </div>

          <!-- Hash Groups -->
          <div class="space-y-0">
            {#each Object.entries(hashGroups) as [hash, hashWrappers]}
              {@const firstWrapper = hashWrappers[0]}
              {@const w = firstWrapper.wrapper}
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
                      ><path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M9 5l7 7-7 7"
                      /></svg
                    >
                    <div class="flex flex-col">
                      <div class="flex items-center gap-2">
                        <span class="font-medium text-gray-900"
                          >{generateRecipeAssemblyName(w)}</span
                        >
                        {#if hashWrappers.length > 1}
                          <span
                            class="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium"
                          >
                            {hashWrappers.length}x identical
                          </span>
                        {/if}
                      </div>
                      <div class="flex items-center gap-2 text-xs">
                        <span class="text-gray-500"
                          >({w.children.length} parts)</span
                        >
                        <span
                          class="px-1.5 py-0.5 bg-gray-100 text-gray-700 rounded font-mono"
                        >
                          {hash}
                        </span>
                        {#if firstWrapper.hash === "NEEDS_CSYS"}
                          <span
                            class="px-1.5 py-0.5 bg-red-100 text-red-700 rounded"
                            >Missing CSYS</span
                          >
                        {:else if firstWrapper.existingAssembly}
                          <span
                            class="px-1.5 py-0.5 bg-green-100 text-green-700 rounded"
                            >✓ Exists</span
                          >
                        {:else}
                          <span
                            class="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded"
                            >New</span
                          >
                        {/if}
                      </div>
                    </div>
                  </div>
                  <div class="flex gap-2 items-center">
                    {#if !firstWrapper.existingAssembly && firstWrapper.hash !== "NEEDS_CSYS"}
                      <button
                        class="inline-flex items-center px-2.5 py-1 text-xs font-medium rounded bg-blue-600 hover:bg-blue-700 text-white"
                        on:click|stopPropagation={() =>
                          handleBuild(
                            firstWrapper.payload,
                            w.recipeName,
                            firstWrapper.hash,
                            w
                          )}
                        disabled={!firstWrapper.payload}
                      >
                        Build
                      </button>
                    {:else if firstWrapper.existingAssembly}
                      <div class="text-right">
                        <div class="text-sm font-medium text-gray-900">
                          {firstWrapper.existingAssembly.teamcenterID}
                        </div>
                        <div class="text-xs text-gray-500">
                          Rev {firstWrapper.existingAssembly.revision}
                        </div>
                      </div>
                    {/if}
                    <!-- Commenting out Place in World button as requested
                    <button
                      class="inline-flex items-center px-2.5 py-1 text-xs font-medium rounded bg-teal-600 hover:bg-teal-700 text-white"
                      on:click|stopPropagation={() =>
                        handlePlacePartial(hashWrappers)}
                      disabled={buildingPlaceWorld}
                    >
                      {#if buildingPlaceWorld}
                        Placing...
                      {:else}
                        Place in World (PARTIAL)
                      {/if}
                    </button>
                    -->
                  </div>
                </summary>

                <!-- HASH Input Section -->
                {#if expandedHash.has(w.id) && firstWrapper.hashInput}
                  <div
                    class="px-3 py-2 bg-orange-900 border-b border-orange-700"
                  >
                    <div class="flex items-center justify-between mb-2">
                      <span class="text-sm font-medium text-orange-100"
                        >HASH Input Data</span
                      >
                      <div class="flex gap-2">
                        <button
                          class="px-2 py-1 text-xs bg-orange-700 hover:bg-orange-600 text-orange-200 rounded"
                          on:click={() => {
                            navigator.clipboard.writeText(
                              firstWrapper.hashInput.stringified
                            );
                            toast.success(
                              "Stringified hash input copied to clipboard"
                            );
                          }}
                        >
                          Copy String
                        </button>
                        <button
                          class="px-2 py-1 text-xs bg-orange-700 hover:bg-orange-600 text-orange-200 rounded"
                          on:click={() => {
                            navigator.clipboard.writeText(
                              JSON.stringify(firstWrapper.hashInput, null, 2)
                            );
                            toast.success(
                              "Full hash input copied to clipboard"
                            );
                          }}
                        >
                          Copy JSON
                        </button>
                      </div>
                    </div>

                    <div class="space-y-3">
                      <div>
                        <div class="text-xs font-medium text-orange-200 mb-1">
                          Original Parts ({firstWrapper.hashInput.originalParts
                            ?.length || 0}):
                        </div>
                        <pre
                          class="text-xs text-orange-300 overflow-x-auto whitespace-pre-wrap bg-orange-800 p-2 rounded border max-h-32 overflow-y-auto">{JSON.stringify(
                            firstWrapper.hashInput.originalParts,
                            null,
                            2
                          )}</pre>
                      </div>

                      <div>
                        <div class="text-xs font-medium text-orange-200 mb-1">
                          Canonicalized Parts ({firstWrapper.hashInput
                            .canonicalized?.length || 0}):
                        </div>
                        <pre
                          class="text-xs text-orange-300 overflow-x-auto whitespace-pre-wrap bg-orange-800 p-2 rounded border max-h-32 overflow-y-auto">{JSON.stringify(
                            firstWrapper.hashInput.canonicalized,
                            null,
                            2
                          )}</pre>
                      </div>

                      <div>
                        <div class="text-xs font-medium text-orange-200 mb-1">
                          Stringified (what gets hashed):
                        </div>
                        <pre
                          class="text-xs text-orange-300 overflow-x-auto whitespace-pre-wrap bg-orange-800 p-2 rounded border max-h-48 overflow-y-auto">{firstWrapper
                            .hashInput.stringified}</pre>
                      </div>

                      <div class="text-xs text-orange-200">
                        <strong>Final Hash:</strong>
                        <span class="font-mono bg-orange-800 px-1 rounded"
                          >{firstWrapper.hash}</span
                        >
                      </div>
                    </div>
                  </div>
                {/if}

                <!-- RAW Payload Section -->
                {#if expandedRaw.has(w.id) && firstWrapper.payload}
                  <div class="px-3 py-2 bg-gray-900 border-b border-gray-700">
                    <div class="flex items-center justify-between mb-2">
                      <span class="text-sm font-medium text-gray-100"
                        >RAW Centered Payload</span
                      >
                      <button
                        class="px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 text-gray-200 rounded"
                        on:click={() => {
                          navigator.clipboard.writeText(
                            JSON.stringify(firstWrapper.payload, null, 2)
                          );
                          toast.success("RAW payload copied to clipboard");
                        }}
                      >
                        Copy JSON
                      </button>
                    </div>
                    <pre
                      class="text-xs text-gray-300 overflow-x-auto whitespace-pre-wrap bg-gray-800 p-3 rounded border max-h-96 overflow-y-auto">{JSON.stringify(
                        firstWrapper.payload,
                        null,
                        2
                      )}</pre>
                  </div>
                {/if}

                <!-- Assembly Status Section -->
                {#if firstWrapper.existingAssembly}
                  <div class="px-3 py-2 bg-green-50 border-b border-green-200">
                    <div class="flex items-center justify-between text-sm">
                      <span class="text-green-700"
                        >✓ Exact Hash Match Found</span
                      >
                      <button
                        class="px-2 py-1 text-xs bg-green-100 hover:bg-green-200 text-green-800 rounded"
                        on:click={() => {
                          navigator.clipboard.writeText(
                            firstWrapper.existingAssembly.teamcenterID
                          );
                          toast.success("TC ID copied to clipboard");
                        }}
                      >
                        {firstWrapper.existingAssembly.teamcenterID} Rev {firstWrapper
                          .existingAssembly.revision}
                      </button>
                    </div>
                    <div class="text-xs text-green-600 mt-1">
                      Hash: {firstWrapper.hash}
                    </div>
                  </div>
                {:else if firstWrapper.assemblyMatches.length > 0}
                  <div
                    class="px-3 py-2 bg-yellow-50 border-b border-yellow-200"
                  >
                    <div class="text-sm text-yellow-700">
                      ⚠ {firstWrapper.assemblyMatches.length} Similar Assemblies
                      Found
                    </div>
                    <div class="text-xs text-yellow-600 mt-1">
                      Hash: {firstWrapper.hash}
                    </div>
                  </div>
                {:else if firstWrapper.hash !== "NEEDS_CSYS"}
                  <div class="px-3 py-2 bg-blue-50 border-b border-blue-200">
                    <div class="text-sm text-blue-700">
                      No existing assemblies found
                    </div>
                    <div class="text-xs text-blue-600 mt-1">
                      Hash: {firstWrapper.hash}
                    </div>
                  </div>
                {/if}

                <div class="p-3 bg-gray-50">
                  <table class="min-w-full text-xs divide-y divide-gray-200">
                    <thead>
                      <tr class="bg-gray-100 text-gray-600">
                        <th class="px-2 py-2 text-left">TC ID</th>
                        <th class="pl-1 pr-4 py-2 text-left">REV</th>
                        <th class="px-4 py-2 text-left">Name</th>
                        <th class="px-2 py-2 text-left">CSYS</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-gray-200 bg-white">
                      {#each firstWrapper.parts as part, i}
                        <tr class="even:bg-gray-50">
                          <td
                            class="px-2 py-1 whitespace-nowrap font-mono text-gray-800"
                            >{part.itemId}</td
                          >
                          <td class="pl-1 pr-4 py-1">{part.revision}</td>
                          <td class="px-4 py-1"
                            >{part.name}{#if part.count > 1}
                              <span class="font-bold pl-1">({part.count}x)</span
                              >{/if}</td
                          >
                          <td class="px-2 py-1">
                            {#if part.csysRevision}
                              <span
                                class="inline-flex items-center px-1.5 py-0.5 rounded text-xs bg-green-100 text-green-800"
                              >
                                Rev {part.csysRevision}
                              </span>
                            {:else}
                              <span
                                class="inline-flex items-center px-1.5 py-0.5 rounded text-xs bg-red-100 text-red-800"
                              >
                                Missing
                              </span>
                            {/if}
                          </td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </div>
                <!-- Inline controls moved below table -->
                <!-- <div class="flex gap-3 px-3 py-2 bg-gray-100 border-t">
                  <button
                    class="flex-1 inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium rounded bg-gray-600 hover:bg-gray-700 text-white disabled:opacity-50"
                    on:click={() => toggleRawView(w.id)}
                    disabled={!firstWrapper.payload}
                  >
                    {expandedRaw.has(w.id) ? "Hide RAW" : "Show RAW"}
                  </button>
                  <button
                    class="flex-1 inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium rounded bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-50"
                    on:click={() => toggleHashView(w.id)}
                    disabled={!firstWrapper.hashInput}
                  >
                    {expandedHash.has(w.id) ? "Hide HASH" : "Show HASH"}
                  </button>
                </div> -->
              </details>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/if}

  <!-- <div class="mt-6">
    <h3 class="text-sm font-medium text-gray-900">
      Batch Parts ({$batchParts.length})
    </h3>
    {#if $batchParts.length === 0}
      <p class="mt-1 text-xs text-gray-500">Nothing selected yet.</p>
    {:else}
      <ul class="mt-2 list-disc list-inside text-xs text-gray-600 space-y-1">
        {#each $batchParts as p}
          <li>{p.itemId}\{p.revision}</li>
        {/each}
      </ul>
    {/if}
  </div> -->
</div>
