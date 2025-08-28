<script lang="ts">
  import { goto } from "$app/navigation";
  import type { Project } from "$lib/types/project";
  import { toast } from "svelte-sonner";
  import { getStatusBadgeClass } from "$lib/utils/project";
  import { createEventDispatcher } from "svelte";

  const dispatch = createEventDispatcher();
  let { project }: { project: Project } = $props();

  // Construct image and Work3 link once per card
  const imageSrc = `/images/${project.projectId.replace(/^CS/, "").toUpperCase()}.webp`;
  const work3Link = `https://work3.buildcover.com/sandbox/design?nav=center.type%3Drun/center.file%3D${encodeURIComponent(
    encodeURIComponent(project.name)
  )}/right.show%3Dverify`;

  let imageError = $state(false);
  let showMenu = $state(false);
  let menuPosition = $state({ x: 0, y: 0 });

  function handleImageError() {
    imageError = true;
  }

  function handleCardClick() {
    goto(
      `/pgd?project=${encodeURIComponent(project.projectId)}&file=${encodeURIComponent(project.name)}`
    );
  }

  function handleContextMenu(event: MouseEvent) {
    event.preventDefault();
    menuPosition = { x: event.clientX, y: event.clientY };
    showMenu = true;
  }

  function handleMenuClick(event: Event) {
    event.stopPropagation();
    showMenu = !showMenu;
  }

  function handleEditClick(event: Event) {
    event.stopPropagation();
    showMenu = false;
    dispatch("edit", project);
  }

  async function copyTcId(event: Event) {
    event.stopPropagation();
    if (!project.tcId) return;
    showMenu = false;

    try {
      await navigator.clipboard.writeText(project.tcId);
      toast.success("TC ID copied to clipboard!");
    } catch (err) {
      console.error("Failed to copy TC ID:", err);
    }
  }

  // Close menu when clicking outside
  function handleClickOutside(event: MouseEvent) {
    if (showMenu) {
      showMenu = false;
    }
  }
</script>

<svelte:window on:click={handleClickOutside} />

<div
  class="bg-white rounded-lg shadow-md hover:shadow-lg transition-all duration-300 overflow-hidden cursor-pointer relative group"
  on:click={handleCardClick}
  on:contextmenu={handleContextMenu}
>
  <div class="p-4 flex justify-between items-start gap-4">
    <div class="flex-1 flex flex-col gap-3">
      <!-- Header with Project ID -->
      <div class="flex items-start justify-between">
        <h2 class="text-2xl sm:text-3xl font-cover font-semibold text-gray-900">
          {project.projectId.toUpperCase()}
        </h2>
        <button
          class="p-1.5 hover:bg-gray-100 rounded-full transition-colors opacity-0 group-hover:opacity-100"
          on:click={handleMenuClick}
        >
          <svg
            class="w-5 h-5 text-gray-500"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z"
            />
          </svg>
        </button>
      </div>

      <!-- Status -->
      <span
        class="self-start px-2 py-1 text-xs font-semibold rounded-full {getStatusBadgeClass(
          project.status
        )}">{project.status}</span
      >

      <!-- Project Name Link -->
      <a
        href={work3Link}
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex items-center self-start px-3 py-1.5 rounded-md text-sm font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
        on:click|stopPropagation
      >
        <svg
          class="w-4 h-4 mr-1.5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
          />
        </svg>
        {project.name}
      </a>
    </div>

    <!-- Small Image Preview -->
    <div class="w-24 h-24 flex-shrink-0 overflow-hidden rounded-md">
      <img
        src={imageError ? "/images/cover.png" : imageSrc}
        alt={project.name}
        class="w-full h-full object-cover"
        loading="lazy"
        on:error={handleImageError}
      />
    </div>
  </div>

  <!-- Context Menu -->
  {#if showMenu}
    <div
      class="absolute right-0 mt-2 w-48 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 z-50"
      style="top: {menuPosition.y}px; left: {menuPosition.x}px"
    >
      <div class="py-1" role="menu">
        <button
          class="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
          on:click={handleEditClick}
        >
          Edit Project
        </button>
        {#if project.tcId}
          <button
            class="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
            on:click={copyTcId}
          >
            Copy TC ID
          </button>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  /* Ensure menu is above other content */
  :global(.context-menu) {
    z-index: 50;
  }
</style>
