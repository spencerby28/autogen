<script lang="ts">
  import { createEventDispatcher, onMount, onDestroy } from "svelte";
  import type { ComponentOutput } from "$lib/types/definitions";
  import type {
    RunOutput,
    ViewType,
    PlacementMode,
    GridIntersection,
    UngeneratedPart,
    PlacedPart,
    PlacementSession,
    PartConnection,
  } from "$lib/types/viewer.types";
  import {
    groupComponentsByChannel,
    groupComponentsByProductGroup,
    extractGridIntersections,
    findNearestGridIntersection,
    isValidPlacementLocation,
  } from "$lib/utils/viewer-normalizers";
  import { generateColorMap } from "$lib/hardcoded/colors";
  import {
    getAnnotationForKey,
    calculateCentroid,
    getScaledFontSize,
    createSpatiallyClusteredAnnotations,
    type Annotation,
  } from "$lib/hardcoded/annotations";
  import { CUSTOM_SHAPES, type CustomShape } from "$lib/hardcoded/shapes";
  import { getPartById } from "$lib/hardcoded/parts-catalog";

  // Size constants for different point types (in mm, converted to same units as coordinates)
  const POINT_SIZES = {
    "Light Fixture Assembly": 28.575,
    light: 28.575,
    adjustable: 28.575,
    default: 20.0,
  } as const;

  // Props
  export let outputs: RunOutput[] = [];
  export let allOutputs: RunOutput[] = [];
  export let viewType: ViewType = "channel";
  export let runId: string | null = null;
  export let flipX: boolean = false;
  export let flipY: boolean = false;
  export let showGrid: boolean = true; // major grid (alphabetic)
  export let showSubgrid: boolean = true; // minor grid (numeric)

  // New placement props
  export let placementMode: PlacementMode = "view";
  export let selectedPart: UngeneratedPart | null = null;
  export let placementSession: PlacementSession | null = null;
  // Optional color overrides (key → hex) supplied from UI builder
  export let colorOverrides: Record<string, string> = {};

  // Legend interaction props
  export let hoveredTcId: string | null = null;
  export let selectedTcId: string | null = null;

  // Components from props
  $: components = outputs as ComponentOutput[];
  $: allComponents = allOutputs as ComponentOutput[];
  $: viewMode = viewType;

  // Event dispatcher
  const dispatch = createEventDispatcher<{
    itemHover: { item: ComponentOutput; x: number; y: number };
    itemLeave: void;
    partPlaced: { part: PlacedPart; position: { x: number; y: number } };
    gridIntersectionClick: { intersection: GridIntersection };
    placementModeChange: { mode: PlacementMode };
    sessionUpdate: { session: PlacementSession };
  }>();

  // Ensure any visible tooltip is dismissed when switching out of view/place modes
  $: {
    if (placementMode === "route") {
      // notify parent to hide tooltip if open
      dispatch("itemLeave");
    }
  }

  // State
  let svgElement: SVGSVGElement;
  let viewBox = { x: 0, y: 0, width: 1000, height: 1000 };
  let colorMap: { [key: string]: string } = {};
  let groupedComponents: { [key: string]: ComponentOutput[] } = {};
  let annotations: Array<{
    key: string;
    annotation: Annotation;
    centroid: { x: number; y: number };
    clusterIndex: number;
  }> = [];

  // Zoom limit state
  let geometryBounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } | null = null;
  let subgridSpacing: number = 100; // Default spacing, will be calculated from actual grid

  // Placement state
  let gridIntersections: GridIntersection[] = [];
  let previewPlacement: { x: number; y: number; part: UngeneratedPart } | null =
    null;
  let mousePosition: { x: number; y: number } | null = null;
  let snapIndicator: { x: number; y: number } | null = null;

  // Zoom scale (defaults to 1)
  $: zoomScale = placementSession?.scaleFactor ?? 1;

  // Editing state
  let editingPlacedPartId: string | null = null;
  let editingMenuPos: { x: number; y: number } | null = null;

  // Orientation state for preview / placement
  let previewRotation = 0; // degrees
  let previewFlipX = false;
  let previewFlipY = false;

  // Tube drawing state
  let tubeDraftStart: { x: number; y: number } | null = null;
  let tubePreviewEnd: { x: number; y: number } | null = null;
  let tubeSnapTarget: { x: number; y: number } | null = null;

  let calculatedForRunId: string | null = null;
  let calculatedForFlipX: boolean | null = null;
  let calculatedForFlipY: boolean | null = null;

  let isPanning = false;
  let lastPanPoint = { x: 0, y: 0 };
  let panButton: number | null = null; // which mouse button initiated pan

  // Separate components by geometry type for rendering
  $: gridLines = allComponents.filter(
    (c) => c.properties?.type === "grid" || c.properties?.type === "subgrid"
  );
  $: polygonComponents = components.filter(
    (c) => c.geometry.type === "polygon"
  );
  $: pointComponents = components.filter((c) => c.geometry.type === "point");

  // Extract grid intersections when outputs change
  $: {
    if (allComponents && allComponents.length > 0) {
      gridIntersections = extractGridIntersections(allComponents);

      // Calculate subgrid spacing from minor grid intersections
      if (gridIntersections.length > 0) {
        const minorIntersections = gridIntersections.filter(
          (i) => i.gridType === "minor"
        );
        if (minorIntersections.length > 1) {
          // Calculate minimum spacing between minor grid intersections
          let minSpacing = Infinity;
          for (let i = 0; i < minorIntersections.length - 1; i++) {
            for (let j = i + 1; j < minorIntersections.length; j++) {
              const dx = Math.abs(
                minorIntersections[i].position.x -
                  minorIntersections[j].position.x
              );
              const dy = Math.abs(
                minorIntersections[i].position.y -
                  minorIntersections[j].position.y
              );

              // Only consider horizontal or vertical spacing (not diagonal)
              if ((dx > 0 && dy < 1) || (dy > 0 && dx < 1)) {
                const spacing = Math.max(dx, dy);
                if (spacing > 0 && spacing < minSpacing) {
                  minSpacing = spacing;
                }
              }
            }
          }

          if (minSpacing !== Infinity && minSpacing > 0) {
            subgridSpacing = minSpacing;
          }
        }
      }
    }
  }

  // Find the nearest grid intersection point for snapping
  function findSnapPoint(
    mousePos: { x: number; y: number },
    snapToMinor: boolean,
    ignoreOccupied: boolean = false
  ): { x: number; y: number } | null {
    const allowedTypes = snapToMinor ? ["major", "minor"] : ["major"];
    const validIntersections = gridIntersections.filter((intersection) => {
      if (!allowedTypes.includes(intersection.gridType)) return false;
      if (!ignoreOccupied && intersection.isOccupied) return false;
      return true;
    });

    if (validIntersections.length === 0) return null;

    let nearest = validIntersections[0];
    let minDistance =
      Math.pow(mousePos.x - nearest.position.x, 2) +
      Math.pow(mousePos.y - nearest.position.y, 2);

    for (let i = 1; i < validIntersections.length; i++) {
      const intersection = validIntersections[i];
      const distance =
        Math.pow(mousePos.x - intersection.position.x, 2) +
        Math.pow(mousePos.y - intersection.position.y, 2);
      if (distance < minDistance) {
        minDistance = distance;
        nearest = intersection;
      }
    }

    return nearest.position;
  }

  function getPolygonPoints(component: ComponentOutput): string {
    if (
      component.geometry.type === "polygon" &&
      component.geometry.coordinates[0]
    ) {
      return transformPolygonPoints(component.geometry.coordinates[0]);
    }
    return "";
  }

  function getPointSize(component: ComponentOutput): number {
    if (component.geometry.type !== "point") return POINT_SIZES.default;

    // Special case: joist holes
    if (component.properties?.type === "joistHole") {
      return 107.5; // 215 mm diameter represented as radius in coordinate units
    }

    // Check various properties to determine size
    const productGroupName =
      component.properties?.productGroup?.filename ||
      component.properties?.productGroup?.name ||
      "";
    const componentType = component.properties?.type || "";

    // Look for light fixture indicators
    if (
      productGroupName.toLowerCase().includes("light") ||
      componentType === "adjustable"
    ) {
      return POINT_SIZES["Light Fixture Assembly"];
    }

    return POINT_SIZES.default;
  }

  // Coordinate transformation functions
  function transformCoordinate(x: number, y: number): [number, number] {
    return [flipX ? -x : x, flipY ? -y : y];
  }

  function transformPolygonPoints(coordinates: number[][]): string {
    return coordinates
      .map((coord) => {
        const [transformedX, transformedY] = transformCoordinate(
          coord[0],
          coord[1]
        );
        return `${transformedX},${transformedY}`;
      })
      .join(" ");
  }

  // Resolve fill colour for a component based on overrides
  function getComponentFill(
    groupKey: string,
    component: ComponentOutput
  ): string {
    const pgKey = component.properties?.productGroupKey;
    const comboKey = component.properties?.comboAssembly;

    // Highest precedence: product group override
    if (pgKey && colorOverrides[pgKey]) {
      return colorOverrides[pgKey];
    }
    // Second precedence: combo assembly override
    if (comboKey && colorOverrides[comboKey]) {
      return colorOverrides[comboKey];
    }
    // Fallback to the auto-generated color for the group
    return colorMap[groupKey] || "#cccccc";
  }

  // Helper functions for legend interaction effects
  function getComponentTcId(component: ComponentOutput): string | null {
    return component.properties?.productGroup?.itemRevision || null;
  }

  function getComponentComboKey(component: ComponentOutput): string | null {
    return component.properties?.comboAssembly || null;
  }

  function isComponentHovered(component: ComponentOutput): boolean {
    if (!hoveredTcId) return false;
    // Check both TC ID and combo assembly key
    return (
      getComponentTcId(component) === hoveredTcId ||
      getComponentComboKey(component) === hoveredTcId
    );
  }

  function isComponentSelected(component: ComponentOutput): boolean {
    if (!selectedTcId) return false;
    // Check both TC ID and combo assembly key
    return (
      getComponentTcId(component) === selectedTcId ||
      getComponentComboKey(component) === selectedTcId
    );
  }

  function getComponentOpacity(component: ComponentOutput): number {
    if (selectedTcId && !isComponentSelected(component)) {
      return 0.3; // Dim non-selected when something is selected
    }
    if (hoveredTcId && !isComponentHovered(component)) {
      return 0.5; // Dim non-hovered when something is hovered
    }
    return 0.7; // Default opacity
  }

  function getComponentStroke(component: ComponentOutput): string {
    if (isComponentSelected(component)) {
      return "#10b981"; // Green emboss for selected
    }
    if (isComponentHovered(component)) {
      return "#3b82f6"; // Blue highlight for hovered
    }
    return "#111827"; // Default stroke
  }

  function getComponentStrokeWidth(component: ComponentOutput): string {
    if (isComponentSelected(component)) {
      return "3"; // Thick emboss for selected
    }
    if (isComponentHovered(component)) {
      return "2"; // Medium highlight for hovered
    }
    return "0.5"; // Default stroke width
  }

  // Generate a translated polygon point string for a predefined custom shape
  function getCustomShapePoints(
    shapeId: string,
    placement: { x: number; y: number },
    rotationDeg: number = 0,
    flipX: boolean = false,
    flipY: boolean = false
  ): string {
    const shape: CustomShape | undefined = (
      CUSTOM_SHAPES as Record<string, CustomShape>
    )[shapeId];
    if (!shape) return "";

    // Precompute trigonometry for rotation (90º increments but keep generic)
    const rad = (rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const center = shape.properties.absoluteCenterPosition;

    return shape.geometry.coordinates[0]
      .map(([origX, origY]) => {
        // Translate to local coordinates and apply zoom scale
        let x = (origX - center.x) * zoomScale;
        let y = (origY - center.y) * zoomScale;

        // Apply flips
        if (flipX) x = -x;
        if (flipY) y = -y;

        // Apply rotation
        const rx = x * cos - y * sin;
        const ry = x * sin + y * cos;

        // Translate back to placement center
        const finalX = rx + placement.x;
        const finalY = ry + placement.y;

        // Apply global viewer flips
        const [tx, ty] = transformCoordinate(finalX, finalY);
        return `${tx},${ty}`;
      })
      .join(" ");
  }

  function handleMouseOverEvent(
    event: MouseEvent | FocusEvent,
    item: ComponentOutput
  ) {
    if (!svgElement) return;
    if (placementMode === "route") return; // suppress tooltips when drawing tubes
    const rect = svgElement.getBoundingClientRect();

    // Handle both mouse and focus events
    const clientX =
      "clientX" in event ? event.clientX : rect.left + rect.width / 2;
    const clientY =
      "clientY" in event ? event.clientY : rect.top + rect.height / 2;

    dispatch("itemHover", {
      item,
      x: clientX - rect.left,
      y: clientY - rect.top,
    });
  }

  function handleMouseLeave() {
    if (placementMode !== "route") dispatch("itemLeave");
  }

  // Placement mode event handlers
  function handleSvgClick(event: MouseEvent) {
    if (placementMode === "view") return;

    if (placementMode === "route") {
      const svgPoint = getSvgPoint(event);
      const snapToMinor =
        placementSession?.snapToMinor || false || event.shiftKey;
      const snapPoint = findSnapPoint(svgPoint, snapToMinor, true);
      if (!snapPoint) return;

      if (!tubeDraftStart) {
        tubeDraftStart = snapPoint;
        tubePreviewEnd = snapPoint;
      } else {
        finalizeTube(snapPoint);
      }
      return;
    }

    // Allow placing on top of existing geometry components so that points can
    // be placed directly over core shapes/product-group objects.
    if (placementMode === "place" && selectedPart) {
      if (previewPlacement) {
        handlePartPlacement({ x: previewPlacement.x, y: previewPlacement.y });
      } else {
        const svgPoint = getSvgPoint(event);
        handlePartPlacement(svgPoint);
      }
    }
  }

  // ---------- Tube helpers ----------

  /**
   * Simple function to find which part (if any) is at the given position
   */
  function findPartAtPosition(
    position: { x: number; y: number },
    placedParts: PlacedPart[]
  ): PlacedPart | null {
    return (
      placedParts.find(
        (part) =>
          part.position.x === position.x && part.position.y === position.y
      ) || null
    );
  }

  /**
   * Determine which face of a part the tube is connecting to based on tube direction
   * and accounting for part rotation
   */
  function getConnectedFace(
    part: PlacedPart,
    tubeDirection: { x: number; y: number }
  ): string {
    // Normalize the tube direction to get the primary axis
    const isHorizontal = Math.abs(tubeDirection.x) > Math.abs(tubeDirection.y);

    let worldFace: string;
    if (isHorizontal) {
      // Tube is horizontal - connecting to left or right face in world coordinates
      worldFace = tubeDirection.x > 0 ? "left" : "right";
    } else {
      // Tube is vertical - connecting to top or bottom face in world coordinates
      worldFace = tubeDirection.y > 0 ? "top" : "bottom";
    }

    // Now rotate the face based on the part's rotation
    // The face names should be relative to the part's local coordinate system
    const rotationSteps = (part.rotation / 90) % 4;
    const faces = ["top", "right", "bottom", "left"];

    // Find the index of the world face
    const worldFaceIndex = faces.indexOf(worldFace);

    // Rotate clockwise by the number of 90-degree steps
    // Note: We rotate counter-clockwise because we want the local face name
    const localFaceIndex = (worldFaceIndex - rotationSteps + 4) % 4;

    const localFace = faces[localFaceIndex];

    console.log(
      `🔄 Face calculation: tube direction ${JSON.stringify(tubeDirection)} → world face "${worldFace}" → part rotation ${part.rotation}° → local face "${localFace}"`
    );

    return localFace;
  }

  function finalizeTube(endPoint: { x: number; y: number }) {
    if (!placementSession || !tubeDraftStart) return;

    // Ensure tube is vertical or horizontal: lock endPoint accordingly
    let finalEnd = { ...endPoint };
    if (
      Math.abs(endPoint.x - tubeDraftStart.x) <
      Math.abs(endPoint.y - tubeDraftStart.y)
    ) {
      finalEnd.x = tubeDraftStart.x; // vertical
    } else {
      finalEnd.y = tubeDraftStart.y; // horizontal
    }

    // Simple connection detection: check if either endpoint is at a part position
    const startPart = findPartAtPosition(
      tubeDraftStart,
      placementSession.placedParts
    );
    const endPart = findPartAtPosition(finalEnd, placementSession.placedParts);

    // Calculate tube direction for face detection
    const tubeDirection = {
      x: finalEnd.x - tubeDraftStart.x,
      y: finalEnd.y - tubeDraftStart.y,
    };

    console.log("🔗 Connection check:", {
      startPos: tubeDraftStart,
      endPos: finalEnd,
      startPart: startPart?.id,
      endPart: endPart?.id,
      tubeDirection,
    });

    let startConnection = null;
    let endConnection = null;

    if (startPart) {
      const face = getConnectedFace(startPart, {
        x: -tubeDirection.x,
        y: -tubeDirection.y,
      });
      startConnection = { partId: startPart.id, face };
      console.log("✅ Start connection:", startConnection);
    }

    if (endPart) {
      const face = getConnectedFace(endPart, tubeDirection);
      endConnection = { partId: endPart.id, face };
      console.log("✅ End connection:", endConnection);
    }

    const newTube = {
      id: `tube-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      start: tubeDraftStart,
      end: finalEnd,
      createdAt: new Date(),
      startConnectedTo: startConnection
        ? {
            partId: startConnection.partId,
            connectionPointId: startConnection.face,
          }
        : undefined,
      endConnectedTo: endConnection
        ? {
            partId: endConnection.partId,
            connectionPointId: endConnection.face,
          }
        : undefined,
    };

    updateSession((sess) => {
      const updatedParts = [...sess.placedParts];

      // Create PartConnection objects if we have connections
      if (startConnection && endConnection) {
        const connectionId = `conn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

        // Create the connection from start part to end part
        const partConnection: PartConnection = {
          id: connectionId,
          fromPartId: startConnection.partId,
          fromConnectionPointId: startConnection.face,
          toPartId: endConnection.partId,
          toConnectionPointId: endConnection.face,
          routePath: [
            {
              x: tubeDraftStart!.x,
              y: tubeDraftStart!.y,
              snapType: "grid-major",
            },
            { x: finalEnd.x, y: finalEnd.y, snapType: "grid-major" },
          ],
          isValid: true,
        };

        // Add connection to the start part
        const startPartIndex = updatedParts.findIndex(
          (p) => p.id === startConnection.partId
        );
        if (startPartIndex !== -1) {
          updatedParts[startPartIndex] = {
            ...updatedParts[startPartIndex],
            connections: [
              ...updatedParts[startPartIndex].connections,
              partConnection,
            ],
          };
        }

        // Add the reverse connection to the end part
        const reverseConnection: PartConnection = {
          id: `${connectionId}-reverse`,
          fromPartId: endConnection.partId,
          fromConnectionPointId: endConnection.face,
          toPartId: startConnection.partId,
          toConnectionPointId: startConnection.face,
          routePath: [
            { x: finalEnd.x, y: finalEnd.y, snapType: "grid-major" },
            {
              x: tubeDraftStart!.x,
              y: tubeDraftStart!.y,
              snapType: "grid-major",
            },
          ],
          isValid: true,
        };

        const endPartIndex = updatedParts.findIndex(
          (p) => p.id === endConnection.partId
        );
        if (endPartIndex !== -1) {
          updatedParts[endPartIndex] = {
            ...updatedParts[endPartIndex],
            connections: [
              ...updatedParts[endPartIndex].connections,
              reverseConnection,
            ],
          };
        }

        console.log("🎯 Created connections for both parts");
      }

      return {
        ...sess,
        placedParts: updatedParts,
        placedTubes: [...(sess.placedTubes ?? []), newTube],
        tubeDraft: undefined,
      };
    });

    // Reset tube state
    tubeDraftStart = null;
    tubePreviewEnd = null;
    tubeSnapTarget = null;
  }

  function handleTubeRightClick(event: MouseEvent, tubeId: string) {
    event.preventDefault();
    event.stopPropagation();

    updateSession((sess) => ({
      ...sess,
      placedTubes: (sess.placedTubes ?? []).filter((t) => t.id !== tubeId),
    }));
  }

  // Placed-part click → open editing menu
  function handlePlacedPartClick(event: MouseEvent, placedPart: PlacedPart) {
    if (editingPlacedPartId === placedPart.id) {
      // toggle off
      editingPlacedPartId = null;
      editingMenuPos = null;
      return;
    }

    editingPlacedPartId = placedPart.id;
    if (svgElement) {
      const rect = svgElement.getBoundingClientRect();
      editingMenuPos = {
        x: event.clientX - rect.left + 8,
        y: event.clientY - rect.top - 8,
      };
    } else {
      editingMenuPos = { x: event.clientX + 8, y: event.clientY - 8 };
    }

    // Stop placement preview when editing
    previewPlacement = null;
    snapIndicator = null;
    event.stopPropagation();
  }

  // Helper to immutably update placementSession and dispatch
  function updateSession(
    mutator: (sess: PlacementSession) => PlacementSession
  ) {
    if (!placementSession) return;
    const newSession = mutator(placementSession);
    dispatch("sessionUpdate", { session: newSession });
  }

  function rotateEditingPart() {
    if (!editingPlacedPartId) return;
    updateSession((sess) => ({
      ...sess,
      placedParts: sess.placedParts.map((p) =>
        p.id === editingPlacedPartId
          ? { ...p, rotation: (p.rotation + 90) % 360 }
          : p
      ),
    }));
  }

  function flipEditingPartX() {
    if (!editingPlacedPartId) return;
    updateSession((sess) => ({
      ...sess,
      placedParts: sess.placedParts.map((p) =>
        p.id === editingPlacedPartId ? { ...p, flipX: !p.flipX } : p
      ),
    }));
  }

  function flipEditingPartY() {
    if (!editingPlacedPartId) return;
    updateSession((sess) => ({
      ...sess,
      placedParts: sess.placedParts.map((p) =>
        p.id === editingPlacedPartId ? { ...p, flipY: !p.flipY } : p
      ),
    }));
  }

  function deleteEditingPart() {
    if (!editingPlacedPartId) return;
    updateSession((sess) => ({
      ...sess,
      placedParts: sess.placedParts.filter((p) => p.id !== editingPlacedPartId),
    }));
    editingPlacedPartId = null;
  }

  // Handle part placement
  function handlePartPlacement(point: { x: number; y: number }) {
    if (!selectedPart || !svgElement || !placementSession) return;

    // Get snap mode from placement session
    const snapToMinor = placementSession.snapToMinor || false;
    const snapPoint = findSnapPoint(point, snapToMinor);

    if (snapPoint) {
      // Create placed part
      const placedPart: PlacedPart = {
        id: `placed-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        ungeneratedPartId: selectedPart.id,
        position: {
          x: snapPoint.x,
          y: snapPoint.y,
        },
        rotation: previewRotation,
        flipX: previewFlipX,
        flipY: previewFlipY,
        connections: [],
        placedAt: new Date(),
        isComplete: false,
      };

      // Mark intersection as occupied
      const intersection = gridIntersections.find(
        (i) =>
          Math.abs(i.position.x - snapPoint.x) < 0.1 &&
          Math.abs(i.position.y - snapPoint.y) < 0.1
      );
      if (intersection) {
        intersection.isOccupied = true;
      }

      // Dispatch placement event
      dispatch("partPlaced", {
        part: placedPart,
        position: snapPoint,
      });
    }
  }

  // Track parts count to detect when new parts are added
  let previousPartsCount = 0;

  // Reactive statement to check for retroactive connections when new parts are added
  $: if (placementSession?.placedParts) {
    const currentPartsCount = placementSession.placedParts.length;

    // If parts count increased, check the newest part for retroactive connections
    if (currentPartsCount > previousPartsCount && previousPartsCount > 0) {
      const newestPart = placementSession.placedParts[currentPartsCount - 1];
      console.log(
        `🆕 New part detected: ${newestPart.id}, checking retroactive connections`
      );
      checkRetroactiveConnections(newestPart);
    }

    previousPartsCount = currentPartsCount;
  }

  // Update mouse position during placement mode
  function handleSvgMouseMove(event: MouseEvent) {
    // Always track mouse position in placement modes
    if (placementMode !== "view") {
      mousePosition = getSvgPoint(event);

      // Always show snap indicator in placement mode
      if (placementSession) {
        const snapToMinor = placementSession.snapToMinor || false;
        const snapPoint = findSnapPoint(mousePosition, snapToMinor);
        snapIndicator = snapPoint;
      }
    }

    // Handle panning
    if (isPanning) {
      const dx = event.clientX - lastPanPoint.x;
      const dy = event.clientY - lastPanPoint.y;

      // Scale deltas by the ratio of viewBox to client dimensions
      const scaleX = viewBox.width / svgElement.clientWidth;
      const scaleY = viewBox.height / svgElement.clientHeight;

      viewBox = {
        ...viewBox,
        x: viewBox.x - dx * scaleX,
        y: viewBox.y - dy * scaleY,
      };
      lastPanPoint = { x: event.clientX, y: event.clientY };
    }

    // Handle placement preview
    if (placementMode === "place" && selectedPart) {
      const svgPoint = getSvgPoint(event);
      updatePlacementPreview(svgPoint);
    }

    // Tube preview
    if (placementMode === "route" && tubeDraftStart) {
      const svgPoint = getSvgPoint(event);
      const snapToMinor =
        placementSession?.snapToMinor || false || event.shiftKey;
      const snapPoint = findSnapPoint(svgPoint, snapToMinor, true);

      tubePreviewEnd = snapPoint || svgPoint;

      // Lock to horizontal or vertical
      if (tubePreviewEnd) {
        if (
          Math.abs(tubePreviewEnd.x - tubeDraftStart.x) <
          Math.abs(tubePreviewEnd.y - tubeDraftStart.y)
        ) {
          tubePreviewEnd.x = tubeDraftStart.x; // vertical
        } else {
          tubePreviewEnd.y = tubeDraftStart.y; // horizontal
        }
      }
    } else if (placementMode === "route") {
      // show indicator even when draft not started
      const svgPoint = getSvgPoint(event);
      const snapToMinor =
        placementSession?.snapToMinor || false || event.shiftKey;
      const snapPoint = findSnapPoint(svgPoint, snapToMinor, true);
      snapIndicator = snapPoint;
      tubeSnapTarget = null;
    }
  }

  function updatePlacementPreview(point: { x: number; y: number }) {
    if (!selectedPart || !placementSession) {
      previewPlacement = null;
      snapIndicator = null;
      return;
    }

    // Get snap mode from placement session (default to major grid)
    const snapToMinor = placementSession.snapToMinor || false;
    const snapPoint = findSnapPoint(point, snapToMinor);

    if (snapPoint) {
      previewPlacement = {
        x: snapPoint.x,
        y: snapPoint.y,
        part: selectedPart,
      };
      snapIndicator = snapPoint;
    } else {
      previewPlacement = null;
      snapIndicator = null;
    }
  }

  function getSvgPoint(event: MouseEvent): { x: number; y: number } {
    if (!svgElement) return { x: 0, y: 0 };

    // Let the browser map screen pixels → user-space
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svgElement.getScreenCTM()!.inverse()
    );

    // undo flips so we’re in the same space as stored grid-points
    return {
      x: flipX ? -pt.x : pt.x,
      y: flipY ? -pt.y : pt.y,
    };
  }

  function getPartSize(part: UngeneratedPart): number {
    // Convert part size to coordinate units (assuming mm to coordinate conversion)
    const baseSize = Math.max(
      part.geometry.baseSize.width,
      part.geometry.baseSize.height
    );
    return (baseSize / 10) * zoomScale; // apply UI zoom factor
  }

  // Clear mouse position when leaving SVG or switching modes
  function handleSvgMouseLeave() {
    mousePosition = null;
    previewPlacement = null;
    snapIndicator = null;
    previewRotation = 0;
    previewFlipX = false;
    previewFlipY = false;
    tubeDraftStart = null;
    tubePreviewEnd = null;
    tubeSnapTarget = null;
  }

  // Watch for placement mode changes to clear state
  $: if (placementMode === "view") {
    mousePosition = null;
    previewPlacement = null;
    snapIndicator = null;
    previewRotation = 0;
    previewFlipX = false;
    previewFlipY = false;
    tubeDraftStart = null;
    tubePreviewEnd = null;
    tubeSnapTarget = null;
  }

  // Keyboard handlers for orientation adjustments during placement preview
  function handleKeyDown(event: KeyboardEvent) {
    if (placementMode !== "place") return;

    switch (event.key) {
      case "r":
      case "R":
        previewRotation = (previewRotation + 90) % 360;
        break;
      case "f":
      case "F":
        previewFlipY = !previewFlipY;
        break;
      case "h":
      case "H":
        previewFlipX = !previewFlipX;
        break;
      case "t":
      case "T":
        dispatch("placementModeChange", {
          mode: placementMode === "route" ? "place" : "route",
        });
        break;
      case "v":
      case "V":
      case "Escape":
        dispatch("placementModeChange", { mode: "view" });
        break;
      default:
        return;
    }

    // Prevent default scrolling etc.
    event.preventDefault();
  }

  onMount(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  });

  // Calculate viewBox and color mapping reactively
  $: {
    if (
      allComponents &&
      allComponents.length > 0 &&
      (runId !== calculatedForRunId ||
        flipX !== calculatedForFlipX ||
        flipY !== calculatedForFlipY)
    ) {
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;

      for (const component of allComponents) {
        if (
          component.geometry.type === "polygon" &&
          component.geometry.coordinates[0]
        ) {
          for (const [x, y] of component.geometry.coordinates[0]) {
            const [transformedX, transformedY] = transformCoordinate(x, y);
            minX = Math.min(minX, transformedX);
            minY = Math.min(minY, transformedY);
            maxX = Math.max(maxX, transformedX);
            maxY = Math.max(maxY, transformedY);
          }
        } else if (component.geometry.type === "point") {
          const [x, y] = component.geometry.coordinates;
          const [transformedX, transformedY] = transformCoordinate(x, y);
          const pointSize = getPointSize(component);
          minX = Math.min(minX, transformedX - pointSize);
          minY = Math.min(minY, transformedY - pointSize);
          maxX = Math.max(maxX, transformedX + pointSize);
          maxY = Math.max(maxY, transformedY + pointSize);
        } else if (component.geometry.type === "line") {
          const [[x1, y1], [x2, y2]] = component.geometry.coordinates;
          const [transformedX1, transformedY1] = transformCoordinate(x1, y1);
          const [transformedX2, transformedY2] = transformCoordinate(x2, y2);
          minX = Math.min(minX, transformedX1, transformedX2);
          minY = Math.min(minY, transformedY1, transformedY2);
          maxX = Math.max(maxX, transformedX1, transformedX2);
          maxY = Math.max(maxY, transformedY1, transformedY2);
        }
      }

      if (minX !== Infinity) {
        const padding = 150;
        const width = maxX - minX + padding * 2;
        const height = maxY - minY + padding * 2;

        // Store geometry bounds for zoom limit calculations
        geometryBounds = { minX, minY, maxX, maxY };

        viewBox = {
          x: minX - padding,
          y: minY - padding,
          width: width,
          height: height,
        };
      }

      let allGroupedComponents: { [key: string]: ComponentOutput[] } = {};
      if (viewMode === "channel") {
        allGroupedComponents = groupComponentsByChannel(allComponents);
      } else {
        allGroupedComponents = groupComponentsByProductGroup(allComponents);
      }
      const allGroupKeys = Object.keys(allGroupedComponents);

      // Use hardcoded color mappings when available, with fallback to automatic assignment
      colorMap = generateColorMap(allGroupKeys, colorOverrides);

      calculatedForRunId = runId;
      calculatedForFlipX = flipX;
      calculatedForFlipY = flipY;
    }
  }

  // Reapply overrides whenever they change
  $: if (colorOverrides) {
    const allGroupKeys = Object.keys(
      viewMode === "channel"
        ? groupComponentsByChannel(allComponents)
        : groupComponentsByProductGroup(allComponents)
    );
    colorMap = generateColorMap(allGroupKeys, colorOverrides);
  }

  // Group components for rendering
  $: groupedPolygons =
    viewMode === "channel"
      ? groupComponentsByChannel(polygonComponents)
      : groupComponentsByProductGroup(polygonComponents);

  $: groupedPoints =
    viewMode === "channel"
      ? groupComponentsByChannel(pointComponents)
      : groupComponentsByProductGroup(pointComponents);

  // Calculate annotations for visible groups with spatial clustering
  $: {
    const groupsToCheck =
      viewMode === "channel"
        ? groupComponentsByChannel(components)
        : groupComponentsByProductGroup(components);

    const annotationType = viewMode === "channel" ? "auto" : "productGroup";

    // Use spatial clustering to create separate annotations for distinct zones
    annotations = createSpatiallyClusteredAnnotations(
      groupsToCheck,
      annotationType,
      1500 // Distance threshold for clustering - adjust as needed
    );
  }

  function canStartPan(button: number): boolean {
    // In placement mode, restrict pan to right mouse button (2)
    if (placementMode === "place") return button === 2;
    // Otherwise allow either left (0) or right (2)
    return button === 0 || button === 2;
  }

  function handleMouseDown(event: MouseEvent) {
    if (!canStartPan(event.button)) return;

    // Prevent default to avoid text selection or context menu
    if (event.button === 2) {
      event.preventDefault();
    }

    isPanning = true;
    panButton = event.button;
    lastPanPoint = { x: event.clientX, y: event.clientY };
  }

  function handleMouseUp(event: MouseEvent) {
    if (panButton !== null && event.button === panButton) {
      isPanning = false;
      panButton = null;
    }
  }

  function handleMouseMove(event: MouseEvent) {
    if (!isPanning) return;
    const dx = event.clientX - lastPanPoint.x;
    const dy = event.clientY - lastPanPoint.y;

    // Scale deltas by the ratio of viewBox to client dimensions
    const scaleX = viewBox.width / svgElement.clientWidth;
    const scaleY = viewBox.height / svgElement.clientHeight;

    viewBox = {
      ...viewBox,
      x: viewBox.x - dx * scaleX,
      y: viewBox.y - dy * scaleY,
    };
    lastPanPoint = { x: event.clientX, y: event.clientY };
  }

  function handleWheel(event: WheelEvent) {
    event.preventDefault();
    const { clientX, clientY, deltaY } = event;

    // Simple, effective solution: detect device type and adjust accordingly
    const absDeltaY = Math.abs(deltaY);

    // Mouse wheels typically send large delta values (100-300)
    // Trackpads send smaller values (1-50) but more frequently
    const isMouseWheel = absDeltaY > 80;

    // Adjust zoom factor based on input device
    let zoomFactor;
    if (isMouseWheel) {
      // Mouse wheel: use standard zoom factor
      zoomFactor = 1.2;
    } else {
      // Trackpad: use much smaller zoom factor for smoother control
      zoomFactor = 1.05;
    }

    const scale = deltaY < 0 ? 1 / zoomFactor : zoomFactor;

    // Calculate dynamic zoom limits based on geometry and subgrid
    let minScale = 0.01; // fallback minimum
    let maxScale = 100; // fallback maximum

    if (svgElement && geometryBounds) {
      const viewportWidth = svgElement.clientWidth;
      const viewportHeight = svgElement.clientHeight;

      // Max zoom out: fit entire geometry in view (no padding)
      const geometryWidth = geometryBounds.maxX - geometryBounds.minX;
      const geometryHeight = geometryBounds.maxY - geometryBounds.minY;
      const scaleToFitWidth = geometryWidth / viewportWidth;
      const scaleToFitHeight = geometryHeight / viewportHeight;
      maxScale = Math.max(scaleToFitWidth, scaleToFitHeight); // Exact fit, no padding

      // Min zoom in: one subgrid box fills the view
      const minDimension = Math.min(viewportWidth, viewportHeight);
      minScale = subgridSpacing / minDimension;
    }

    const currentScale = viewBox.width / svgElement.clientWidth;
    const newScale = Math.max(
      minScale,
      Math.min(maxScale, currentScale * scale)
    );

    if (newScale !== currentScale) {
      const svgPoint = new DOMPoint(clientX, clientY);
      const transformedPoint = svgPoint.matrixTransform(
        svgElement.getScreenCTM()?.inverse()
      );

      const scaleRatio = newScale / currentScale;

      viewBox = {
        x: transformedPoint.x - (transformedPoint.x - viewBox.x) * scaleRatio,
        y: transformedPoint.y - (transformedPoint.y - viewBox.y) * scaleRatio,
        width: viewBox.width * scaleRatio,
        height: viewBox.height * scaleRatio,
      };
    }
  }

  /**
   * When a part is placed, check if it lands on any existing tube endpoints
   * and create retroactive connections
   */
  function checkRetroactiveConnections(newPart: PlacedPart) {
    if (!placementSession) return;

    const updatedTubes = [...(placementSession.placedTubes || [])];
    const updatedParts = [...placementSession.placedParts];
    let hasChanges = false;

    // Find the new part in the parts array
    const newPartIndex = updatedParts.findIndex((p) => p.id === newPart.id);
    if (newPartIndex === -1) return;

    console.log(
      `🔍 Checking retroactive connections for part ${newPart.id} at (${newPart.position.x}, ${newPart.position.y})`
    );

    // Check each tube for endpoints that match the new part's position
    for (let i = 0; i < updatedTubes.length; i++) {
      const tube = updatedTubes[i];
      let tubeNeedsUpdate = false;

      // Check if tube start matches new part position
      if (
        tube.start.x === newPart.position.x &&
        tube.start.y === newPart.position.y &&
        !tube.startConnectedTo
      ) {
        const tubeDirection = {
          x: tube.end.x - tube.start.x,
          y: tube.end.y - tube.start.y,
        };
        const face = getConnectedFace(newPart, {
          x: -tubeDirection.x,
          y: -tubeDirection.y,
        });

        updatedTubes[i] = {
          ...tube,
          startConnectedTo: {
            partId: newPart.id,
            connectionPointId: face,
          },
        };
        tubeNeedsUpdate = true;
        hasChanges = true;

        console.log(
          `✅ Connected tube start to part ${newPart.id} face "${face}"`
        );
      }

      // Check if tube end matches new part position
      if (
        tube.end.x === newPart.position.x &&
        tube.end.y === newPart.position.y &&
        !tube.endConnectedTo
      ) {
        const tubeDirection = {
          x: tube.end.x - tube.start.x,
          y: tube.end.y - tube.start.y,
        };
        const face = getConnectedFace(newPart, tubeDirection);

        updatedTubes[i] = {
          ...updatedTubes[i],
          endConnectedTo: {
            partId: newPart.id,
            connectionPointId: face,
          },
        };
        tubeNeedsUpdate = true;
        hasChanges = true;

        console.log(
          `✅ Connected tube end to part ${newPart.id} face "${face}"`
        );
      }

      // If this tube now has connections to other parts, create PartConnection objects
      if (tubeNeedsUpdate) {
        const updatedTube = updatedTubes[i];

        if (updatedTube.startConnectedTo && updatedTube.endConnectedTo) {
          const connectionId = `conn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

          // Create forward connection
          const partConnection: PartConnection = {
            id: connectionId,
            fromPartId: updatedTube.startConnectedTo.partId,
            fromConnectionPointId:
              updatedTube.startConnectedTo.connectionPointId,
            toPartId: updatedTube.endConnectedTo.partId,
            toConnectionPointId: updatedTube.endConnectedTo.connectionPointId,
            routePath: [
              {
                x: updatedTube.start.x,
                y: updatedTube.start.y,
                snapType: "grid-major",
              },
              {
                x: updatedTube.end.x,
                y: updatedTube.end.y,
                snapType: "grid-major",
              },
            ],
            isValid: true,
          };

          // Create reverse connection
          const reverseConnection: PartConnection = {
            id: `${connectionId}-reverse`,
            fromPartId: updatedTube.endConnectedTo.partId,
            fromConnectionPointId: updatedTube.endConnectedTo.connectionPointId,
            toPartId: updatedTube.startConnectedTo.partId,
            toConnectionPointId: updatedTube.startConnectedTo.connectionPointId,
            routePath: [
              {
                x: updatedTube.end.x,
                y: updatedTube.end.y,
                snapType: "grid-major",
              },
              {
                x: updatedTube.start.x,
                y: updatedTube.start.y,
                snapType: "grid-major",
              },
            ],
            isValid: true,
          };

          // Add connections to both parts
          const startPartIndex = updatedParts.findIndex(
            (p) => p.id === updatedTube.startConnectedTo!.partId
          );
          const endPartIndex = updatedParts.findIndex(
            (p) => p.id === updatedTube.endConnectedTo!.partId
          );

          if (startPartIndex !== -1) {
            updatedParts[startPartIndex] = {
              ...updatedParts[startPartIndex],
              connections: [
                ...updatedParts[startPartIndex].connections,
                partConnection,
              ],
            };
          }

          if (endPartIndex !== -1) {
            updatedParts[endPartIndex] = {
              ...updatedParts[endPartIndex],
              connections: [
                ...updatedParts[endPartIndex].connections,
                reverseConnection,
              ],
            };
          }

          console.log(
            `🎯 Created bidirectional PartConnection for tube ${updatedTube.id}`
          );
        }
      }
    }

    // Update the session if there were changes
    if (hasChanges) {
      dispatch("sessionUpdate", {
        session: {
          ...placementSession,
          placedTubes: updatedTubes,
          placedParts: updatedParts,
        },
      });
      console.log(`🔄 Updated session with retroactive connections`);
    }
  }
