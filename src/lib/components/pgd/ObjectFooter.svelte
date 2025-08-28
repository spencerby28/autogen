<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import { toast } from "svelte-sonner";
  import type {
    PlacementMode,
    UngeneratedPart,
    PlacementSession,
    SystemType,
    PartCatalog,
  } from "$lib/types/viewer.types";
  import { CUSTOM_SHAPES, type CustomShape } from "$lib/hardcoded/shapes";

  // Props
  export let placementSession: PlacementSession | null = null;
  export let availableParts: PartCatalog[] = [];
  export let selectedSystemType: SystemType | null = null;

  // Event dispatcher
  const dispatch = createEventDispatcher<{
    modeChange: { mode: PlacementMode };
    partSelect: { part: UngeneratedPart };
    systemFilter: { systemType: SystemType | null };
    sessionReset: void;
    sessionSave: { session: PlacementSession };
    sessionUpdate: { session: PlacementSession };
  }>();

  // Local state
  let isExpanded = false;
  let showPushModal = false;
  let pushModalData = {
    assemblyItemId: "",
    assemblyRevision: "00",
    loading: false,
  };

  // Reactive computed values
  $: currentMode = placementSession?.mode || "view";
  $: selectedPart = placementSession?.selectedPartType || null;
  $: placedCount = placementSession?.placedParts.length || 0;
  $: incompleteCount =
    placementSession?.placedParts.filter((p) => !p.isComplete).length || 0;

  // Zoom factor (defaults to 1)
  $: zoomFactor = placementSession?.scaleFactor ?? 1;

  // Get all parts from selected system or all parts if no system selected
  $: availablePartsFlat = selectedSystemType
    ? availableParts
        .filter((catalog) => catalog.systemType === selectedSystemType)
        .flatMap((catalog) => catalog.parts)
    : availableParts.flatMap((catalog) => catalog.parts);

  // Get unique system types for the header selector
  $: availableSystemTypes = Array.from(
    new Set(availableParts.map((catalog) => catalog.systemType))
  );

  // Mode switching functions
  function switchToMode(mode: PlacementMode) {
    if (
      mode === "route" &&
      placementSession &&
      placementSession.selectedPartType
    ) {
      // clear selected part when entering tube mode
      const newSession = { ...placementSession, selectedPartType: undefined };
      dispatch("sessionUpdate", { session: newSession });
    }
    dispatch("modeChange", { mode });
  }

  function selectPart(part: UngeneratedPart) {
    dispatch("partSelect", { part });
    if (currentMode !== "place") {
      switchToMode("place");
    }
  }

  function handleSystemChange(event: Event) {
    const target = event.target as HTMLSelectElement;
    const systemType = target.value || null;
    dispatch("systemFilter", { systemType: systemType as SystemType | null });
  }

  function resetSession() {
    dispatch("sessionReset");
  }

  function saveSession() {
    if (placementSession) {
      dispatch("sessionSave", { session: placementSession });
    }
  }

  async function copySession() {
    if (!placementSession) return;
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(placementSession, null, 2)
      );
      alert("Session copied to clipboard");
    } catch (err) {
      console.error("copy failed", err);
    }
  }

  async function pasteSession() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      const parsed = JSON.parse(text);
      dispatch("sessionUpdate", { session: parsed });
    } catch (err) {
      alert("Invalid session data in clipboard");
    }
  }

  function updateZoom(event: Event) {
    const target = event.target as HTMLInputElement;
    const value = parseFloat(target.value);
    if (placementSession) {
      const newSession = { ...placementSession, scaleFactor: value };
      dispatch("sessionUpdate", { session: newSession });
    }
  }

  // === Push placed parts into Teamcenter assembly ===
  function openPushModal() {
    if (!placementSession || placementSession.placedParts.length === 0) {
      toast.error("No placed parts to send");
      return;
    }
    showPushModal = true;
  }

  async function confirmPushToAssembly() {
    if (!pushModalData.assemblyItemId.trim()) {
      toast.error("Assembly TC ID is required");
      return;
    }

    pushModalData.loading = true;

    // Helper to build 4×4 placement matrix (row-major) with precision clamping
    const buildMatrix = (x: number, y: number, rotationDeg: number) => {
      const clampFloat = (val: number): number => {
        const EPS = 1e-10;
        if (Math.abs(val) < EPS) return 0;
        if (Math.abs(Math.abs(val) - 1) < EPS) return val > 0 ? 1 : -1;
        return val;
      };

      const theta = (rotationDeg - 90) * (Math.PI / 180);
      const cos = clampFloat(Math.cos(theta));
      const sin = clampFloat(Math.sin(theta));
      return [cos, -sin, 0, x, sin, cos, 0, y, 0, 0, 1, 0, 0, 0, 0, 1];
    };

    let successCount = 0;
    let errorCount = 0;
    const errors: string[] = [];

    // Build array of parts to send in single request
    const partsToInsert: Array<{
      itemId: string;
      revision: string;
      placementMatrix: number[];
    }> = [];

    for (const placed of placementSession!.placedParts) {
      const partDef = availablePartsFlat.find(
        (p) => p.id === placed.ungeneratedPartId
      );
      if (!partDef) {
        errors.push(
          `Part definition not found for ${placed.ungeneratedPartId}`
        );
        errorCount++;
        continue;
      }

      let tcId: string | undefined;
      if ((partDef.geometry as any)?.customShapeId) {
        const shapeId = (partDef.geometry as any).customShapeId as string;
        const shape = (CUSTOM_SHAPES as Record<string, any>)[shapeId];
        tcId = shape?.properties?.TC_ID;
      }
      if (!tcId) {
        errors.push(`No TC_ID found for part: ${partDef.name}`);
        errorCount++;
        continue;
      }

      const placementMatrix = buildMatrix(
        placed.position.x,
        placed.position.y,
        placed.rotation || 0
      );

      partsToInsert.push({
        itemId: tcId,
        revision: "00",
        placementMatrix,
      });
    }

    if (partsToInsert.length === 0) {
      pushModalData.loading = false;
      showPushModal = false;
      toast.error(`Cannot push parts: ${errors.join(", ")}`);
      return;
    }

    // Send single batch request
    try {
      const resp = await fetch("/api/assembly/insert-part", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assemblyItemId: pushModalData.assemblyItemId,
          assemblyRevision: pushModalData.assemblyRevision,
          parts: partsToInsert,
        }),
      });

      const result = await resp
        .json()
        .catch(() => ({ error: "Invalid response" }));

      if (resp.ok) {
        successCount =
          result.processing?.processedCount || partsToInsert.length;
        errorCount = result.processing?.failedCount || 0;

        if (result.processing?.results) {
          const failedResults = result.processing.results.filter(
            (r: any) => !r.success
          );
          errors.push(
            ...failedResults.map((r: any) => `${r.itemId}: ${r.error}`)
          );
        }

        // Log Atlantis response details
        if (result.atlantisResponse?.data) {
          console.log("Atlantis response:", result.atlantisResponse.data);
        }
      } else {
        errorCount = partsToInsert.length;
        errors.push(result.error || "API error");
      }
    } catch (err) {
      errorCount = partsToInsert.length;
      errors.push(
        `Network error: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    pushModalData.loading = false;
    showPushModal = false;

    // Show results with toast notifications
    if (successCount > 0 && errorCount === 0) {
      toast.success(
        `Successfully inserted ${successCount} parts into assembly ${pushModalData.assemblyItemId}`
      );
    } else if (successCount > 0 && errorCount > 0) {
      toast.warning(
        `Inserted ${successCount} parts, ${errorCount} failed. Check console for details.`
      );
      errors.forEach((error) => console.error("Push error:", error));
    } else {
      toast.error(
        `Failed to insert any parts. ${errors.length > 0 ? errors[0] : "Unknown error"}`
      );
      errors.forEach((error) => console.error("Push error:", error));
    }

    // Reset modal data
    pushModalData = {
      assemblyItemId: "",
      assemblyRevision: "00",
      loading: false,
    };
  }

  function cancelPushModal() {
    showPushModal = false;
    pushModalData = {
      assemblyItemId: "",
      assemblyRevision: "00",
      loading: false,
    };
  }

  function toggleExpanded() {
    isExpanded = !isExpanded;
  }

  // Get system display name
  function getSystemDisplayName(systemType: SystemType): string {
    const names = {
      fire: "🔥 Fire Sprinkler",
      electrical: "Electrical",
      hvac: "HVAC",
      plumbing: "Plumbing",
    };
    return names[systemType] || systemType;
  }

  // Get part type icon
  function getPartTypeIcon(partType: string): string {
    const icons = {
      sprinkler: "💧",
      tJunction: "⟂",
      rightAngle: "↳",
      electricalBox: "⚡",
      riser: "↕",
      connector: "🔗",
    };
    return icons[partType as keyof typeof icons] || "⚪";
  }

  // Attempt to get an image path for a part based on its custom shape's TC_ID
  function getPartImage(part: UngeneratedPart): string | null {
    if (part.geometry && (part.geometry as any).customShapeId) {
      const shapeId = (part.geometry as any).customShapeId as string;
      const shape: CustomShape | undefined = (
        CUSTOM_SHAPES as Record<string, CustomShape>
      )[shapeId];
      const tc = shape?.properties?.TC_ID;
      if (tc) {
        return `/images/parts/${tc}.png`;
      }
    }
    return null;
  }
</script>

<!-- Collapsible Header -->
<div class="object-footer" class:expanded={isExpanded}>
  <button class="footer-header" on:click={toggleExpanded}>
    <div class="header-left">
      <div class="expand-icon" class:rotated={isExpanded}>▶</div>
      <div class="system-info">
        <span class="system-label">System:</span>
        <span class="system-name">
          {selectedSystemType
            ? getSystemDisplayName(selectedSystemType)
            : "All Systems"}
        </span>
        {#if availablePartsFlat.length > 0}
          <span class="part-count">
            ({availablePartsFlat.length} components)
          </span>
        {/if}
      </div>
    </div>

    <div class="header-right">
      <div class="mode-indicator" class:active={currentMode !== "view"}>
        {currentMode === "view"
          ? "👁️ View"
          : currentMode === "place"
            ? "📍 Place"
            : "🔗 Route"}
      </div>
      {#if placedCount > 0}
        <div class="placed-count">{placedCount} placed</div>
      {/if}
    </div>
  </button>

  <!-- Expandable Content -->
  {#if isExpanded}
    <div class="footer-content">
      <!-- Controls Row -->
      <div class="controls-row">
        <div class="system-selector">
          <select
            bind:value={selectedSystemType}
            on:change={handleSystemChange}
            class="system-select"
          >
            <option value="">All Systems</option>
            {#each availableSystemTypes as systemType}
              <option value={systemType}>
                {getSystemDisplayName(systemType)}
              </option>
            {/each}
          </select>
        </div>

        <div class="mode-controls">
          <button
            class="mode-btn"
            class:active={currentMode === "view"}
            on:click={() => switchToMode("view")}
          >
            👁️ View
          </button>
          <button
            class="mode-btn"
            class:active={currentMode === "place"}
            on:click={() => switchToMode("place")}
          >
            📍 Place
          </button>
          <button
            class="mode-btn"
            class:active={currentMode === "route"}
            on:click={() => switchToMode("route")}
          >
            🧵 Tube
          </button>
        </div>

        <div class="zoom-control">
          <label style="font-size:0.75rem;color:#374151;">Zoom</label>
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            bind:value={zoomFactor}
            on:input={updateZoom}
          />
        </div>

        <div class="session-actions">
          {#if placementSession && placementSession.snapToMinor !== undefined}
            <label class="snap-toggle">
              <input
                type="checkbox"
                bind:checked={placementSession.snapToMinor}
                on:change={() =>
                  dispatch("sessionUpdate", { session: placementSession })}
              />
              <span>Minor Grid</span>
            </label>
          {/if}
          <button class="action-btn secondary" on:click={copySession}
            >Copy</button
          >
          <button class="action-btn secondary" on:click={pasteSession}
            >Paste</button
          >
          <button class="action-btn secondary" on:click={resetSession}
            >Reset</button
          >
          <button
            class="action-btn primary"
            on:click={saveSession}
            disabled={incompleteCount > 0}
          >
            Save
          </button>
          <button
            class="action-btn primary"
            on:click={openPushModal}
            disabled={placementSession?.placedParts.length === 0}
            title="Send placed parts into TC assembly"
          >
            Push → TC
          </button>
        </div>
      </div>

      <!-- Component Grid -->
      {#if availablePartsFlat.length > 0}
        <div class="components-grid">
          {#each availablePartsFlat as part}
            <button
              class="component-btn"
              class:selected={selectedPart?.id === part.id}
              on:click={() => selectPart(part)}
              title={part.description || part.name}
            >
              <div class="component-icon">
                {#if getPartImage(part)}
                  <img
                    src={getPartImage(part)}
                    alt={part.name}
                    class="part-image"
                  />
                {:else}
                  {getPartTypeIcon(part.partType)}
                {/if}
              </div>
              <div class="component-name">
                {part.name}
              </div>
            </button>
          {/each}
        </div>
      {:else}
        <div class="no-components">
          <p>No components available for the selected system.</p>
        </div>
      {/if}
    </div>
  {/if}
</div>

<!-- Push to Assembly Modal -->
{#if showPushModal}
  <div
    class="fixed inset-0 bg-black/30 flex items-center justify-center z-50"
    on:click={cancelPushModal}
  >
    <div
      class="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 overflow-hidden"
      on:click|stopPropagation
    >
      <!-- Header -->
      <div class="px-6 py-4 border-b border-gray-200">
        <h3 class="text-lg font-medium text-gray-900">Push to Assembly</h3>
        <p class="mt-1 text-sm text-gray-600">
          Insert {placementSession?.placedParts.length || 0} placed parts into Teamcenter
          assembly
        </p>
      </div>

      <!-- Form -->
      <div class="px-6 py-4 space-y-4">
        <div>
          <label
            for="tcId"
            class="block text-sm font-medium text-gray-700 mb-2"
          >
            Target Assembly TC ID *
          </label>
          <input
            id="tcId"
            type="text"
            bind:value={pushModalData.assemblyItemId}
            placeholder="e.g. 123456"
            class="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            disabled={pushModalData.loading}
          />
        </div>

        <div>
          <label
            for="revision"
            class="block text-sm font-medium text-gray-700 mb-2"
          >
            Assembly Revision
          </label>
          <input
            id="revision"
            type="text"
            bind:value={pushModalData.assemblyRevision}
            placeholder="00"
            class="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            disabled={pushModalData.loading}
          />
        </div>

        {#if placementSession}
          <div class="bg-gray-50 p-3 rounded-md">
            <h4 class="text-sm font-medium text-gray-900 mb-2">
              Parts to Insert
            </h4>
            <div class="space-y-1">
              {#each placementSession.placedParts as placed}
                {@const partDef = availablePartsFlat.find(
                  (p) => p.id === placed.ungeneratedPartId
                )}
                <div class="text-xs text-gray-600 flex justify-between">
                  <span>{partDef?.name || "Unknown Part"}</span>
                  <span
                    >({placed.position.x.toFixed(0)}, {placed.position.y.toFixed(
                      0
                    )}, {placed.rotation}°)</span
                  >
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>

      <!-- Footer -->
      <div
        class="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-end space-x-3"
      >
        <button
          type="button"
          on:click={cancelPushModal}
          disabled={pushModalData.loading}
          class="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          on:click={confirmPushToAssembly}
          disabled={pushModalData.loading ||
            !pushModalData.assemblyItemId.trim()}
          class="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 flex items-center"
        >
          {#if pushModalData.loading}
            <svg
              class="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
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
            Pushing...
          {:else}
            Push Parts
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .object-footer {
    font-family: "Berkeley Mono", monospace;
    background: white;
    border-top: 2px solid #e5e7eb;
    transition: all 0.2s ease;
  }

  .footer-header {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 1.5rem;
    background: none;
    border: none;
    cursor: pointer;
    color: #374151;
    font-family: inherit;
    font-size: inherit;
    transition: background-color 0.15s ease;
  }

  .footer-header:hover {
    background: #f9fafb;
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .expand-icon {
    font-size: 0.875rem;
    transition: transform 0.2s ease;
    color: #6b7280;
  }

  .expand-icon.rotated {
    transform: rotate(90deg);
  }

  .system-info {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .system-label {
    font-size: 0.875rem;
    color: #6b7280;
    font-weight: 500;
  }

  .system-name {
    font-size: 1rem;
    font-weight: 600;
    color: #374151;
  }

  .part-count {
    font-size: 0.75rem;
    color: #9ca3af;
    font-weight: normal;
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .mode-indicator {
    padding: 0.25rem 0.75rem;
    border-radius: 1rem;
    font-size: 0.75rem;
    font-weight: 500;
    background: #f3f4f6;
    color: #6b7280;
    transition: all 0.15s ease;
  }

  .mode-indicator.active {
    background: #3b82f6;
    color: white;
  }

  .placed-count {
    font-size: 0.75rem;
    color: #10b981;
    font-weight: 600;
    padding: 0.25rem 0.5rem;
    background: #ecfdf5;
    border-radius: 0.25rem;
  }

  .footer-content {
    border-top: 1px solid #e5e7eb;
    padding: 1rem 1.5rem;
    background: #f9fafb;
  }

  .controls-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1rem;
  }

  .system-selector .system-select {
    padding: 0.5rem 0.75rem;
    border: 1px solid #d1d5db;
    border-radius: 0.375rem;
    background: white;
    font-family: inherit;
    font-size: 0.875rem;
    color: #374151;
    min-width: 150px;
  }

  .system-select:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  }

  .mode-controls {
    display: flex;
    gap: 0.25rem;
  }

  .mode-btn {
    padding: 0.5rem 1rem;
    border: 1px solid #d1d5db;
    background: white;
    color: #374151;
    border-radius: 0.375rem;
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
    font-family: inherit;
  }

  .mode-btn:hover {
    border-color: #9ca3af;
    background: #f9fafb;
  }

  .mode-btn.active {
    background: #3b82f6;
    border-color: #3b82f6;
    color: white;
  }

  .session-actions {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .snap-toggle {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
    font-size: 0.75rem;
    color: #374151;
  }

  .snap-toggle input[type="checkbox"] {
    width: 1rem;
    height: 1rem;
    accent-color: #3b82f6;
  }

  .action-btn {
    padding: 0.375rem 0.75rem;
    border-radius: 0.25rem;
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
    border: 1px solid;
    transition: all 0.15s ease;
    font-family: inherit;
  }

  .action-btn.secondary {
    background: white;
    color: #374151;
    border-color: #d1d5db;
  }

  .action-btn.secondary:hover {
    background: #f9fafb;
    border-color: #9ca3af;
  }

  .action-btn.primary {
    background: #3b82f6;
    color: white;
    border-color: #3b82f6;
  }

  .action-btn.primary:hover:not(:disabled) {
    background: #2563eb;
  }

  .action-btn.primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .components-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 0.75rem;
    padding: 0.75rem 0;
  }

  .component-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 1rem 0.75rem;
    background: white;
    border: 2px solid #e5e7eb;
    border-radius: 0.5rem;
    cursor: pointer;
    transition: all 0.15s ease;
    font-family: inherit;
    text-align: center;
    min-height: 110px;
  }

  .component-btn:hover {
    border-color: #3b82f6;
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(59, 130, 246, 0.15);
  }

  .component-btn.selected {
    border-color: #3b82f6;
    background: #eff6ff;
    box-shadow: 0 0 0 1px #3b82f6;
  }

  .component-icon {
    font-size: 2.5rem;
    margin-bottom: 0.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .part-image {
    width: 64px;
    height: 64px;
    object-fit: contain;
    margin-bottom: 0.25rem;
  }

  .component-name {
    font-size: 0.75rem;
    font-weight: 600;
    color: #374151;
    line-height: 1.2;
  }

  .no-components {
    text-align: center;
    padding: 2rem;
    color: #6b7280;
  }

  .no-components p {
    margin: 0;
    font-size: 0.875rem;
  }

  .zoom-control {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .zoom-control input[type="range"] {
    width: 120px;
  }
</style>
