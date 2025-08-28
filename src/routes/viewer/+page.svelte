<script lang="ts">
  import { onMount } from "svelte";
  import { writable, derived } from "svelte/store";
  import { page } from "$app/stores";
  import { goto } from "$app/navigation";
  import { CoverApi } from "$lib/services/cover-api";
  import ProjectPlanSelector from "$lib/components/pgd/ProjectPlanSelector.svelte";
  import RunVisualization from "$lib/components/RunVisualization.svelte";
  import Tooltip from "$lib/components/Tooltip.svelte";
  import CreateUsecase from "$lib/components/CreateUsecase.svelte";
  import ObjectFooter from "$lib/components/pgd/ObjectFooter.svelte";
  import type {
    ProjectPlan,
    RunOutput,
    ViewType,
    AutogenResponse,
    ComboAssemblyState,
    ProductGroupState,
    PlacementMode,
    UngeneratedPart,
    PlacedPart,
    PlacementSession,
    SystemType,
  } from "$lib/types/viewer.types";
  import {
    normalizeRunOutputs,
    buildComboAssemblyStates,
  } from "$lib/utils/viewer-normalizers";
  import { USE_CASE_CONFIGS } from "$lib/hardcoded/usecase";
  import { addHPanelJoistHoles } from "$lib/utils/hpanelViewModifier";
  import { partCatalogs, getPartById } from "$lib/hardcoded/parts-catalog";
  import { generateColorMap } from "$lib/hardcoded/colors";

  // Reactive stores with proper typing
  const projectPlans = writable<ProjectPlan[]>([]);
  const selectedProjectPlanId = writable<string | null>(null);
  const runOutputs = writable<RunOutput[]>([]);
  const visibleOutputs = writable<RunOutput[]>([]);
  const loading = writable(false);
  const error = writable<string | null>(null);

  // Rendered dataset (visible outputs + optional joist holes)
  let displayedOutputs: RunOutput[] = [];

  // New stores for autogen data
  const rawAutogenResponse = writable<AutogenResponse | null>(null);
  const comboAssemblyStates = writable<ComboAssemblyState[]>([]);

  // Manual run ID handling
  const manualRunId = writable("");
  const manualRunIdActive = writable(false);

  // Joist-hole view toggle
  const joistHolesEnabled = writable(false);

  // View configuration
  const selectedUseCase = writable<string | null>(null);

  // Current view type
  const currentView = writable<ViewType>("channel");

  // Use-case builder state
  const usecaseBuilderActive = writable(false);
  const builderColorOverrides = writable<Record<string, string>>({});
  const builderLayerConfig = writable<Record<string, string[]>>({});

  // Flip controls
  const flipX = writable(false);
  const flipY = writable(false);
  // Grid visibility controls
  const showGrid = writable(true);
  const showSubgrid = writable(true);

  const currentRunId = writable<string | null>(null);

  // Derived store for the effective color overrides
  const effectiveColorOverrides = derived(
    [selectedUseCase, usecaseBuilderActive, builderColorOverrides],
    ([$selectedUseCase, $usecaseBuilderActive, $builderColorOverrides]) => {
      if ($usecaseBuilderActive) {
        return $builderColorOverrides;
      }
      if ($selectedUseCase && USE_CASE_CONFIGS[$selectedUseCase]) {
        return USE_CASE_CONFIGS[$selectedUseCase].colorOverrides;
      }
      return {};
    }
  );

  // Placement system state
  let placementSession: PlacementSession | null = null;
  let selectedSystemType: SystemType | null = null;
  let showObjectFooter = false;

  // Initialize placement session when needed
  function initializePlacementSession() {
    if (!placementSession) {
      placementSession = {
        mode: "view",
        placedParts: [],
        gridIntersections: [],
        systemFilter: undefined,
        snapToMinor: false,
      };
    }
  }

  // Handle placement mode changes
  function handleModeChange(event: CustomEvent<{ mode: PlacementMode }>) {
    initializePlacementSession();
    placementSession!.mode = event.detail.mode;

    // Show footer when not in view mode
    showObjectFooter = event.detail.mode !== "view";

    // Trigger reactivity
    placementSession = placementSession;
  }

  // Handle part selection
  function handlePartSelect(event: CustomEvent<{ part: UngeneratedPart }>) {
    initializePlacementSession();
    placementSession!.selectedPartType = event.detail.part;
    placementSession = placementSession;
  }

  // Handle system filter
  function handleSystemFilter(
    event: CustomEvent<{ systemType: SystemType | null }>
  ) {
    selectedSystemType = event.detail.systemType;
    if (placementSession) {
      placementSession.systemFilter = event.detail.systemType || undefined;
    }
  }

  // Handle part placement
  function handlePartPlaced(
    event: CustomEvent<{ part: PlacedPart; position: { x: number; y: number } }>
  ) {
    if (!placementSession) return;

    placementSession.placedParts.push(event.detail.part);
    placementSession = placementSession;

    console.log("Part placed:", event.detail);
  }

  // Handle session update (for snap mode changes)
  function handleSessionUpdate(
    event: CustomEvent<{ session: PlacementSession }>
  ) {
    placementSession = event.detail.session;
  }

  // Handle session reset
  function handleSessionReset() {
    placementSession = {
      mode: "view",
      placedParts: [],
      gridIntersections: [],
      systemFilter: undefined,
      snapToMinor: false,
    };
    showObjectFooter = false;
  }

  // Handle session save
  function handleSessionSave(
    event: CustomEvent<{ session: PlacementSession }>
  ) {
    console.log("Saving placement session:", event.detail.session);
    // Here you would typically save to backend
    // For now, just log it
    alert(
      `Session saved with ${event.detail.session.placedParts.length} placed parts!`
    );
  }

  // Handle colour overrides from use-case builder
  function handleColorChange(
    event: CustomEvent<{ overrides: Record<string, string> }>
  ) {
    builderColorOverrides.set(event.detail.overrides);
  }

  function handleLayerChange(
    event: CustomEvent<{ config: Record<string, string[]> }>
  ) {
    builderLayerConfig.set(event.detail.config);
  }

  // Toggle ObjectFooter visibility
  function toggleObjectFooter() {
    showObjectFooter = !showObjectFooter;
    if (showObjectFooter) {
      initializePlacementSession();
    }
  }

  // Sync manual run ID with URL parameters
  $: {
    const urlRunId = $page.url.searchParams.get("runId");
    if (urlRunId && urlRunId !== $manualRunId) {
      manualRunId.set(urlRunId);
      manualRunIdActive.set(true);
    }
  }

  // Update URL when manual run ID changes
  function updateURLWithRunId(runId: string) {
    if (runId.trim()) {
      const url = new URL($page.url);
      url.searchParams.set("runId", runId.trim());
      goto(url.toString(), { replaceState: true });
    } else {
      const url = new URL($page.url);
      url.searchParams.delete("runId");
      goto(url.toString(), { replaceState: true });
    }
  }

  // Handle manual run ID activation
  function handleManualRunIdSubmit() {
    const trimmedId = $manualRunId.trim();
    if (trimmedId) {
      manualRunIdActive.set(true);
      updateURLWithRunId(trimmedId);
      // Clear project plan selection when using manual run ID
      selectedProjectPlanId.set(null);
    }
  }

  // Handle manual run ID input changes
  function handleManualRunIdInput(event: Event) {
    const target = event.target as HTMLInputElement;
    manualRunId.set(target.value);
  }

  // Clear manual run ID
  function clearManualRunId() {
    manualRunId.set("");
    manualRunIdActive.set(false);
    updateURLWithRunId("");
  }

  // New combo assembly filtering
  $: {
    if ($rawAutogenResponse) {
      const states = buildComboAssemblyStates($rawAutogenResponse);
      comboAssemblyStates.set(states);
    }
  }

  // Update visibility based on selected use case
  $: {
    if ($rawAutogenResponse) {
      // Base states from raw response
      const baseStates = buildComboAssemblyStates($rawAutogenResponse);
      const useCaseConfig =
        $selectedUseCase && USE_CASE_CONFIGS[$selectedUseCase];

      if (useCaseConfig && !$usecaseBuilderActive) {
        // Apply use case visibility rules
        const config = useCaseConfig.layerVisibility;
        const visibleCombos = Object.keys(config);

        comboAssemblyStates.set(
          baseStates.map((combo) => {
            const isVisible = visibleCombos.includes(combo.key);
            const visiblePgs = new Set(config[combo.key] || []);
            return {
              ...combo,
              visible: isVisible,
              productGroups: combo.productGroups.map((pg) => ({
                ...pg,
                visible: visiblePgs.size === 0 || visiblePgs.has(pg.key),
              })),
            };
          })
        );
      } else if (!$usecaseBuilderActive) {
        // Default: all visible
        comboAssemblyStates.set(
          baseStates.map((combo) => ({
            ...combo,
            visible: true,
            productGroups: combo.productGroups.map((pg) => ({
              ...pg,
              visible: true,
            })),
          }))
        );
      }
      // If builder is active, we let the builder drive the state directly
    }
  }

  // Filter outputs based on combo assembly and product group visibility
  $: {
    if ($rawAutogenResponse && $comboAssemblyStates.length > 0) {
      visibleOutputs.set(
        $runOutputs.filter((output) => {
          const comboKey = output.properties?.comboAssembly;
          const pgKey = output.properties?.productGroupKey;

          if (!comboKey || !pgKey) return false;

          const comboState = $comboAssemblyStates.find(
            (c) => c.key === comboKey
          );
          if (!comboState?.visible) return false;

          const pgState = comboState.productGroups.find(
            (pg) => pg.key === pgKey
          );
          return pgState?.visible ?? false;
        })
      );
    } else if ($runOutputs.length > 0) {
      visibleOutputs.set([]);
    }
  }

  // Apply joist-hole view modifier when enabled
  $: displayedOutputs = $joistHolesEnabled
    ? addHPanelJoistHoles($visibleOutputs)
    : $visibleOutputs;

  // Apply builder layer filtering (show nothing until selected)
  $: builderFilteredOutputs = $usecaseBuilderActive
    ? displayedOutputs.filter((o) => {
        const comboKey = o.properties?.comboAssembly;
        const pgKey = o.properties?.productGroupKey;
        if (!comboKey || !$builderLayerConfig[comboKey]) return false;
        const allowed = $builderLayerConfig[comboKey];
        if (allowed.length === 0) return true;
        return allowed.includes(pgKey);
      })
    : displayedOutputs;

  // New combo assembly toggle functions
  function toggleComboAssembly(comboKey: string) {
    comboAssemblyStates.update((states) => {
      return states.map((combo) => {
        if (combo.key === comboKey) {
          return { ...combo, visible: !combo.visible };
        }
        return combo;
      });
    });
  }

  function toggleComboExpansion(comboKey: string) {
    comboAssemblyStates.update((states) => {
      return states.map((combo) => {
        if (combo.key === comboKey) {
          return { ...combo, expanded: !combo.expanded };
        }
        return combo;
      });
    });
  }

  function toggleProductGroup(comboKey: string, pgKey: string) {
    comboAssemblyStates.update((states) => {
      return states.map((combo) => {
        if (combo.key === comboKey) {
          const updatedProductGroups = combo.productGroups.map((pg) => {
            if (pg.key === pgKey) {
              return { ...pg, visible: !pg.visible };
            }
            return pg;
          });
          return { ...combo, productGroups: updatedProductGroups };
        }
        return combo;
      });
    });
  }

  function toggleAllCombos() {
    const allVisible = $comboAssemblyStates.every((combo) => combo.visible);
    comboAssemblyStates.update((states) => {
      return states.map((combo) => ({ ...combo, visible: !allVisible }));
    });
  }

  // Copies centres of joist holes and source H-Panel geometries to clipboard
  function copyHoleData() {
    try {
      const holes = displayedOutputs.filter(
        (o) => o.properties?.type === "joistHole"
      );
      const panels = $runOutputs.filter(
        (o) =>
          o.geometry.type === "polygon" &&
          o.properties?.productGroup?.filename === "HPanel Roof Assembly"
      );

      const payload = {
        holes: holes.map((h) => ({
          id: h.id,
          coordinates: h.geometry.coordinates,
        })),
        hpanels: panels.map((p) => ({
          id: p.id,
          coordinates: p.geometry.coordinates,
        })),
      };

      navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    } catch (err) {
      console.error("Failed to copy hole data", err);
    }
  }

  // Fetch project plans on mount
  async function fetchProjectPlans() {
    loading.set(true);
    error.set(null);

    try {
      // Fetch project plans from Postgres
      const result = await CoverApi.Postgres.$revs_file_content({
        params: { datatype: "projectPlan" },
      });

      console.log("[Viewer] Raw project plans response:", result);

      const projectPlanDict =
        (result as any)?.data?.datatypes?.projectPlan || {};

      const plans: ProjectPlan[] = Object.entries(projectPlanDict).map(
        ([key, value]: [string, any]) => {
          const buildings = value?.content?.buildings || {};
          let runId: string | null = null;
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
            runId: runId ?? "",
            buildingCount: value?.content?.buildingCount ?? 0,
          };
        }
      );

      console.log("[Viewer] Normalized plans:", plans);
      projectPlans.set(plans);

      // Auto-select first plan with a valid runId if available
      const planWithRunId = plans.find((p: ProjectPlan) => p.runId);
      if (planWithRunId) {
        selectedProjectPlanId.set(planWithRunId.id);
      } else if (plans.length > 0) {
        selectedProjectPlanId.set(plans[0].id);
      }
    } catch (err) {
      console.error("[Viewer] Error fetching project plans:", err);
      error.set(
        err instanceof Error ? err.message : "Failed to fetch project plans"
      );
    } finally {
      loading.set(false);
    }
  }

  // Fetch run content when project plan changes
  async function fetchRunContent(runId: string) {
    if (!runId) return;

    loading.set(true);
    error.set(null);

    try {
      const response = await CoverApi.Bob.run({
        params: { id: runId, usecase: "autogen" },
        query: { _env: "local" },
      });

      console.log("[Viewer] Raw run response:", response);

      // Store raw response for autogen format (handle nested data.data structure)
      if (
        response?.data?.data?.cadGeneration ||
        response?.data?.cadGeneration
      ) {
        rawAutogenResponse.set(response as unknown as AutogenResponse);
      } else {
        rawAutogenResponse.set(null);
      }

      // Use normalizer to convert raw response to typed data
      const outputs = normalizeRunOutputs(response);

      console.log("[Viewer] Normalized outputs:", outputs.length, "items");
      console.log("[Viewer] First normalized output:", outputs[0]);

      runOutputs.set(outputs);
    } catch (err) {
      console.error("[Viewer] Error fetching run data:", err);
      error.set(
        err instanceof Error ? err.message : "Failed to fetch run data"
      );
    } finally {
      loading.set(false);
    }
  }

  // Handle project plan selection
  function handleProjectPlanChange(event: CustomEvent<{ planId: string }>) {
    selectedProjectPlanId.set(event.detail.planId);
  }

  // Reactive effect to fetch run content - prioritize manual run ID over project plan
  $: {
    let targetRunId: string | null = null;

    if ($manualRunIdActive && $manualRunId.trim()) {
      // Manual run ID takes priority
      targetRunId = $manualRunId.trim();
    } else if ($selectedProjectPlanId) {
      // Fall back to project plan run ID
      const plan = $projectPlans.find((p) => p.id === $selectedProjectPlanId);
      targetRunId = plan?.runId || null;
    }

    if (targetRunId && targetRunId !== $currentRunId) {
      currentRunId.set(targetRunId);
      fetchRunContent(targetRunId);
    }
  }

  // Tooltip state (disabled by default)
  let tooltipEnabled = false;
  let tooltipVisible = false;
  let tooltipX = 0;
  let tooltipY = 0;
  let tooltipItem: RunOutput | null = null;

  // Product group expansion state
  let expandedProductGroups = new Set<string>();

  // Legend interaction state
  let hoveredTcId: string | null = null;
  let selectedTcId: string | null = null;

  // Overlay location and mode state
  let overlayInSidebar = false;
  let sidebarOverlayMode: "combo" | "productGroup" = "productGroup";

  // Legend event handlers
  function handleLegendItemHover(tcId: string) {
    hoveredTcId = tcId;
  }

  function handleLegendItemLeave() {
    hoveredTcId = null;
  }

  function handleLegendItemClick(tcId: string) {
    selectedTcId = selectedTcId === tcId ? null : tcId;
  }

  // Overlay control handlers
  function toggleOverlayLocation() {
    overlayInSidebar = !overlayInSidebar;
  }

  function setSidebarOverlayMode(mode: "combo" | "productGroup") {
    sidebarOverlayMode = mode;
  }

  function handleItemHover(
    event: CustomEvent<{ item: RunOutput; x: number; y: number }>
  ) {
    if (!tooltipEnabled) return;
    tooltipVisible = true;
    tooltipX = event.detail.x;
    tooltipY = event.detail.y;
    tooltipItem = event.detail.item;
  }

  function handleItemLeave() {
    if (!tooltipEnabled) return;
    tooltipVisible = false;
    tooltipItem = null;
  }

  function toggleProductGroupExpansion(comboKey: string, pgKey: string) {
    const key = `${comboKey}-${pgKey}`;
    if (expandedProductGroups.has(key)) {
      expandedProductGroups.delete(key);
    } else {
      expandedProductGroups.add(key);
    }
    expandedProductGroups = new Set(expandedProductGroups);
  }

  // Precompute product group color map based on the FULL run outputs (matches RunVisualization)
  let fullPgColorMap: Record<string, string> = {};
  $: {
    if ($runOutputs.length > 0) {
      // Use productGroup.name (same key RunVisualization uses)
      const allPgNamesFull = [
        ...new Set(
          $runOutputs
            .map((o) => o.properties?.productGroup?.name)
            .filter(Boolean)
        ),
      ];

      fullPgColorMap = generateColorMap(
        allPgNamesFull.filter((name): name is string => name !== undefined),
        $effectiveColorOverrides
      );
    } else {
      fullPgColorMap = {};
    }
  }

  // Direct reactive statement for overlay data - group by TC ID
  let overlayConfigs: Array<{
    tcId: string;
    name: string;
    color: string;
    count: number;
  }> = [];

  $: {
    if ($currentView === "productGroup" && $visibleOutputs.length > 0) {
      const tcMap = new Map<
        string,
        {
          name: string;
          color: string;
          count: number;
        }
      >();

      $visibleOutputs.forEach((output) => {
        const productGroup = output.properties?.productGroup;
        const pgKey = output.properties?.productGroupKey; // for overrides
        const pgName = productGroup?.name;
        if (!productGroup?.itemRevision || !pgKey) return;

        const tcId = productGroup.itemRevision;

        if (!tcMap.has(tcId)) {
          // Determine color exactly as RunVisualization getComponentFill does
          let actualColor = "#cccccc";
          if (pgKey && $effectiveColorOverrides[pgKey]) {
            actualColor = $effectiveColorOverrides[pgKey];
          } else if (
            output.properties?.comboAssembly &&
            $effectiveColorOverrides[output.properties.comboAssembly]
          ) {
            actualColor =
              $effectiveColorOverrides[output.properties.comboAssembly];
          } else {
            actualColor = (pgName && fullPgColorMap[pgName]) || "#cccccc";
          }

          tcMap.set(tcId, {
            name: productGroup.name || tcId,
            color: actualColor,
            count: 0,
          });
        }
        tcMap.get(tcId)!.count++;
      });

      overlayConfigs = Array.from(tcMap.entries()).map(([tcId, data]) => ({
        tcId,
        name: data.name,
        color: data.color,
        count: data.count,
      }));
    } else {
      overlayConfigs = [];
    }
  }

  // Combo assembly data for sidebar mode
  let comboConfigs: Array<{
    comboKey: string;
    name: string;
    color: string;
    count: number;
  }> = [];

  $: {
    if ($visibleOutputs.length > 0) {
      const comboMap = new Map<
        string,
        {
          name: string;
          color: string;
          count: number;
        }
      >();

      // Get all unique combo assembly keys and generate SAME colors as RunVisualization
      const allComboKeys = [
        ...new Set(
          $visibleOutputs
            .map((output) => output.properties?.comboAssembly)
            .filter(Boolean)
        ),
      ];

      const comboColorMap = generateColorMap(
        allComboKeys,
        $effectiveColorOverrides
      );

      $visibleOutputs.forEach((output) => {
        const comboKey = output.properties?.comboAssembly;
        if (!comboKey) return;

        if (!comboMap.has(comboKey)) {
          // Use the SAME color logic as RunVisualization
          let actualColor = "#cccccc";

          // Check overrides first (same precedence as RunVisualization)
          if ($effectiveColorOverrides[comboKey]) {
            actualColor = $effectiveColorOverrides[comboKey];
          } else {
            // Use the combo assembly color from the map
            actualColor = comboColorMap[comboKey] || "#cccccc";
          }

          // Find combo name from combo assembly states
          const comboState = $comboAssemblyStates.find(
            (c) => c.key === comboKey
          );
          comboMap.set(comboKey, {
            name: comboState?.name || comboKey,
            color: actualColor,
            count: 0,
          });
        }

        comboMap.get(comboKey)!.count++;
      });

      comboConfigs = Array.from(comboMap.entries()).map(([comboKey, data]) => ({
        comboKey,
        name: data.name,
        color: data.color,
        count: data.count,
      }));
    } else {
      comboConfigs = [];
    }
  }

  onMount(() => {
    fetchProjectPlans();
  });
