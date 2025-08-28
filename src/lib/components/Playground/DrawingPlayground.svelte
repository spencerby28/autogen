<script lang="ts">
  import { CUSTOM_SHAPES } from "$lib/hardcoded/shapes";
  import type { CustomShape } from "$lib/hardcoded/shapes";
  // Drawing state
  let svgElement: SVGSVGElement;
  let viewBox = "0 0 1000 1000";

  // Shape drawing state
  let currentVertices: [number, number][] = [];
  let isDrawing = false;
  let shapeComplete = false;
  let selectionMode: "drawing" | "edge_selection" = "drawing";
  let connectableEdges: [number, number][] = [];

  // Mouse hover preview
  let hoverX = 0;
  let hoverY = 0;
  let showHoverPreview = false;

  // Shape properties
  let shapeName = "";
  let shapeColor = "#4E79A7";
  let tcId = "";
  let comboAssembly = "";
  let absoluteCenterX = 500;
  let absoluteCenterY = 500;

  // Shape import
  let selectedShapeId: string | null = null;
  const availableShapes = Object.keys(CUSTOM_SHAPES);

  function loadShape(shapeId: string) {
    const shape = CUSTOM_SHAPES[shapeId];
    if (!shape) return;

    resetShape(); // Clear existing state

    // Load properties
    shapeName = shape.properties.name || shapeId;
    shapeColor = shape.properties.color || "#4E79A7";
    tcId = shape.properties.TC_ID || "";
    comboAssembly = shape.properties.comboAssembly || "";
    absoluteCenterX = shape.properties.absoluteCenterPosition?.x || 500;
    absoluteCenterY = shape.properties.absoluteCenterPosition?.y || 500;

    // Load geometry (excluding the closing vertex)
    const vertices = shape.geometry.coordinates[0];
    currentVertices = vertices.slice(0, vertices.length - 1);
    connectableEdges = shape.geometry.connectableEdges || [];

    // Set drawing state
    isDrawing = true;
    shapeComplete = true;
    selectionMode = "edge_selection";
  }

  // Grid settings for 1000mm x 1000mm canvas
  let showGrid = true;
  let showSubgrid = true;
  let gridSize = 25; // 25mm grid (40 divisions across 1000mm)
  let subgridSize = 5; // 5mm subgrid (200 divisions across 1000mm)

  function snapToGrid(value: number): number {
    return Math.round(value / gridSize) * gridSize;
  }

  function getMouseCoordinates(event: MouseEvent): [number, number] {
    // Get the actual SVG coordinate system using clientX/Y directly
    const pt = svgElement.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;

    // Transform to SVG coordinate system (this accounts for all offsets automatically)
    const svgP = pt.matrixTransform(svgElement.getScreenCTM()?.inverse());

    const rawX = svgP.x;
    const rawY = svgP.y;

    // Snap to grid and clamp to bounds
    const x = snapToGrid(Math.max(0, Math.min(1000, rawX)));
    const y = snapToGrid(Math.max(0, Math.min(1000, rawY)));

    return [x, y];
  }

  function handleSvgMouseMove(event: MouseEvent) {
    if (shapeComplete) return;

    const [x, y] = getMouseCoordinates(event);
    hoverX = x;
    hoverY = y;
    showHoverPreview = true;
  }

  function handleSvgMouseLeave() {
    showHoverPreview = false;
  }

  function handleSvgClick(event: MouseEvent) {
    if (shapeComplete) return;

    const [x, y] = getMouseCoordinates(event);

    if (!isDrawing) {
      // Start new shape
      currentVertices = [[x, y]];
      isDrawing = true;
    } else {
      // Add vertex to current shape
      currentVertices = [...currentVertices, [x, y]];
    }
  }

  function finishShape() {
    if (currentVertices.length >= 3) {
      // Close the polygon by connecting back to first vertex
      shapeComplete = true;
      selectionMode = "edge_selection";
    }
  }

  function resetShape() {
    currentVertices = [];
    isDrawing = false;
    shapeComplete = false;
    selectionMode = "drawing";
    connectableEdges = [];
  }

  function handleEdgeClick(index1: number, index2: number) {
    if (selectionMode !== "edge_selection") return;

    const edge = [index1, index2].sort() as [number, number];
    const existingIndex = connectableEdges.findIndex(
      (e) => e[0] === edge[0] && e[1] === edge[1]
    );

    if (existingIndex > -1) {
      // Remove edge
      connectableEdges.splice(existingIndex, 1);
      connectableEdges = [...connectableEdges];
    } else {
      // Add edge
      connectableEdges = [...connectableEdges, edge];
    }
  }

  function copyShapeToClipboard() {
    if (!shapeComplete || currentVertices.length < 3) {
      alert("Please complete a shape first");
      return;
    }

    // Close the polygon by adding the first vertex at the end
    const closedVertices = [...currentVertices, currentVertices[0]];

    const shape = {
      [shapeName || "CUSTOM_SHAPE_NAME"]: {
        properties: {
          name: shapeName || "Custom Shape",
          color: shapeColor,
          TC_ID: tcId || "",
          comboAssembly: comboAssembly || "",
          absoluteCenterPosition: {
            x: absoluteCenterX,
            y: absoluteCenterY,
          },
          type: "customGeometry",
        },
        geometry: {
          type: "polygon",
          coordinates: [closedVertices],
          connectableEdges: connectableEdges,
        },
      },
    };

    navigator.clipboard
      .writeText(JSON.stringify(shape, null, 2))
      .then(() => {
        alert("Shape copied to clipboard!");
      })
      .catch((err) => {
        console.error("Failed to copy to clipboard:", err);
        alert("Failed to copy to clipboard");
      });
  }

  // Convert vertices to SVG points string
  $: currentPolygonPoints = currentVertices
    .map(([x, y]) => `${x},${y}`)
    .join(" ");