</script>

{#if components}
  <div
    class="visualization-wrapper"
    class:placement-mode={placementMode !== "view"}
    class:placing={placementMode === "place"}
    class:routing={placementMode === "route"}
  >
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <svg
      bind:this={svgElement}
      width="100%"
      height="100%"
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
      class="main-svg"
      on:mousedown={handleMouseDown}
      on:mouseup={handleMouseUp}
      on:mouseleave={handleSvgMouseLeave}
      on:mousemove={handleSvgMouseMove}
      on:wheel={handleWheel}
      on:click={handleSvgClick}
      on:contextmenu={(e) => e.preventDefault()}
    >
      {#if gridLines.length}
        <g class="grid-lines">
          {#each gridLines as gridItem}
            {@const isMajor = gridItem.properties?.type === "grid"}
            {@const isMinor = gridItem.properties?.type === "subgrid"}
            {#if (isMajor && showGrid) || (isMinor && showSubgrid)}
              {#if gridItem.geometry.type === "line"}
                {@const [[x1, y1], [x2, y2]] = gridItem.geometry.coordinates}
                {@const [tx1, ty1] = transformCoordinate(x1, y1)}
                {@const [tx2, ty2] = transformCoordinate(x2, y2)}
                <line
                  x1={tx1}
                  y1={ty1}
                  x2={tx2}
                  y2={ty2}
                  stroke={isMajor ? "#888888" : "#cccccc"}
                  stroke-width={isMajor ? "1.5" : "0.5"}
                />
              {:else if gridItem.geometry.type === "polygon" && gridItem.geometry.coordinates[0]}
                {#each gridItem.geometry.coordinates[0].slice(0, -1) as point, i}
                  {#if i < gridItem.geometry.coordinates[0].length - 1}
                    {@const [x1, y1] = transformCoordinate(point[0], point[1])}
                    {@const [x2, y2] = transformCoordinate(
                      gridItem.geometry.coordinates[0][i + 1][0],
                      gridItem.geometry.coordinates[0][i + 1][1]
                    )}
                    <line
                      {x1}
                      {y1}
                      {x2}
                      {y2}
                      stroke={isMajor ? "#888888" : "#cccccc"}
                      stroke-width={isMajor ? "1.5" : "0.5"}
                    />
                  {/if}
                {/each}
              {/if}
            {/if}
          {/each}
        </g>
      {/if}

      <!-- Render polygon components -->
      {#each Object.entries(groupedPolygons) as [groupName, groupComponents]}
        <g
          class="group polygon-group"
          fill={colorMap[groupName] || "#cccccc"}
          fill-opacity="0.7"
          stroke="#111827"
          stroke-width="0.5"
        >
          {#each groupComponents as component}
            <polygon
              points={getPolygonPoints(component)}
              class="component-polygon"
              fill={getComponentFill(groupName, component)}
              fill-opacity={getComponentOpacity(component)}
              stroke={getComponentStroke(component)}
              stroke-width={getComponentStrokeWidth(component)}
              on:mouseover={(e) => handleMouseOverEvent(e, component)}
              on:mouseleave={handleMouseLeave}
              on:focus={(e) => handleMouseOverEvent(e, component)}
              on:blur={handleMouseLeave}
              tabindex="0"
              role="button"
              aria-label={`Component: ${component.properties?.name || "Component"}`}
            />
          {/each}
        </g>
      {/each}

      <!-- Render point components -->
      {#each Object.entries(groupedPoints) as [groupName, groupComponents]}
        <g
          class="group point-group"
          fill={colorMap[groupName] || "#cccccc"}
          fill-opacity="0.8"
          stroke="#111827"
          stroke-width="1"
        >
          {#each groupComponents as component}
            {#if component.geometry.type === "point"}
              {@const [transformedX, transformedY] = transformCoordinate(
                component.geometry.coordinates[0],
                component.geometry.coordinates[1]
              )}
              <circle
                cx={transformedX}
                cy={transformedY}
                r={getPointSize(component)}
                class="component-point"
                fill={getComponentFill(groupName, component)}
                fill-opacity={getComponentOpacity(component)}
                stroke={getComponentStroke(component)}
                stroke-width={getComponentStrokeWidth(component)}
                on:mouseover={(e) => handleMouseOverEvent(e, component)}
                on:mouseleave={handleMouseLeave}
                on:focus={(e) => handleMouseOverEvent(e, component)}
                on:blur={handleMouseLeave}
                tabindex="0"
                role="button"
                aria-label={`Point Component: ${component.properties?.name || "Point"}`}
              />
            {/if}
          {/each}
        </g>
      {/each}

      <!-- Render annotations -->
      {#if annotations.length > 0 && svgElement}
        <g class="annotations-group">
          {#each annotations as { key, annotation, centroid, clusterIndex }}
            {@const [transformedX, transformedY] = transformCoordinate(
              centroid.x,
              centroid.y
            )}
            {@const scaledFontSize = getScaledFontSize(
              annotation.fontSize || 24,
              viewBox.width,
              svgElement.clientWidth || 1000
            )}
            <text
              x={transformedX}
              y={transformedY}
              font-size={scaledFontSize}
              font-family={annotation.fontFamily || "Berkeley Mono, monospace"}
              font-weight={annotation.fontWeight || "bold"}
              fill={annotation.color || "#1F2937"}
              text-anchor={annotation.textAnchor || "middle"}
              dominant-baseline={annotation.dominantBaseline || "central"}
              class="annotation-text"
              pointer-events="none"
            >
              {annotation.text}
            </text>
          {/each}
        </g>
      {/if}

      <!-- Render snap indicator when placing parts or routing tubes -->
      {#if (placementMode === "place" || placementMode === "route") && snapIndicator}
        {@const [snapX, snapY] = transformCoordinate(
          snapIndicator.x,
          snapIndicator.y
        )}
        <g class="snap-indicator">
          <circle
            cx={snapX}
            cy={snapY}
            r={10.5 * zoomScale}
            class="snap-indicator-circle"
            fill="#10b981"
            stroke="#059669"
            stroke-width="2"
          />
        </g>
      {/if}

      <!-- Render placement preview -->
      {#if previewPlacement && placementMode === "place"}
        {@const [previewX, previewY] = transformCoordinate(
          previewPlacement.x,
          previewPlacement.y
        )}
        <g class="placement-preview">
          <!-- Preview part based on its geometry type -->
          {#if previewPlacement.part.geometry.visualRepresentation === "circle"}
            <circle
              cx={previewX}
              cy={previewY}
              r={getPartSize(previewPlacement.part)}
              class="preview-part"
              fill="#10b981"
              fill-opacity="0.5"
              stroke="#10b981"
              stroke-width="2"
              stroke-dasharray="5,5"
            />
          {:else if previewPlacement.part.geometry.visualRepresentation === "custom" && previewPlacement.part.geometry.customShapeId}
            <polygon
              points={getCustomShapePoints(
                previewPlacement.part.geometry.customShapeId,
                { x: previewPlacement.x, y: previewPlacement.y },
                previewRotation,
                previewFlipX,
                previewFlipY
              )}
              class="preview-part"
              fill="#10b981"
              fill-opacity="0.5"
              stroke="#10b981"
              stroke-width="2"
              stroke-dasharray="5,5"
            />
          {:else if previewPlacement.part.geometry.visualRepresentation === "rectangle"}
            {@const partSize = getPartSize(previewPlacement.part)}
            <rect
              x={previewX - partSize / 2}
              y={previewY - partSize / 2}
              width={partSize}
              height={partSize}
              class="preview-part"
              fill="#10b981"
              fill-opacity="0.5"
              stroke="#10b981"
              stroke-width="2"
              stroke-dasharray="5,5"
            />
          {/if}

          <!-- Preview part label -->
          <text
            x={previewX}
            y={previewY - getPartSize(previewPlacement.part) - 10}
            font-size="12"
            font-family="Berkeley Mono, monospace"
            font-weight="bold"
            fill="#10b981"
            text-anchor="middle"
            class="preview-label"
            pointer-events="none"
          >
            {previewPlacement.part.name}
          </text>
        </g>
      {/if}

      <!-- Render placed tubes under components -->
      {#if placementSession?.placedTubes && placementSession.placedTubes.length > 0}
        <g class="placed-tubes">
          {#each placementSession.placedTubes as tube}
            {@const [sx, sy] = transformCoordinate(tube.start.x, tube.start.y)}
            {@const [ex, ey] = transformCoordinate(tube.end.x, tube.end.y)}
            <line
              x1={sx}
              y1={sy}
              x2={ex}
              y2={ey}
              stroke={tube.startConnectedTo && tube.endConnectedTo
                ? "#10b981"
                : "#ef4444"}
              stroke-width={36 * zoomScale}
              stroke-linecap="round"
              pointer-events="stroke"
              style="cursor:pointer;"
              on:contextmenu={(e) => handleTubeRightClick(e, tube.id)}
            />
          {/each}
        </g>
      {/if}

      <!-- Render placed parts if they exist in placementSession -->
      {#if placementSession?.placedParts && placementSession.placedParts.length > 0}
        <g class="placed-parts">
          {#each placementSession.placedParts as placedPart}
            {@const ungeneratedPart = getPartById(placedPart.ungeneratedPartId)}
            <!-- This should be looked up from a catalog -->
            {#if ungeneratedPart}
              {@const [placedX, placedY] = transformCoordinate(
                placedPart.position.x,
                placedPart.position.y
              )}
              <g
                class="placed-part {placedPart.isComplete
                  ? 'complete'
                  : 'incomplete'}"
                on:click={(e) =>
                  placementMode !== "route" &&
                  handlePlacedPartClick(e, placedPart)}
              >
                {#if ungeneratedPart.geometry.visualRepresentation === "circle"}
                  <circle
                    cx={placedX}
                    cy={placedY}
                    r={getPartSize(ungeneratedPart)}
                    class="placed-part-geometry"
                    fill={placedPart.isComplete ? "#10b981" : "#f59e0b"}
                    fill-opacity="0.8"
                    stroke="#1f2937"
                    stroke-width="1.5"
                  />
                {:else if ungeneratedPart.geometry.visualRepresentation === "custom" && ungeneratedPart.geometry.customShapeId}
                  <polygon
                    points={getCustomShapePoints(
                      ungeneratedPart.geometry.customShapeId,
                      { x: placedPart.position.x, y: placedPart.position.y },
                      placedPart.rotation || 0,
                      placedPart.flipX || false,
                      placedPart.flipY || false
                    )}
                    class="placed-part-geometry"
                    fill={placedPart.isComplete ? "#10b981" : "#f59e0b"}
                    fill-opacity="0.8"
                    stroke="#1f2937"
                    stroke-width="1.5"
                  />
                {:else if ungeneratedPart.geometry.visualRepresentation === "rectangle"}
                  {@const partSize = getPartSize(ungeneratedPart)}
                  <rect
                    x={placedX - partSize / 2}
                    y={placedY - partSize / 2}
                    width={partSize}
                    height={partSize}
                    class="placed-part-geometry"
                    fill={placedPart.isComplete ? "#10b981" : "#f59e0b"}
                    fill-opacity="0.8"
                    stroke="#1f2937"
                    stroke-width="1.5"
                  />
                {/if}

                <!-- Part label -->
                <text
                  x={placedX}
                  y={placedY}
                  font-size="8"
                  font-family="Berkeley Mono, monospace"
                  font-weight="bold"
                  fill="#1f2937"
                  text-anchor="middle"
                  dominant-baseline="central"
                  class="placed-part-label"
                  pointer-events="none"
                >
                  {ungeneratedPart.partType}
                </text>
              </g>
            {/if}
          {/each}
        </g>
      {/if}

      <!-- Render tube preview (overlay) -->
      {#if placementMode === "route" && tubeDraftStart && tubePreviewEnd}
        {@const [sx, sy] = transformCoordinate(
          tubeDraftStart.x,
          tubeDraftStart.y
        )}
        {@const [ex, ey] = transformCoordinate(
          tubePreviewEnd.x,
          tubePreviewEnd.y
        )}
        <g class="tube-preview">
          <line
            x1={sx}
            y1={sy}
            x2={ex}
            y2={ey}
            stroke="#10b981"
            stroke-width={28 * zoomScale}
            stroke-dasharray="6,3"
            stroke-linecap="round"
          />
        </g>
      {/if}

      <!-- Connection Snap Preview -->
      {#if tubeSnapTarget}
        {@const [tx, ty] = transformCoordinate(
          tubeSnapTarget.x,
          tubeSnapTarget.y
        )}
        <circle
          cx={tx}
          cy={ty}
          r={12 * zoomScale}
          class="connection-snap-preview"
        />
      {/if}
    </svg>

    {#if editingPlacedPartId && editingMenuPos}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="edit-menu"
        style="position:absolute;left:{editingMenuPos.x}px;top:{editingMenuPos.y}px;z-index:10;background:white;border:1px solid #d1d5db;border-radius:6px;padding:6px;font-family:Berkeley Mono,monospace;font-size:14px;display:flex;gap:6px;box-shadow:0 4px 12px rgba(0,0,0,0.2);"
        on:click|stopPropagation
      >
        <button
          class="edit-btn"
          title="Rotate"
          on:click|stopPropagation={rotateEditingPart}>↻</button
        >
        <button
          class="edit-btn"
          title="Flip X"
          on:click|stopPropagation={flipEditingPartX}>⇋</button
        >
        <button
          class="edit-btn"
          title="Flip Y"
          on:click|stopPropagation={flipEditingPartY}>⇅</button
        >
        <button
          class="edit-btn"
          title="Delete"
          on:click|stopPropagation={deleteEditingPart}>✕</button
        >
      </div>
    {/if}
  </div>
{/if}

<style>
  .visualization-wrapper {
    width: 100%;
    height: 100%;
    overflow: hidden;
    cursor: grab;
    user-select: none;
    position: relative;
  }

  .visualization-wrapper:active {
    cursor: grabbing;
  }

  .main-svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  .component-polygon {
    cursor: pointer;
    transition:
      fill-opacity 0.2s ease-in-out,
      stroke 0.2s ease-in-out;
    vector-effect: non-scaling-stroke;
  }

  .component-polygon:hover,
  .component-polygon:focus {
    fill-opacity: 0.95;
    stroke: #3b82f6;
    stroke-width: 2;
    outline: none;
  }

  .component-point {
    cursor: pointer;
    transition:
      fill-opacity 0.2s ease-in-out,
      stroke 0.2s ease-in-out;
    vector-effect: non-scaling-stroke;
  }

  .component-point:hover,
  .component-point:focus {
    fill-opacity: 0.95;
    stroke: #3b82f6;
    stroke-width: 2;
    outline: none;
  }

  /* Disable hover highlighting while placing parts */
  .visualization-wrapper.placement-mode .component-polygon:hover,
  .visualization-wrapper.placement-mode .component-polygon:focus,
  .visualization-wrapper.placement-mode .component-point:hover,
  .visualization-wrapper.placement-mode .component-point:focus {
    fill-opacity: inherit;
    stroke: inherit;
    stroke-width: inherit;
  }

  .grid-lines line {
    vector-effect: non-scaling-stroke;
  }

  .annotation-text {
    pointer-events: none;
    user-select: none;
    text-shadow:
      1px 1px 0 rgba(255, 255, 255, 0.8),
      -1px -1px 0 rgba(255, 255, 255, 0.8),
      1px -1px 0 rgba(255, 255, 255, 0.8),
      -1px 1px 0 rgba(255, 255, 255, 0.8);
  }

  /* Placement mode styles */
  .snap-indicator {
    pointer-events: none;
  }

  .snap-indicator-circle {
    pointer-events: none;
    vector-effect: non-scaling-stroke;
  }

  .placement-preview .preview-part {
    pointer-events: none;
    vector-effect: non-scaling-stroke;
    animation: pulse 1.5s ease-in-out infinite alternate;
  }

  .placement-preview .preview-label {
    animation: pulse 1.5s ease-in-out infinite alternate;
    text-shadow:
      1px 1px 0 rgba(255, 255, 255, 0.9),
      -1px -1px 0 rgba(255, 255, 255, 0.9),
      1px -1px 0 rgba(255, 255, 255, 0.9),
      -1px 1px 0 rgba(255, 255, 255, 0.9);
  }

  .placed-parts .placed-part {
    cursor: pointer;
  }

  .placed-parts .placed-part-geometry {
    vector-effect: non-scaling-stroke;
    transition: all 0.2s ease-in-out;
  }

  .placed-parts .placed-part:hover .placed-part-geometry {
    stroke-width: 3;
    filter: brightness(1.1);
  }

  .placed-parts .placed-part.incomplete .placed-part-geometry {
    filter: drop-shadow(0 0 3px #f59e0b);
  }

  .placed-parts .placed-part.complete .placed-part-geometry {
    filter: drop-shadow(0 0 2px #10b981);
  }

  .placed-parts .placed-part-label {
    font-size: 8px;
    text-shadow:
      0.5px 0.5px 0 rgba(255, 255, 255, 0.8),
      -0.5px -0.5px 0 rgba(255, 255, 255, 0.8),
      0.5px -0.5px 0 rgba(255, 255, 255, 0.8),
      -0.5px 0.5px 0 rgba(255, 255, 255, 0.8);
  }

  /* Update visualization wrapper cursor based on mode */
  .visualization-wrapper.placement-mode {
    cursor: crosshair;
  }

  .visualization-wrapper.placement-mode.placing {
    cursor: copy;
  }

  .visualization-wrapper.placement-mode.routing {
    cursor: cell;
  }

  /* In routing (tube) mode, ignore pointer events on components so clicks reach SVG */
  .visualization-wrapper.routing .group,
  .visualization-wrapper.routing .placed-part,
  .visualization-wrapper.routing .component-polygon,
  .visualization-wrapper.routing .component-point {
    pointer-events: none;
  }

  .connection-snap-preview {
    fill: none;
    stroke: #c026d3;
    stroke-width: 3;
    stroke-dasharray: 4, 4;
    vector-effect: non-scaling-stroke;
    animation: spin 2s linear infinite;
  }

  /* Edit menu styles */
  .edit-menu {
    pointer-events: auto;
    cursor: default;
  }

  .edit-btn {
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid #d1d5db;
    background: white;
    border-radius: 4px;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
  }

  .edit-btn:hover {
    background: #f3f4f6;
  }
</style>
