<script lang="ts">
  import { toast } from "svelte-sonner";

  interface TemplateProjectConfiguration {
    templateProjectId: string;
    templateProjectName: string;
    runId: string;
    runData: any;
    wrappers: any[];
    error?: string;
  }

  interface Props {
    templateProjectConfigurations: TemplateProjectConfiguration[];
  }

  let { templateProjectConfigurations }: Props = $props();

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    toast.success("Template Project ID copied");
  }
</script>

{#if templateProjectConfigurations.length > 0}
  <div
    class="bg-white shadow-sm border border-gray-200 rounded-lg overflow-hidden"
  >
    <div class="bg-gray-50 px-6 py-3 border-b border-gray-200">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-medium text-gray-900">
          Template Project Analysis Results
        </h2>
        <span class="text-sm text-gray-600">
          {templateProjectConfigurations.filter((r) => !r.error).length} of {templateProjectConfigurations.length}
          template projects loaded successfully
        </span>
      </div>
    </div>
    <div class="p-6">
      <div
        class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
      >
        {#each templateProjectConfigurations as projectConfig}
          <div
            class="border rounded-lg p-4 {projectConfig.error
              ? 'bg-red-50 border-red-200'
              : 'bg-green-50 border-green-200'}"
          >
            <div class="flex items-center justify-between mb-2">
              <div class="flex items-center gap-2">
                {#if projectConfig.error}
                  <svg
                    class="w-4 h-4 text-red-500"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                {:else}
                  <svg
                    class="w-4 h-4 text-green-500"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                {/if}
                <span class="text-xs font-medium text-gray-700">
                  {projectConfig.templateProjectName}
                </span>
              </div>
              <button
                class="text-xs text-gray-500 hover:text-gray-700"
                onclick={() => copyToClipboard(projectConfig.templateProjectId)}
                title="Copy template project ID"
              >
                Copy
              </button>
            </div>
            {#if projectConfig.error}
              <p class="text-red-600 text-xs">{projectConfig.error}</p>
            {:else}
              <div class="text-xs text-gray-600">
                <div class="font-medium text-green-700 mb-1">
                  {projectConfig.wrappers.length} recipe instances
                </div>
                <div class="text-gray-500">
                  {[...new Set(projectConfig.wrappers.map((w) => w.recipeName))]
                    .length} unique recipe types
                </div>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  </div>
{/if}
