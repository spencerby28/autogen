<script lang="ts">
  import { onMount } from "svelte";

  interface RunRevision {
    revisionNumber: number;
    createdAt: string; // ISO
    revisionComment?: string | null;
    content: { runId?: string } & Record<string, any>;
    createdBy?: string;
  }

  // Props
  export let revisions: RunRevision[] = [];
  export let selectedRunId: string | null = null;

  const localKey = "pgd_selected_run_id";

  // Expose event
  import { createEventDispatcher } from "svelte";
  const dispatch = createEventDispatcher<{ change: { runId: string } }>();

  // On mount, if prop not set, try localStorage
  onMount(() => {
    if (!selectedRunId) {
      const stored = localStorage.getItem(localKey);
      if (stored) {
        selectedRunId = stored;
      }
    }
  });

  function handleChange(e: Event) {
    const runId = (e.target as HTMLSelectElement).value;
    selectedRunId = runId;
    localStorage.setItem(localKey, runId);
    dispatch("change", { runId });
  }

  $: latestRevision = revisions.reduce<RunRevision | null>((acc, r) => {
    if (!acc || r.revisionNumber > acc.revisionNumber) return r;
    return acc;
  }, null);

  $: newerAvailable =
    latestRevision &&
    selectedRunId &&
    latestRevision.content?.runId &&
    latestRevision.content.runId !== selectedRunId;

  function formatDate(d: string) {
    return new Date(d).toLocaleString();
  }

  // Currently selected revision object
  $: selectedRevision =
    revisions.find((r) => r.content?.runId === selectedRunId) ?? null;
</script>

<div class="flex flex-col space-y-1 min-w-[220px]">
  <label for="run-select" class="text-xs font-bold text-gray-700 pr-8">Instabom Run</label>

  <div class="flex items-center space-x-2">
    <select
      id="run-select"
      class="block w-full rounded-md border-gray-300 py-1 pl-3 pr-6 text-xs focus:border-blue-500 focus:outline-none focus:ring-blue-500"
      on:change={handleChange}
      bind:value={selectedRunId}
    >
      {#each [...revisions].sort((a, b) => b.revisionNumber - a.revisionNumber) as rev}
        <option value={rev.content.runId}>
        Using {rev.revisionNumber} — {formatDate(rev.createdAt)}
        </option>
      {/each}
    </select>

    {#if newerAvailable}
      <span
        class="text-[10px] text-yellow-700 bg-yellow-100 px-1.5 py-0.5 rounded whitespace-nowrap"
        >Newer</span
      >
    {/if}
  </div>

  {#if selectedRevision}
    <div class="text-[11px] text-gray-500 leading-tight">
      <span class="font-semibold">Rev {selectedRevision.revisionNumber}</span>
      {#if selectedRevision.revisionComment}
        — {selectedRevision.revisionComment}
      {/if}
      <br />
      {formatDate(selectedRevision.createdAt)} · {selectedRevision.createdBy ||
        "unknown"}
    </div>
  {/if}
</div>
