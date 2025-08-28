<script lang="ts">
  import * as Command from "$lib/components/ui/command/index.js";
  import { goto } from "$app/navigation";

  let {
    projects = [],
  }: { projects: { projectId: string; name: string; [key: string]: any }[] } =
    $props();
  let open = $state(false);

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      open = !open;
    }
  }

  function handleSelectProject(project: { projectId: string; name: string }) {
    const url = `/pgd?project=${encodeURIComponent(
      project.projectId
    )}&file=${encodeURIComponent(project.name)}`;
    window.history.replaceState({}, "", url);
    window.location.reload();
    open = false;
  }

  function handleNavigation(path: string) {
    goto(path);
    open = false;
  }
</script>

<svelte:document onkeydown={handleKeydown} />

<Command.Dialog bind:open>
  <Command.Input placeholder="Type a command or search for a project..." />
  <Command.List>
    <Command.Empty>No results found.</Command.Empty>
    <Command.Group heading="Navigation">
      <Command.Item
        value="Projects"
        onSelect={() => handleNavigation("/projects")}
      >
        <span>Projects</span>
      </Command.Item>
      <Command.Item
        value="Template Builder"
        onSelect={() => handleNavigation("/template-builder")}
      >
        <span>Template Builder</span>
      </Command.Item>
      <Command.Item
        value="TC Generator"
        onSelect={() => handleNavigation("/tc-generator")}
      >
        <span>TC Generator</span>
      </Command.Item>
      <Command.Item value="Home" onSelect={() => handleNavigation("/")}>
        <span>Home</span>
      </Command.Item>
    </Command.Group>
    <Command.Group heading="Projects">
      {#each projects as project (project.projectId)}
        <Command.Item
          value={`${project.name} ${project.projectId} CS${project.projectId}`}
          onSelect={() => handleSelectProject(project)}
        >
          <div class="flex w-full items-center justify-between">
            <span>{project.name}</span>
            <span class="text-xs text-gray-500">{project.projectId}</span>
          </div>
        </Command.Item>
      {/each}
    </Command.Group>
  </Command.List>
</Command.Dialog>
