<script lang="ts">
  import { goto } from "$app/navigation";
  import type { Project } from "$lib/types/project";
  import { toast } from "svelte-sonner";

  let { project }: { project: Project } = $props();

  // Construct image and Work3 link once per card
  const imageSrc = `/images/${project.projectId.replace(/^CS/, "").toUpperCase()}.webp`;
  const work3Link = `https://work3.buildcover.com/sandbox/design?nav=center.type%3Drun/center.file%3D${encodeURIComponent(
    encodeURIComponent(project.name)
  )}/right.show%3Dverify`;

  let imageError = $state(false);
  let showToast = $state(false);

  function handleImageError() {
    imageError = true;
  }

  function handleCardClick() {
    goto(
      `/pgd?project=${encodeURIComponent(project.projectId)}&file=${encodeURIComponent(project.name)}`
    );
  }

  async function copyTcId(event: Event) {
    event.stopPropagation();
    if (!project.tcId) return;

    try {
      await navigator.clipboard.writeText(project.tcId);
      toast.success("TC ID copied to clipboard!");
    } catch (err) {
      console.error("Failed to copy TC ID:", err);
    }
  }
</script>

<div
  class="bg-white rounded-lg shadow hover:shadow-lg transition-shadow overflow-hidden flex flex-col cursor-pointer"
  on:click={handleCardClick}
>
  <!-- Image + Project ID overlay -->
  <div class="relative">
    <img
      src={imageError ? "/images/cover.png" : imageSrc}
      alt={project.name}
      class="w-full aspect-square object-cover select-none"
      loading="lazy"
      on:error={handleImageError}
    />
    <div
      class="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/20 via-black/10 to-transparent flex items-end"
    >
      <h2
        class="text-white text-2xl sm:text-3xl font-cover font-semibold leading-none drop-shadow-lg"
        style="text-shadow: 2px 2px 4px rgba(0,0,0,0.8);"
      >
        {project.projectId.toUpperCase()}
      </h2>
    </div>
  </div>

  <!-- Details -->
  <div class="p-4 flex-1 flex flex-col justify-between gap-3">
    <div class="flex flex-col gap-2">
      <a
        href={work3Link}
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex items-center self-start px-3 py-1 rounded-md text-xs font-cover bg-blue-100 text-blue-800 hover:bg-blue-200 transition-colors"
        on:click|stopPropagation
      >
        {project.name}
      </a>

      {#if project.tcId}
        <button
          on:click={copyTcId}
          class="inline-flex items-center self-start px-2 py-1 rounded text-xs text-gray-600 hover:bg-gray-100 transition-colors"
          title="Click to copy TC ID"
        >
          TC {project.tcId}
        </button>
      {/if}
    </div>
  </div>
</div>

<!-- Toast notification -->
{#if showToast}
  <div
    class="fixed bottom-4 right-4 bg-green-500 text-white px-4 py-2 rounded-md shadow-lg z-50 animate-fade-in"
  >
    TC ID copied to clipboard!
  </div>
{/if}

<style>
  /* Utility for multi-line clamp until tailwind plugin available */
  .line-clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  @keyframes fade-in {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .animate-fade-in {
    animation: fade-in 0.3s ease-out;
  }
</style>