</script>

<div class="viewer-fullscreen">
  <!-- Top section: Main content + Sidebar -->
  <div class="main-section">
    <!-- Main Content Area -->
    <div class="main-content">
      <!-- Top Header -->
      <header class="header">
        <div class="header-left">
          <h1>Run Output Visualizer</h1>
          <div class="project-selector">
            <ProjectPlanSelector
              plans={$projectPlans}
              selectedPlanId={$selectedProjectPlanId}
              on:change={handleProjectPlanChange}
            />
          </div>
          <div class="manual-run-id">
            <label for="manual-run-id">Manual Run ID:</label>
            <div class="manual-run-id-input-group">
              <input
                id="manual-run-id"
                type="text"
                bind:value={$manualRunId}
                on:input={handleManualRunIdInput}
                on:keydown={(e) =>
                  e.key === "Enter" && handleManualRunIdSubmit()}
                placeholder="Enter run ID..."
                class="manual-run-id-input"
                class:active={$manualRunIdActive}
              />
              {#if $manualRunIdActive}
                <button
                  type="button"
                  on:click={clearManualRunId}
                  class="clear-manual-run-id"
                  title="Clear manual run ID"
                >
                  ✕
                </button>
              {:else}
                <button
                  type="button"
                  on:click={handleManualRunIdSubmit}
                  disabled={!$manualRunId.trim()}
                  class="submit-manual-run-id"
                  title="Use this run ID"
                >
                  →
                </button>
              {/if}
            </div>
            {#if $manualRunIdActive}
              <div class="manual-run-id-indicator">
                Using manual run ID: {$manualRunId}
              </div>
            {/if}
          </div>
        </div>

        <div class="view-controls">
          <label for="view-type-select">View Type:</label>
          <select
            id="view-type-select"
            bind:value={$currentView}
            class="view-select"
          >
            <option value="channel">Channel</option>
            <option value="productGroup">Product Group</option>
          </select>

          <label for="use-case-select">View Preset:</label>
          <select
            id="use-case-select"
            bind:value={$selectedUseCase}
            class="view-select"
          >
            <option value={null}>Default</option>
            {#each Object.entries(USE_CASE_CONFIGS) as [key, config]}
              <option value={key}>{config.name}</option>
            {/each}
          </select>

          <div class="flip-controls">
            <label class="flip-toggle">
              <input type="checkbox" bind:checked={$flipX} />
              <span>Flip X</span>
            </label>
            <label class="flip-toggle">
              <input type="checkbox" bind:checked={$flipY} />
              <span>Flip Y</span>
            </label>
            <label class="flip-toggle">
              <input type="checkbox" bind:checked={$showGrid} />
              <span>Major Grid</span>
            </label>
            <label class="flip-toggle">
              <input type="checkbox" bind:checked={$showSubgrid} />
              <span>Subgrid</span>
            </label>
            <label class="flip-toggle">
              <input type="checkbox" bind:checked={$joistHolesEnabled} />
              <span>Joist Holes</span>
            </label>
            <button class="btn-secondary" on:click={copyHoleData}
              >Copy Hole Data</button
            >
          </div>
        </div>
      </header>

      <!-- Visualization Area -->
      <div class="visualization-area">
        {#if $loading}
          <div class="loading">
            <div class="loading-spinner"></div>
            <span>Loading...</span>
          </div>
        {/if}

        {#if $error}
          <div class="error">{$error}</div>
        {/if}

        {#if $visibleOutputs.length > 0}
          <RunVisualization
            outputs={builderFilteredOutputs}
            allOutputs={$runOutputs}
            viewType={$currentView}
            runId={$currentRunId}
            flipX={$flipX}
            flipY={$flipY}
            showGrid={$showGrid}
            showSubgrid={$showSubgrid}
            placementMode={placementSession?.mode || "view"}
            selectedPart={placementSession?.selectedPartType || null}
            {placementSession}
            colorOverrides={$effectiveColorOverrides}
            {hoveredTcId}
            {selectedTcId}
            on:itemHover={handleItemHover}
            on:itemLeave={handleItemLeave}
            on:partPlaced={handlePartPlaced}
            on:placementModeChange={handleModeChange}
            on:sessionUpdate={handleSessionUpdate}
          />

          <!-- Product Group Info Overlay -->
          {#if !overlayInSidebar && (overlayConfigs.length > 0 || comboConfigs.length > 0)}
            <div class="product-group-overlay">
              <div class="overlay-header">
                <h3>
                  {sidebarOverlayMode === "productGroup"
                    ? "TC Legend"
                    : "Combo Legend"}
                </h3>
                <div class="overlay-controls">
                  <div class="overlay-modes">
                    <button
                      class="mode-btn-small"
                      class:active={sidebarOverlayMode === "productGroup"}
                      on:click={() => setSidebarOverlayMode("productGroup")}
                      title="Show Product Groups"
                    >
                      TC
                    </button>
                    <button
                      class="mode-btn-small"
                      class:active={sidebarOverlayMode === "combo"}
                      on:click={() => setSidebarOverlayMode("combo")}
                      title="Show Combo Assemblies"
                    >
                      CA
                    </button>
                  </div>
                  <button
                    class="overlay-toggle-btn"
                    on:click={toggleOverlayLocation}
                    title="Move to sidebar"
                  >
                    📌
                  </button>
                </div>
              </div>
              <div class="overlay-content">
                {#if sidebarOverlayMode === "productGroup"}
                  {#each overlayConfigs as item (item.tcId)}
                    <div
                      class="config-item"
                      class:hovered={hoveredTcId === item.tcId}
                      class:selected={selectedTcId === item.tcId}
                      on:mouseenter={() => handleLegendItemHover(item.tcId)}
                      on:mouseleave={handleLegendItemLeave}
                      on:click={() => handleLegendItemClick(item.tcId)}
                      on:keydown={(e) =>
                        e.key === "Enter" && handleLegendItemClick(item.tcId)}
                      role="button"
                      tabindex="0"
                    >
                      <div
                        class="config-color"
                        style="background-color: {item.color}"
                      ></div>
                      <div class="config-details">
                        <div class="config-tc-id">TC: {item.tcId}</div>
                        <div class="config-name">{item.name}</div>
                        <div class="config-count">×{item.count} objects</div>
                      </div>
                    </div>
                  {/each}
                {:else}
                  {#each comboConfigs as item (item.comboKey)}
                    <div
                      class="config-item"
                      class:hovered={hoveredTcId === item.comboKey}
                      class:selected={selectedTcId === item.comboKey}
                      on:mouseenter={() => handleLegendItemHover(item.comboKey)}
                      on:mouseleave={handleLegendItemLeave}
                      on:click={() => handleLegendItemClick(item.comboKey)}
                      on:keydown={(e) =>
                        e.key === "Enter" &&
                        handleLegendItemClick(item.comboKey)}
                      role="button"
                      tabindex="0"
                    >
                      <div
                        class="config-color"
                        style="background-color: {item.color}"
                      ></div>
                      <div class="config-details">
                        <div class="config-name">{item.name}</div>
                        <div class="config-count">×{item.count} objects</div>
                      </div>
                    </div>
                  {/each}
                {/if}
              </div>
            </div>
          {/if}
        {:else if !$loading && $selectedProjectPlanId && $runOutputs.length > 0}
          <div class="no-data">
            <p>No components visible with current filters.</p>
            <button class="btn-secondary mt-2" on:click={toggleAllCombos}>
              Show All
            </button>
          </div>
        {:else if !$loading && $selectedProjectPlanId}
          <div class="no-data">
            <p>No run output data available for the selected project plan.</p>
          </div>
        {:else if !$loading && $projectPlans.length === 0}
          <div class="no-data">
            <p>No project plans found. Please check your data source.</p>
          </div>
        {/if}
      </div>
    </div>

    <!-- Right Sidebar -->
    <aside
      class="w-96 bg-white border-l border-gray-200 flex flex-col shadow-sm"
      class:hidden={$usecaseBuilderActive}
    >
      <!-- Header -->
      <div
        class="px-4 py-4 border-b border-gray-200 bg-white h-20 flex items-center justify-between relative"
      >
        <div class="flex flex-col">
          <h2
            class="text-base font-semibold text-gray-900"
            style="font-family: 'Berkeley Mono', monospace;"
          >
            Assembly Layers
          </h2>
          <div
            class="text-xs text-gray-500 h-4 flex items-center"
            style="font-family: 'Berkeley Mono', monospace;"
          >
            {#if $runOutputs.length > 0}
              {$visibleOutputs.length} of {$runOutputs.length} visible
            {:else}
              <span class="opacity-0">0 of 0 visible</span>
            {/if}
          </div>
        </div>

        <div class="flex items-center gap-2">
          <!-- ObjectFooter toggle button -->
          <button
            class="placement-toggle-btn"
            class:active={showObjectFooter}
            on:click={toggleObjectFooter}
            title="Toggle part placement tools"
          >
            🔧
          </button>

          <!-- Use-case builder toggle -->
          <button
            class="placement-toggle-btn"
            class:active={$usecaseBuilderActive}
            on:click={() => usecaseBuilderActive.update((v) => !v)}
            title="Toggle use-case builder"
          >
            🎨
          </button>

          <label
            class="flex items-center gap-2 text-xs text-gray-600 cursor-pointer"
          >
            <input
              type="checkbox"
              bind:checked={tooltipEnabled}
              class="w-4 h-4 rounded border-2 border-gray-800 text-black focus:ring-black focus:ring-1 accent-black cursor-pointer"
            />
            <span
              style="font-family: 'Berkeley Mono', monospace;"
              class="select-none">Tooltips</span
            >
          </label>
        </div>
      </div>

      {#if $rawAutogenResponse && $comboAssemblyStates.length > 0}
        <!-- Table Controls -->
        <div
          class="px-4 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between"
        >
          <span
            class="text-xs font-medium text-gray-600 uppercase tracking-wide"
            style="font-family: 'Berkeley Mono', monospace;">Components</span
          >
          <button
            class="px-2 py-1 text-xs text-gray-600 hover:text-gray-800 hover:bg-white rounded border border-transparent hover:border-gray-200 transition-all"
            style="font-family: 'Berkeley Mono', monospace;"
            on:click={toggleAllCombos}
          >
            {$comboAssemblyStates.every((c) => c.visible)
              ? "Hide All"
              : "Show All"}
          </button>
        </div>

        <!-- Sidebar Legend Overlay (when toggled) -->
        {#if overlayInSidebar && (overlayConfigs.length > 0 || comboConfigs.length > 0)}
          <!-- Legend Header with Mode Controls -->
          <div class="px-4 py-2 bg-gray-50 border-b border-gray-200">
            <div class="flex items-center justify-between mb-2">
              <h3
                class="text-sm font-semibold text-gray-900"
                style="font-family: 'Berkeley Mono', monospace;"
              >
                {sidebarOverlayMode === "productGroup"
                  ? "TC Legend"
                  : "Combo Legend"}
              </h3>
              <button
                class="overlay-toggle-btn"
                on:click={toggleOverlayLocation}
                title="Move to main view"
              >
                📍
              </button>
            </div>
            <div class="flex gap-1">
              <button
                class="mode-btn"
                class:active={sidebarOverlayMode === "productGroup"}
                on:click={() => setSidebarOverlayMode("productGroup")}
              >
                Product Groups
              </button>
              <button
                class="mode-btn"
                class:active={sidebarOverlayMode === "combo"}
                on:click={() => setSidebarOverlayMode("combo")}
              >
                Combo Assemblies
              </button>
            </div>
          </div>

          <!-- Legend Content -->
          <div class="flex-1 overflow-y-auto bg-white px-2">
            <div class="py-2 space-y-2">
              {#if sidebarOverlayMode === "productGroup"}
                {#each overlayConfigs as item (item.tcId)}
                  <div
                    class="sidebar-config-item"
                    class:hovered={hoveredTcId === item.tcId}
                    class:selected={selectedTcId === item.tcId}
                    on:mouseenter={() => handleLegendItemHover(item.tcId)}
                    on:mouseleave={handleLegendItemLeave}
                    on:click={() => handleLegendItemClick(item.tcId)}
                    role="button"
                    tabindex="0"
                  >
                    <div
                      class="sidebar-config-color"
                      style="background-color: {item.color}"
                    ></div>
                    <div class="sidebar-config-details">
                      <div class="sidebar-config-tc-id">TC: {item.tcId}</div>
                      <div class="sidebar-config-name">{item.name}</div>
                      <div class="sidebar-config-count">×{item.count}</div>
                    </div>
                  </div>
                {/each}
              {:else}
                {#each comboConfigs as item (item.comboKey)}
                  <div
                    class="sidebar-config-item"
                    class:hovered={hoveredTcId === item.comboKey}
                    class:selected={selectedTcId === item.comboKey}
                    on:mouseenter={() => handleLegendItemHover(item.comboKey)}
                    on:mouseleave={handleLegendItemLeave}
                    on:click={() => handleLegendItemClick(item.comboKey)}
                    role="button"
                    tabindex="0"
                  >
                    <div
                      class="sidebar-config-color"
                      style="background-color: {item.color}"
                    ></div>
                    <div class="sidebar-config-details">
                      <div class="sidebar-config-name">{item.name}</div>
                      <div class="sidebar-config-count">
                        ×{item.count} objects
                      </div>
                    </div>
                  </div>
                {/each}
              {/if}
            </div>
          </div>
        {:else}
          <!-- Regular Assembly Layers Content -->
          <!-- Collapsible List -->
          <div class="flex-1 overflow-y-auto bg-white px-2">
            <div class="divide-y divide-gray-100">
              {#each $comboAssemblyStates as combo (combo.key)}
                <div class="py-2 {combo.visible ? '' : 'opacity-50'}">
                  <!-- Combo Assembly Header -->
                  <div
                    class="group flex items-center gap-3 p-2 rounded-md transition-colors duration-150 {combo.expanded
                      ? 'bg-blue-50'
                      : 'hover:bg-gray-50'}"
                  >
                    <input
                      type="checkbox"
                      checked={combo.visible}
                      on:change={() => toggleComboAssembly(combo.key)}
                      class="w-4 h-4 rounded border-2 border-gray-800 text-black focus:ring-black focus:ring-1 accent-black cursor-pointer"
                    />
                    <button
                      class="flex-1 text-left font-medium text-gray-900 flex items-center gap-2 hover:text-blue-600 transition-colors"
                      style="font-family: 'Berkeley Mono', monospace;"
                      on:click={() => toggleComboExpansion(combo.key)}
                    >
                      <span
                        class="transform transition-transform duration-200 text-xs {combo.expanded
                          ? 'rotate-90'
                          : ''}"
                      >
                      </span>
                      <span>{combo.name}</span>
                    </button>
                    <span
                      class="text-xs text-gray-400"
                      style="font-family: 'Berkeley Mono', monospace;"
                    >
                      {combo.objectCount}
                    </span>
                  </div>

                  <!-- Product Groups (collapsible) -->
                  {#if combo.expanded}
                    <div class="pl-6 pt-2 space-y-1">
                      {#each combo.productGroups as pg (pg.key)}
                        <div class=" {pg.visible ? '' : 'opacity-50'}">
                          <div
                            class="flex items-center gap-3 p-2 rounded-md transition-colors duration-150 cursor-pointer {expandedProductGroups.has(
                              `${combo.key}-${pg.key}`
                            )
                              ? 'bg-blue-25'
                              : 'hover:bg-gray-25'}"
                            on:click={() =>
                              toggleProductGroupExpansion(combo.key, pg.key)}
                          >
                            <input
                              type="checkbox"
                              checked={pg.visible}
                              on:change|stopPropagation={() =>
                                toggleProductGroup(combo.key, pg.key)}
                              class="w-3.5 h-3.5 rounded border-2 border-gray-800 text-black focus:ring-black focus:ring-1 accent-black cursor-pointer"
                            />
                            <div
                              class="flex-1 text-gray-700"
                              style="font-family: 'Berkeley Mono', monospace;"
                            >
                              {pg.name}
                            </div>
                            <span
                              class="text-xs text-gray-400"
                              style="font-family: 'Berkeley Mono', monospace;"
                            >
                              {pg.objectCount}
                            </span>
                          </div>
                        </div>
                      {/each}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          </div>
        {/if}
      {/if}
    </aside>

    {#if $usecaseBuilderActive}
      <aside
        class="w-96 bg-white border-l border-gray-200 flex flex-col shadow-sm"
      >
        <CreateUsecase
          combos={$comboAssemblyStates}
          on:colorChange={handleColorChange}
          on:layerChange={handleLayerChange}
        />
      </aside>
    {/if}
  </div>

  <!-- ObjectFooter - Bottom section spanning full width -->
  {#if showObjectFooter}
    <div class="object-footer-section">
      <ObjectFooter
        {placementSession}
        availableParts={partCatalogs}
        {selectedSystemType}
        on:modeChange={handleModeChange}
        on:partSelect={handlePartSelect}
        on:systemFilter={handleSystemFilter}
        on:sessionReset={handleSessionReset}
        on:sessionSave={handleSessionSave}
        on:sessionUpdate={handleSessionUpdate}
      />
    </div>
  {/if}
</div>

<Tooltip
  visible={tooltipVisible}
  x={tooltipX}
  y={tooltipY}
  item={tooltipItem}
/>

<style>
  .viewer-fullscreen {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    flex-direction: column;
    background: #f8fafc;
  }

  .main-section {
    flex: 1;
    display: flex;
    flex-direction: row;
    overflow: hidden;
    min-width: 0;
  }

  .main-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-width: 0;
  }

  .main-content > div:first-child {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-width: 0;
  }

  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 1.5rem;
    background: white;
    border-bottom: 1px solid #e2e8f0;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    z-index: 10;
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 2rem;
  }

  h1 {
    color: #1f2937;
    font-size: 1.5rem;
    font-weight: 700;
    margin: 0;
  }

  .project-selector {
    min-width: 250px;
  }

  .manual-run-id {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .manual-run-id label {
    font-weight: 600;
    color: #374151;
    font-size: 0.875rem;
  }

  .manual-run-id-input-group {
    display: flex;
    align-items: center;
    position: relative;
  }

  .manual-run-id-input {
    padding: 0.5rem 0.75rem;
    border: 1px solid #d1d5db;
    border-radius: 0.375rem;
    font-size: 0.875rem;
    background: white;
    color: #374151;
    width: 200px;
    padding-right: 2.5rem;
  }

  .manual-run-id-input:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  }

  .manual-run-id-input.active {
    border-color: #10b981;
    background-color: #ecfdf5;
  }

  .submit-manual-run-id,
  .clear-manual-run-id {
    position: absolute;
    right: 0.25rem;
    top: 50%;
    transform: translateY(-50%);
    width: 2rem;
    height: 2rem;
    border: none;
    background: #f3f4f6;
    color: #6b7280;
    border-radius: 0.25rem;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.875rem;
    transition: all 0.15s ease;
  }

  .submit-manual-run-id:hover:not(:disabled) {
    background: #3b82f6;
    color: white;
  }

  .clear-manual-run-id:hover {
    background: #ef4444;
    color: white;
  }

  .submit-manual-run-id:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .manual-run-id-indicator {
    font-size: 0.75rem;
    color: #10b981;
    font-weight: 500;
    background: #ecfdf5;
    padding: 0.25rem 0.5rem;
    border-radius: 0.25rem;
    border: 1px solid #d1fae5;
  }

  .view-controls {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .view-controls label {
    font-weight: 600;
    color: #374151;
    font-size: 0.875rem;
  }

  .view-select {
    padding: 0.5rem 0.75rem;
    border: 1px solid #d1d5db;
    border-radius: 0.375rem;
    font-size: 0.875rem;
    background: white;
    color: #374151;
  }

  .view-select:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  }

  .flip-controls {
    display: flex;
    gap: 1rem;
    margin-left: 1.5rem;
    padding-left: 1.5rem;
    border-left: 1px solid #e5e7eb;
  }

  .flip-toggle {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
    font-size: 0.875rem;
    font-weight: 500;
    color: #374151;
  }

  .flip-toggle input[type="checkbox"] {
    appearance: none;
    -webkit-appearance: none;
    width: 1rem;
    height: 1rem;
    border: 2px solid #d1d5db;
    border-radius: 3px;
    background: white;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .flip-toggle input[type="checkbox"]:checked {
    background-color: #3b82f6;
    border-color: #3b82f6;
    background-image: url("data:image/svg+xml,%3csvg viewBox='0 0 16 16' fill='white' xmlns='http://www.w3.org/2000/svg'%3e%3cpath d='m13.854 3.646-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 9.586l6.646-6.647a.5.5 0 0 1 .708.707z'/%3e%3c/svg%3e");
    background-size: 12px 12px;
    background-position: center;
    background-repeat: no-repeat;
  }

  .flip-toggle input[type="checkbox"]:hover {
    border-color: #9ca3af;
  }

  .flip-toggle input[type="checkbox"]:focus {
    outline: none;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  }

  .visualization-area {
    flex: 1;
    overflow: hidden;
    position: relative;
  }

  /* ObjectFooter section - natural height at bottom */
  .object-footer-section {
    border-top: 1px solid #e5e7eb;
    background: white;
  }

  .loading {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    display: flex;
    align-items: center;
    gap: 1rem;
    color: #6b7280;
  }

  .loading-spinner {
    width: 1.5rem;
    height: 1.5rem;
    border: 2px solid #e5e7eb;
    border-top: 2px solid #3b82f6;
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(360deg);
    }
  }

  .error {
    position: absolute;
    top: 1rem;
    left: 1rem;
    right: 1rem;
    background: #fef2f2;
    color: #dc2626;
    padding: 1rem;
    border-radius: 0.5rem;
    border: 1px solid #fecaca;
    font-weight: 500;
  }

  .no-data {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    text-align: center;
    color: #6b7280;
    background: white;
    padding: 2rem;
    border-radius: 0.75rem;
    border: 2px dashed #d1d5db;
  }

  .no-data p {
    margin: 0 0 1rem 0;
    font-size: 1.125rem;
  }

  .btn-secondary {
    padding: 0.5rem 1rem;
    background: #6b7280;
    color: white;
    border: none;
    border-radius: 0.375rem;
    cursor: pointer;
    font-size: 0.875rem;
  }

  .btn-secondary:hover {
    background: #4b5563;
  }
  /* Custom utilities for subtle blue backgrounds */
  .bg-blue-25 {
    background-color: #f8faff;
  }

  .hover\:bg-gray-25:hover {
    background-color: #fdfdfd;
  }

  /* Placement toggle button */
  .placement-toggle-btn {
    width: 2rem;
    height: 2rem;
    border: 2px solid #d1d5db;
    background: white;
    color: #6b7280;
    border-radius: 0.375rem;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1rem;
    transition: all 0.15s ease;
  }

  .placement-toggle-btn:hover {
    border-color: #9ca3af;
    background: #f9fafb;
  }

  .placement-toggle-btn.active {
    background: #3b82f6;
    border-color: #3b82f6;
    color: white;
  }

  /* Sick black checkbox styling */
  input[type="checkbox"] {
    appearance: none;
    -webkit-appearance: none;
    background-color: white;
    border: 2px solid #1f2937;
    border-radius: 3px;
    transition: all 0.15s ease;
  }

  input[type="checkbox"]:checked {
    background-color: #000000;
    border-color: #000000;
    background-image: url("data:image/svg+xml,%3csvg viewBox='0 0 16 16' fill='white' xmlns='http://www.w3.org/2000/svg'%3e%3cpath d='m13.854 3.646-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 9.586l6.646-6.647a.5.5 0 0 1 .708.707z'/%3e%3c/svg%3e");
    background-size: 12px 12px;
    background-position: center;
    background-repeat: no-repeat;
  }

  input[type="checkbox"]:hover {
    border-color: #374151;
  }

  input[type="checkbox"]:focus {
    outline: none;
    ring: 2px;
    ring-color: rgba(0, 0, 0, 0.2);
    ring-offset: 2px;
  }

  /* Product Group Overlay Styles */
  .product-group-overlay {
    position: absolute;
    top: 1rem;
    right: 1rem;
    max-width: 400px;
    max-height: 60vh;
    background: rgba(255, 255, 255, 0.95);
    color: #1f2937;
    border-radius: 0.5rem;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    backdrop-filter: blur(4px);
    border: 1px solid rgba(255, 255, 255, 0.8);
    z-index: 100;
    pointer-events: auto;
    font-family: "Berkeley Mono", monospace;
  }

  .overlay-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem 1rem;
    background: rgba(255, 255, 255, 0.9);
    border-bottom: 1px solid rgba(0, 0, 0, 0.1);
    border-radius: 0.5rem 0.5rem 0 0;
  }

  .overlay-header h3 {
    margin: 0;
    font-size: 1rem;
    color: #1f2937;
    font-weight: 600;
  }

  .overlay-count {
    font-size: 0.75rem;
    color: #6b7280;
    font-weight: 500;
  }

  .overlay-content {
    padding: 0.75rem;
    max-height: calc(60vh - 4rem);
    overflow-y: auto;
    display: grid;
    gap: 0.5rem;
    grid-template-columns: 1fr;
  }

  .config-item {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem;
    border-radius: 0.375rem;
    background: rgba(255, 255, 255, 0.8);
    border: 1px solid rgba(0, 0, 0, 0.1);
    transition: all 0.15s ease;
  }

  .config-item:hover {
    background: rgba(255, 255, 255, 1);
    border-color: rgba(0, 0, 0, 0.2);
    transform: translateY(-1px);
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  }

  .config-item.hovered {
    background: rgba(59, 130, 246, 0.1);
    border-color: #3b82f6;
    transform: translateY(-1px);
    box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
  }

  .config-item.selected {
    background: rgba(16, 185, 129, 0.15);
    border-color: #10b981;
    border-width: 2px;
    transform: scale(1.02);
    box-shadow: 0 3px 12px rgba(16, 185, 129, 0.4);
  }

  .config-item.selected .config-tc-id {
    color: #10b981;
    font-weight: 700;
  }

  .config-item.selected .config-color {
    border-color: #10b981;
    border-width: 3px;
    box-shadow: 0 0 8px rgba(16, 185, 129, 0.5);
  }

  .config-item {
    cursor: pointer;
  }

  .config-item:focus {
    outline: 2px solid #3b82f6;
    outline-offset: 2px;
  }

  .overlay-controls {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .overlay-toggle-btn {
    width: 2rem;
    height: 2rem;
    border: 1px solid #d1d5db;
    background: white;
    color: #6b7280;
    border-radius: 0.375rem;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1rem;
    transition: all 0.15s ease;
  }

  .overlay-toggle-btn:hover {
    border-color: #9ca3af;
    background: #f9fafb;
    transform: scale(1.05);
  }

  .overlay-modes {
    display: flex;
    gap: 0.25rem;
  }

  .mode-btn-small {
    padding: 0.25rem 0.5rem;
    border: 1px solid #d1d5db;
    border-radius: 0.25rem;
    font-size: 0.75rem;
    background: white;
    color: #374151;
    cursor: pointer;
    transition: all 0.15s ease;
    font-weight: 600;
  }

  .mode-btn-small:hover {
    background: #f3f4f6;
    border-color: #9ca3af;
  }

  .mode-btn-small.active {
    background: #3b82f6;
    border-color: #3b82f6;
    color: white;
  }

  .config-color {
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 0.25rem;
    border: 2px solid rgba(255, 255, 255, 0.8);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
    flex-shrink: 0;
  }

  .config-details {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    flex: 1;
    min-width: 0;
  }

  .config-tc-id {
    font-size: 0.75rem;
    color: #374151;
    font-weight: 600;
    text-transform: uppercase;
  }

  .config-name {
    font-size: 0.875rem;
    color: #1f2937;
    font-weight: 600;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .config-tc-id {
    font-size: 0.75rem;
    color: #374151;
    font-weight: 600;
    text-transform: uppercase;
  }

  .config-count {
    font-size: 0.75rem;
    color: #6b7280;
    font-weight: 500;
  }

  /* Sidebar Legend Styles */
  .mode-btn {
    padding: 0.25rem 0.75rem;
    border: 1px solid #d1d5db;
    border-radius: 0.375rem;
    font-size: 0.75rem;
    background: white;
    color: #374151;
    cursor: pointer;
    transition: all 0.15s ease;
    font-weight: 500;
  }

  .mode-btn:hover {
    background: #f3f4f6;
    border-color: #9ca3af;
  }

  .mode-btn.active {
    background: #3b82f6;
    border-color: #3b82f6;
    color: white;
  }

  .sidebar-config-item {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem;
    border-radius: 0.375rem;
    background: rgba(255, 255, 255, 0.8);
    border: 1px solid rgba(0, 0, 0, 0.1);
    transition: all 0.15s ease;
  }

  .sidebar-config-item:hover {
    background: rgba(255, 255, 255, 1);
    border-color: rgba(0, 0, 0, 0.2);
    transform: translateY(-1px);
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  }

  .sidebar-config-item.hovered {
    background: rgba(59, 130, 246, 0.1);
    border-color: #3b82f6;
    transform: translateY(-1px);
    box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
  }

  .sidebar-config-item.selected {
    background: rgba(16, 185, 129, 0.15);
    border-color: #10b981;
    border-width: 2px;
    transform: scale(1.02);
    box-shadow: 0 3px 12px rgba(16, 185, 129, 0.4);
  }

  .sidebar-config-item.selected .sidebar-config-tc-id {
    color: #10b981;
    font-weight: 700;
  }

  .sidebar-config-item.selected .sidebar-config-color {
    border-color: #10b981;
    border-width: 3px;
    box-shadow: 0 0 8px rgba(16, 185, 129, 0.5);
  }

  .sidebar-config-item {
    cursor: pointer;
  }

  .sidebar-config-item:focus {
    outline: 2px solid #3b82f6;
    outline-offset: 2px;
  }

  .sidebar-config-color {
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 0.25rem;
    border: 2px solid rgba(255, 255, 255, 0.8);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
    flex-shrink: 0;
  }

  .sidebar-config-details {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    flex: 1;
    min-width: 0;
  }

  .sidebar-config-tc-id {
    font-size: 0.75rem;
    color: #374151;
    font-weight: 600;
    text-transform: uppercase;
  }

  .sidebar-config-name {
    font-size: 0.875rem;
    color: #1f2937;
    font-weight: 600;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sidebar-config-tc-id {
    font-size: 0.75rem;
    color: #374151;
    font-weight: 600;
    text-transform: uppercase;
  }

  .sidebar-config-count {
    font-size: 0.75rem;
    color: #6b7280;
    font-weight: 500;
  }
</style>
