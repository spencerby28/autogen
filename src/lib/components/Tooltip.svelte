<script lang="ts">
  import type { ComponentOutput } from "$lib/types/definitions";

  export let visible = false;
  export let x = 0;
  export let y = 0;
  export let item: ComponentOutput | null = null;
</script>

{#if visible && item}
  <div class="tooltip" style="left: {x + 10}px; top: {y + 10}px;">
    <div class="tooltip-content">
      <div class="tooltip-row">
        <span class="tooltip-label">ID:</span>
        <span class="tooltip-value">{item.id}</span>
      </div>
      <div class="tooltip-row">
        <span class="tooltip-label">Name:</span>
        <span class="tooltip-value">{item.properties.name}</span>
      </div>
      <div class="tooltip-row">
        <span class="tooltip-label">Channel:</span>
        <span class="tooltip-value">{item.channel.name}</span>
      </div>
      <div class="tooltip-row">
        <span class="tooltip-label">Product Group:</span>
        <span class="tooltip-value"
          >{item.properties.productGroup.name || "N/A"}</span
        >
      </div>
      {#if item.properties.length}
        <div class="tooltip-row">
          <span class="tooltip-label">Length:</span>
          <span class="tooltip-value">{item.properties.length}</span>
        </div>
      {/if}
      {#if item.properties.width}
        <div class="tooltip-row">
          <span class="tooltip-label">Width:</span>
          <span class="tooltip-value">{item.properties.width}</span>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .tooltip {
    position: absolute;
    background: rgba(17, 24, 39, 0.9);
    color: #f9fafb;
    padding: 0.75rem;
    border-radius: 0.5rem;
    font-size: 0.8rem;
    line-height: 1.5;
    pointer-events: none;
    z-index: 50;
    max-width: 320px;
    box-shadow:
      0 10px 15px -3px rgba(0, 0, 0, 0.1),
      0 4px 6px -2px rgba(0, 0, 0, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .tooltip-content {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .tooltip-row {
    display: grid;
    grid-template-columns: 90px 1fr;
    gap: 0.5rem;
  }

  .tooltip-label {
    font-weight: 600;
    color: #9ca3af;
    flex-shrink: 0;
  }

  .tooltip-value {
    word-break: break-word;
  }
</style>
