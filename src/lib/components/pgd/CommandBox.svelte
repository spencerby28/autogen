<script lang="ts">
  import * as Command from "$lib/components/ui/command/index.js";
  import { goto } from "$app/navigation";

  let open = $state(false);

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      open = !open;
    }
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
        onSelect={() => handleNavigation("/template-projects")}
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
      <Command.Item
        value="Config Viewer"
        onSelect={() => handleNavigation("/config-viewer")}
      >
        <span>Config Viewer</span>
      </Command.Item>
      <Command.Item
        value="Combo Assembly"
        onSelect={() => handleNavigation("/combo-assembly")}
      >
        <span>Combo Assembly</span>
      </Command.Item>
      <Command.Item
        value="Pipe - Assembly Generator"
        onSelect={() => handleNavigation("/pipe")}
      >
        <span>🚀 Pipe - Assembly Generator</span>
      </Command.Item>
      <Command.Item value="Home" onSelect={() => handleNavigation("/")}>
        <span>Home</span>
      </Command.Item>
    </Command.Group>
  </Command.List>
</Command.Dialog>
