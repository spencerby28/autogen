<script lang="ts">
  import DrawingPlayground from "$lib/components/Playground/DrawingPlayground.svelte";
</script>

<div class="playground-fullscreen">
  <DrawingPlayground />
</div>

<style>
  .playground-fullscreen {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    background: #f8fafc;
  }
</style>