</script>

<div class="playground-container">
  <!-- Main Drawing Area -->
  <div class="drawing-area">
    <!-- Header -->
    <header class="header">
      <div class="header-left">
        <h1>Geometry Playground</h1>
        <div class="drawing-status">
          {#if selectionMode === "edge_selection"}
            <span class="status-edge-select"
              >Select connectable edges ({connectableEdges.length} selected)</span
            >
          {:else if isDrawing && !shapeComplete}
            <span class="status-drawing"
              >Drawing ({currentVertices.length} vertices)</span
            >
          {:else if shapeComplete}
            <span class="status-complete">Shape Complete</span>
          {:else}
            <span class="status-ready">Click to start drawing</span>
          {/if}
          {#if showHoverPreview}
            <span class="hover-coords">→ ({hoverX}, {hoverY})</span>
          {/if}
        </div>
      </div>

      <div class="header-controls">
        <div class="grid-controls">
          <label class="control-toggle">
            <input type="checkbox" bind:checked={showGrid} />
            <span>Major Grid</span>
          </label>
          <label class="control-toggle">
            <input type="checkbox" bind:checked={showSubgrid} />
            <span>Subgrid</span>
          </label>
        </div>

        <div class="shape-controls">
          {#if selectionMode === "drawing"}
            <button
              class="btn-secondary"
              on:click={finishShape}
              disabled={currentVertices.length < 3}
            >
              Finish Shape
            </button>
          {:else}
            <button
              class="btn-secondary"
              on:click={() => (selectionMode = "drawing")}
            >
              Edit Vertices
            </button>
          {/if}
          <button
            class="btn-secondary"
            on:click={resetShape}
            disabled={!isDrawing && !shapeComplete}
          >
            Reset
          </button>
        </div>
      </div>
    </header>

    <!-- SVG Drawing Surface -->
    <div class="svg-container">
      <svg
        bind:this={svgElement}
        width="100%"
        height="100%"
        {viewBox}
        class="drawing-svg"
        on:click={handleSvgClick}
        on:mousemove={handleSvgMouseMove}
        on:mouseleave={handleSvgMouseLeave}
      >
        <!-- Grid Background -->
        {#if showGrid}
          <defs>
            <pattern
              id="majorGrid"
              width={gridSize}
              height={gridSize}
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M {gridSize} 0 L 0 0 0 {gridSize}"
                fill="none"
                stroke="#cbd5e1"
                stroke-width="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#majorGrid)" />
        {/if}

        {#if showSubgrid}
          <defs>
            <pattern
              id="subGrid"
              width={subgridSize}
              height={subgridSize}
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M {subgridSize} 0 L 0 0 0 {subgridSize}"
                fill="none"
                stroke="#e2e8f0"
                stroke-width="0.5"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#subGrid)" />
        {/if}

        <!-- Origin marker -->
        <circle
          cx="0"
          cy="0"
          r="3"
          fill="#ef4444"
          stroke="white"
          stroke-width="1"
        />
        <text x="8" y="-8" class="origin-label" fill="#ef4444"
          >Origin (0,0)</text
        >

        <!-- Absolute center position marker -->
        <circle
          cx={absoluteCenterX}
          cy={absoluteCenterY}
          r="4"
          fill="#10b981"
          stroke="white"
          stroke-width="2"
        />
        <text
          x={absoluteCenterX + 10}
          y={absoluteCenterY - 10}
          class="center-label"
          fill="#10b981"
        >
          Center ({absoluteCenterX}, {absoluteCenterY})
        </text>

        <!-- Hover preview (show where next vertex will be placed) -->
        {#if showHoverPreview && !shapeComplete}
          <circle
            cx={hoverX}
            cy={hoverY}
            r="2"
            fill="#fbbf24"
            stroke="white"
            stroke-width="1"
            class="hover-preview"
            opacity="0.8"
          />
          <text
            x={hoverX + 8}
            y={hoverY - 8}
            class="hover-label"
            fill="#f59e0b"
          >
            ({hoverX}, {hoverY})
          </text>
        {/if}

        <!-- Current shape being drawn -->
        {#if currentVertices.length > 0}
          <!-- Vertices -->
          {#each currentVertices as [x, y], i}
            <circle
              cx={x}
              cy={y}
              r="3"
              fill="#3b82f6"
              stroke="white"
              stroke-width="1"
              class="vertex"
            />
            <text x={x + 8} y={y - 8} class="vertex-label" fill="#3b82f6">
              {i + 1}
            </text>
          {/each}

          <!-- Lines connecting vertices (and invisible clickable edges) -->
          {#if currentVertices.length > 1}
            <polyline
              points={currentPolygonPoints}
              fill="none"
              stroke="#3b82f6"
              stroke-width="2"
              stroke-dasharray={shapeComplete ? "none" : "5,5"}
            />
          {/if}

          <!-- Clickable edges for selection mode -->
          {#if shapeComplete}
            {#each currentVertices as vertex, i}
              {@const nextIndex = (i + 1) % currentVertices.length}
              {@const nextVertex = currentVertices[nextIndex]}
              {@const isSelected = connectableEdges.some(
                (e) =>
                  (e[0] === i && e[1] === nextIndex) ||
                  (e[0] === nextIndex && e[1] === i)
              )}
              <line
                x1={vertex[0]}
                y1={vertex[1]}
                x2={nextVertex[0]}
                y2={nextVertex[1]}
                class="clickable-edge"
                class:selected={isSelected}
                on:click={() => handleEdgeClick(i, nextIndex)}
              />
            {/each}
          {/if}

          <!-- Completed polygon -->
          {#if shapeComplete}
            <polygon
              points={currentPolygonPoints}
              fill={shapeColor}
              fill-opacity="0.3"
              stroke={shapeColor}
              stroke-width="2"
              class="completed-shape"
            />
          {/if}
        {/if}
      </svg>
    </div>
  </div>

  <!-- Right Sidebar - Properties Panel -->
  <aside class="properties-panel">
    <div class="panel-header">
      <h2>Shape Properties</h2>
    </div>

    <div class="panel-content">
      <!-- Shape Importer -->
      <div class="property-group">
        <label for="shape-importer">Load Existing Shape</label>
        <select
          id="shape-importer"
          bind:value={selectedShapeId}
          class="property-input"
          on:change={(e) => loadShape(e.currentTarget.value)}
        >
          <option value={null}>Select a shape to edit...</option>
          {#each availableShapes as shapeId}
            <option value={shapeId}>{shapeId}</option>
          {/each}
        </select>
      </div>

      <!-- Basic Properties -->
      <div class="property-group">
        <label for="shape-name">Name</label>
        <input
          id="shape-name"
          type="text"
          bind:value={shapeName}
          placeholder="e.g., Elbow Bracket"
          class="property-input"
        />
      </div>

      <div class="property-group">
        <label for="shape-color">Color</label>
        <div class="color-input-group">
          <input
            id="shape-color"
            type="color"
            bind:value={shapeColor}
            class="color-picker"
          />
          <input
            type="text"
            bind:value={shapeColor}
            class="color-text"
            placeholder="#4E79A7"
          />
        </div>
      </div>

      <div class="property-group">
        <label for="tc-id">TC ID</label>
        <input
          id="tc-id"
          type="text"
          bind:value={tcId}
          placeholder="e.g., TC-12345"
          class="property-input"
        />
      </div>

      <div class="property-group">
        <label for="combo-assembly">Combo Assembly</label>
        <input
          id="combo-assembly"
          type="text"
          bind:value={comboAssembly}
          placeholder="e.g., Main Assembly"
          class="property-input"
        />
      </div>

      <!-- Absolute Center Position -->
      <div class="property-group">
        <label>Absolute Center Position (mm)</label>
        <div class="coordinate-inputs">
          <div class="coordinate-input">
            <label for="center-x">X (mm)</label>
            <input
              id="center-x"
              type="number"
              bind:value={absoluteCenterX}
              class="property-input"
              step={gridSize}
              min="0"
              max="1000"
            />
          </div>
          <div class="coordinate-input">
            <label for="center-y">Y (mm)</label>
            <input
              id="center-y"
              type="number"
              bind:value={absoluteCenterY}
              class="property-input"
              step={gridSize}
              min="0"
              max="1000"
            />
          </div>
        </div>
        <div class="coordinate-note">
          <span>Grid snapping: {gridSize}mm increments</span>
        </div>
      </div>

      <!-- Shape Info -->
      {#if currentVertices.length > 0}
        <div class="property-group">
          <label>Shape Info</label>
          <div class="shape-info">
            <div class="info-item">
              <span>Vertices:</span>
              <span>{currentVertices.length}</span>
            </div>
            {#if shapeComplete}
              <div class="info-item">
                <span>Status:</span>
                <span class="status-badge complete">Complete</span>
              </div>
            {:else if isDrawing}
              <div class="info-item">
                <span>Status:</span>
                <span class="status-badge drawing">Drawing</span>
              </div>
            {/if}
          </div>
        </div>
      {/if}

      <!-- Actions -->
      <div class="actions">
        <button
          class="btn-primary"
          on:click={copyShapeToClipboard}
          disabled={!shapeComplete}
        >
          Copy Shape to Clipboard
        </button>

        <button
          class="btn-secondary"
          on:click={resetShape}
          disabled={!isDrawing && !shapeComplete}
        >
          Clear Shape
        </button>
      </div>

      <!-- Instructions -->
      <div class="instructions">
        <h3>Instructions</h3>
        <ul>
          <li>
            Click on the canvas to add vertices (auto-snaps to {gridSize}mm
            grid)
          </li>
          <li>Use "Finish Shape" to close the polygon</li>
          <li>Canvas represents 1000mm x 1000mm area</li>
          <li>Set absolute center position for placement in larger system</li>
          <li>Fill in properties and copy to clipboard when ready</li>
        </ul>
      </div>
    </div>
  </aside>
</div>

<style>
  .playground-container {
    display: flex;
    width: 100%;
    height: 100%;
  }

  .drawing-area {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-width: 0;
  }

  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 1.5rem;
    background: white;
    border-bottom: 1px solid #e2e8f0;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    z-index: 10;
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 2rem;
  }

  h1 {
    color: #1f2937;
    font-size: 1.5rem;
    font-weight: 700;
    margin: 0;
  }

  .drawing-status {
    font-size: 0.875rem;
    font-weight: 500;
  }

  .status-edge-select {
    color: #c026d3;
  }

  .status-drawing {
    color: #3b82f6;
  }

  .status-complete {
    color: #10b981;
  }

  .status-ready {
    color: #6b7280;
  }

  .hover-coords {
    color: #f59e0b;
    font-family: monospace;
    margin-left: 1rem;
  }

  .header-controls {
    display: flex;
    align-items: center;
    gap: 1.5rem;
  }

  .grid-controls {
    display: flex;
    gap: 1rem;
    padding-right: 1.5rem;
    border-right: 1px solid #e5e7eb;
  }

  .shape-controls {
    display: flex;
    gap: 0.75rem;
  }

  .control-toggle {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
    font-size: 0.875rem;
    font-weight: 500;
    color: #374151;
  }

  .svg-container {
    flex: 1;
    overflow: hidden;
    position: relative;
    cursor: crosshair;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .drawing-svg {
    display: block;
    max-width: 100%;
    max-height: 100%;
    background: white;
    border: 1px solid #e2e8f0;
    aspect-ratio: 1 / 1; /* Force square aspect ratio */
  }

  .properties-panel {
    width: 320px;
    background: white;
    border-left: 1px solid #e2e8f0;
    display: flex;
    flex-direction: column;
    box-shadow: -2px 0 8px rgba(0, 0, 0, 0.1);
  }

  .panel-header {
    padding: 1rem 1.5rem;
    border-bottom: 1px solid #e2e8f0;
    background: #f8fafc;
  }

  .panel-header h2 {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 600;
    color: #1f2937;
  }

  .panel-content {
    flex: 1;
    padding: 1.5rem;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  .property-group {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .property-group label {
    font-size: 0.875rem;
    font-weight: 600;
    color: #374151;
  }

  .property-input {
    padding: 0.5rem 0.75rem;
    border: 1px solid #d1d5db;
    border-radius: 0.375rem;
    font-size: 0.875rem;
    background: white;
    color: #374151;
  }

  .property-input:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  }

  .color-input-group {
    display: flex;
    gap: 0.5rem;
  }

  .color-picker {
    width: 3rem;
    height: 2.5rem;
    border: 1px solid #d1d5db;
    border-radius: 0.375rem;
    cursor: pointer;
  }

  .color-text {
    flex: 1;
    padding: 0.5rem 0.75rem;
    border: 1px solid #d1d5db;
    border-radius: 0.375rem;
    font-size: 0.875rem;
    font-family: monospace;
  }

  .coordinate-inputs {
    display: flex;
    gap: 0.75rem;
  }

  .coordinate-input {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .coordinate-input label {
    font-size: 0.75rem;
    font-weight: 500;
    color: #6b7280;
  }

  .coordinate-note {
    margin-top: 0.5rem;
    font-size: 0.75rem;
    color: #6b7280;
    font-style: italic;
  }

  .shape-info {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .info-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.875rem;
  }

  .info-item span:first-child {
    color: #6b7280;
  }

  .info-item span:last-child {
    font-weight: 500;
    color: #1f2937;
  }

  .status-badge {
    padding: 0.125rem 0.5rem;
    border-radius: 0.25rem;
    font-size: 0.75rem;
    font-weight: 500;
  }

  .status-badge.complete {
    background: #d1fae5;
    color: #065f46;
  }

  .status-badge.drawing {
    background: #dbeafe;
    color: #1e40af;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin-top: auto;
    padding-top: 1.5rem;
    border-top: 1px solid #e5e7eb;
  }

  .btn-primary {
    padding: 0.75rem 1rem;
    background: #3b82f6;
    color: white;
    border: none;
    border-radius: 0.375rem;
    cursor: pointer;
    font-size: 0.875rem;
    font-weight: 500;
    transition: background-color 0.2s;
  }

  .btn-primary:hover:not(:disabled) {
    background: #2563eb;
  }

  .btn-primary:disabled {
    background: #9ca3af;
    cursor: not-allowed;
  }

  .btn-secondary {
    padding: 0.5rem 1rem;
    background: #6b7280;
    color: white;
    border: none;
    border-radius: 0.375rem;
    cursor: pointer;
    font-size: 0.875rem;
    font-weight: 500;
    transition: background-color 0.2s;
  }

  .btn-secondary:hover:not(:disabled) {
    background: #4b5563;
  }

  .btn-secondary:disabled {
    background: #d1d5db;
    color: #9ca3af;
    cursor: not-allowed;
  }

  .instructions {
    padding: 1rem;
    background: #f8fafc;
    border-radius: 0.5rem;
    border: 1px solid #e2e8f0;
  }

  .instructions h3 {
    margin: 0 0 0.75rem 0;
    font-size: 0.875rem;
    font-weight: 600;
    color: #374151;
  }

  .instructions ul {
    margin: 0;
    padding-left: 1.25rem;
    font-size: 0.8125rem;
    color: #6b7280;
    line-height: 1.5;
  }

  .instructions li {
    margin-bottom: 0.25rem;
  }

  /* Vertex and label styling */
  .vertex {
    cursor: pointer;
  }

  .vertex-label,
  .origin-label,
  .center-label,
  .hover-label {
    font-size: 10px;
    font-weight: 500;
    pointer-events: none;
    font-family: monospace;
  }

  .hover-preview {
    pointer-events: none;
  }

  .completed-shape {
    cursor: pointer;
  }

  .clickable-edge {
    stroke: transparent;
    stroke-width: 15;
    cursor: pointer;
    transition: stroke 0.2s;
  }

  .clickable-edge:hover {
    stroke: rgba(192, 38, 211, 0.3);
  }

  .clickable-edge.selected {
    stroke: rgba(192, 38, 211, 0.5);
  }

  /* Checkbox styling to match viewer */
  input[type="checkbox"] {
    appearance: none;
    -webkit-appearance: none;
    width: 1rem;
    height: 1rem;
    border: 2px solid #1f2937;
    border-radius: 3px;
    background: white;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  input[type="checkbox"]:checked {
    background-color: #000000;
    border-color: #000000;
    background-image: url("data:image/svg+xml,%3csvg viewBox='0 0 16 16' fill='white' xmlns='http://www.w3.org/2000/svg'%3e%3cpath d='m13.854 3.646-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 9.586l6.646-6.647a.5.5 0 0 1 .708.707z'/%3e%3c/svg%3e");
    background-size: 12px 12px;
    background-position: center;
    background-repeat: no-repeat;
  }

  input[type="checkbox"]:hover {
    border-color: #374151;
  }

  input[type="checkbox"]:focus {
    outline: none;
    box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.1);
  }
</style>
