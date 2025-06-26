<script lang="ts">
  import {
    serviceEnvironmentOverrides,
    type Environment,
  } from "$lib/stores/environment.js";

  const services = ["atlantis", "bob"] as const;
  type Service = (typeof services)[number];

  // Local reactive copy for easier reference in markup
  let overrides: Record<string, Environment | undefined> = {};
  $: overrides = $serviceEnvironmentOverrides;

  function updateOverride(service: Service, value: string) {
    serviceEnvironmentOverrides.update((current) => {
      const next = { ...current } as any;
      if (value === "inherit") {
        delete next[service];
      } else {
        next[service] = value as Environment;
      }
      return next;
    });
  }
</script>

<div class="flex items-center space-x-2">
  {#each services as svc}
    <div class="flex flex-col items-start">
      <label class="text-[10px] uppercase tracking-wider mb-0.5 text-gray-500">
        {svc}
      </label>
      <select
        class="text-xs border border-gray-300 rounded px-1 py-0.5 bg-white"
        value={overrides[svc] ?? "inherit"}
        on:change={(e) =>
          updateOverride(svc, (e.target as HTMLSelectElement).value)}
      >
        <option value="inherit">inherit</option>
        <option value="local">local</option>
        <option value="dev">dev</option>
        <option value="prod">prod</option>
      </select>
    </div>
  {/each}
</div>
