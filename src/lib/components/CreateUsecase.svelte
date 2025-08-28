<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import { generateColorMap } from "$lib/hardcoded/colors";
  import type {
    ComboAssemblyState,
    ProductGroupState,
  } from "$lib/types/viewer.types";

  // Props
  export let combos: ComboAssemblyState[] = [];

  // Local draft state
  let selectedCombos = new Set<string>();
  let selectedProductGroups = new Map<string, Set<string>>();
  let colorOverrides: Record<string, string> = {};

  const dispatch = createEventDispatcher<{
    colorChange: { overrides: Record<string, string> };
    layerChange: { config: Record<string, string[]> };
  }>();

  function emitLayerChange() {
    const cfg: Record<string, string[]> = {};
    selectedCombos.forEach((comboKey) => {
      const pgSet = selectedProductGroups.get(comboKey);
      cfg[comboKey] = pgSet ? Array.from(pgSet) : [];
    });
    dispatch("layerChange", { config: cfg });
  }

  // Initialise default colours when we first receive combos
  $: if (combos.length && Object.keys(colorOverrides).length === 0) {
    const initial = generateColorMap(combos.map((c) => c.key));
    colorOverrides = { ...initial };
    dispatch("colorChange", { overrides: colorOverrides });
    emitLayerChange();
  }

  function ensureColor(key: string) {
    if (!colorOverrides[key]) {
      // simple hash pick via generateColorMap for uniqueness
      colorOverrides = {
        ...colorOverrides,
        [key]: generateColorMap([key])[key],
      };
      dispatch("colorChange", { overrides: colorOverrides });
    }
  }

  function toggleCombo(key: string) {
    if (selectedCombos.has(key)) {
      selectedCombos.delete(key);
      selectedProductGroups.delete(key);
    } else {
      selectedCombos.add(key);
      ensureColor(key);
    }
    selectedCombos = new Set(selectedCombos);
    emitLayerChange();
  }

  function toggleProductGroup(comboKey: string, pgKey: string) {
    if (!selectedProductGroups.has(comboKey)) {
      selectedProductGroups.set(comboKey, new Set());
    }
    const set = selectedProductGroups.get(comboKey)!;
    if (set.has(pgKey)) {
      set.delete(pgKey);
    } else {
      set.add(pgKey);
      ensureColor(pgKey);
    }
    selectedProductGroups = new Map(selectedProductGroups);
    emitLayerChange();
  }

  function setColor(key: string, color: string) {
    colorOverrides = { ...colorOverrides, [key]: color };
    dispatch("colorChange", { overrides: colorOverrides });
  }

  // Build snippets & copy to clipboard
  function saveUsecase() {
    const usecaseName = prompt("Enter use-case key (no spaces):", "newUseCase");
    if (!usecaseName) return;

    const layerConfig: Record<string, string[]> = {};
    selectedCombos.forEach((comboKey) => {
      const pgSet = selectedProductGroups.get(comboKey);
      layerConfig[comboKey] = pgSet ? Array.from(pgSet) : [];
    });

    const finalColorOverrides: Record<string, string> = {};
    Object.entries(colorOverrides).forEach(([key, color]) => {
      // Only include colors for visible layers
      const isComboVisible = selectedCombos.has(key);
      const isPgVisible = Array.from(selectedProductGroups.values()).some(
        (pgSet) => pgSet.has(key)
      );
      if (isComboVisible || isPgVisible) {
        finalColorOverrides[key] = color;
      }
    });

    const useCaseConfig = {
      name: usecaseName, // Or prompt for a friendly name
      layerVisibility: layerConfig,
      colorOverrides: finalColorOverrides,
    };

    const snippet = `export const ${usecaseName}: UseCaseConfig = ${JSON.stringify(
      useCaseConfig,
      null,
      2
    )};`;

    navigator.clipboard.writeText(snippet);
    alert(
      "UseCaseConfig snippet copied to clipboard! Paste it into `src/lib/hardcoded/usecase.ts`."
    );
  }
</script>

<div class="builder-wrapper">
  <h3 class="title">Build Use-case</h3>
  <div class="scroll-area">
    {#each combos as combo}
      <div class="combo-row">
        <label
          ><input
            type="checkbox"
            checked={selectedCombos.has(combo.key)}
            on:change={() => toggleCombo(combo.key)}
          />
          {combo.name}</label
        >
        <input
          type="color"
          value={colorOverrides[combo.key] || "#cccccc"}
          on:input={(e) =>
            setColor(combo.key, (e.target as HTMLInputElement).value)}
        />
      </div>

      {#if selectedCombos.has(combo.key)}
        {#each combo.productGroups as pg}
          <div class="pg-row">
            <label
              ><input
                type="checkbox"
                checked={selectedProductGroups.get(combo.key)?.has(pg.key)}
                on:change={() => toggleProductGroup(combo.key, pg.key)}
              />
              {pg.name}</label
            >
            <input
              type="color"
              value={colorOverrides[pg.key] || "#cccccc"}
              on:input={(e) =>
                setColor(pg.key, (e.target as HTMLInputElement).value)}
            />
          </div>
        {/each}
      {/if}
    {/each}
  </div>
  <button class="save-btn" on:click={saveUsecase}>Save & Copy</button>
</div>

<style>
  .builder-wrapper {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    height: 100%;
  }
  .title {
    font-family: "Berkeley Mono", monospace;
    font-weight: 600;
    padding: 0.5rem;
  }
  .scroll-area {
    flex: 1;
    overflow-y: auto;
    padding: 0 0.5rem;
  }
  .combo-row,
  .pg-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.25rem 0;
  }
  .pg-row {
    padding-left: 1rem;
  }
  .save-btn {
    margin: 0.5rem;
    padding: 0.5rem 1rem;
    background: #10b981;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
  }
  .save-btn:hover {
    background: #059669;
  }
</style>
