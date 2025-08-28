<script lang="ts">
  import { onMount } from "svelte";
  import type { ProjectPlan } from "$lib/types/viewer.types";

  // Props
  export let plans: ProjectPlan[] = [];
  export let selectedPlanId: string | null = null;

  const localKey = "pgd_selected_project_plan_id";

  // Expose event
  import { createEventDispatcher } from "svelte";
  const dispatch = createEventDispatcher<{ change: { planId: string } }>();

  // On mount, handle plan selection logic
  onMount(() => {
    if (!selectedPlanId) {
      // If only one plan is available, auto-select it
      if (plans.length === 1) {
        selectedPlanId = plans[0].id;
        localStorage.setItem(localKey, selectedPlanId);
        dispatch("change", { planId: selectedPlanId });
      } else {
        // Try localStorage for previously selected plan
        const stored = localStorage.getItem(localKey);
        if (stored && plans.find((p) => p.id === stored)) {
          selectedPlanId = stored;
        }
      }
    }
  });

  function handleChange(e: Event) {
    const planId = (e.target as HTMLSelectElement).value;
    selectedPlanId = planId;
    localStorage.setItem(localKey, planId);
    dispatch("change", { planId });
  }

  $: selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? null;
</script>

<div class="flex flex-col space-y-1 min-w-[220px]">
  <label for="plan-select" class="text-xs font-bold text-gray-700 pr-8"
    >Project Plan</label
  >

  <div class="flex items-center space-x-2">
    <select
      id="plan-select"
      class="block w-full rounded-md border-gray-300 py-1 pl-3 pr-6 text-xs focus:border-blue-500 focus:outline-none focus:ring-blue-500"
      on:change={handleChange}
      bind:value={selectedPlanId}
    >
      {#each plans as plan}
        <option value={plan.id}>
          {plan.name}
        </option>
      {/each}
    </select>
  </div>

  {#if selectedPlan}
    <div class="text-[11px] text-gray-500 leading-tight">
      <span class="font-semibold">Run ID:</span>
      {selectedPlan.runId}
    </div>
  {/if}
</div>
