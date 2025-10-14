<script lang="ts">
  import { onMount } from "svelte";
  import { writable } from "svelte/store";

  // Types for the new data structure
  interface GeometryObject {
    type: "polygon" | "point";
    coordinates: number[][][] | number[];
  }

  interface ProductGroup {
    name: string;
    itemId: string;
    revision: string;
    configName: string;
    itemRevision: string;
    filename: string;
    configuration?: Record<string, any>;
  }

  interface ComponentProperties {
    story: string;
    length?: number;
    index?: number;
    seal?: string;
    rotation: number;
    itemId?: string; // For productGroup resolution
    productGroup?: string; // Filename reference
    productGroupRecipe?: string; // Filename reference
    priceGroup: string;
    name: string;
    [key: string]: any;
  }

  interface Component {
    geometry: GeometryObject;
    id: string;
    properties: ComponentProperties;
    style: Record<string, any>;
  }

  interface ResolvedComponent extends Component {
    resolvedProductGroup?: ProductGroup | null;
    productGroupName?: string;
    comboName?: string;
    comboKey?: string;
    isWrapped?: boolean;
    uniqueKey?: string;
    isContextComponent?: boolean;
    isSelectedAssembly?: boolean;
  }

  interface ProductGroupData {
    objects: Component[];
  }

  interface ComboAssembly {
    comboAssembly: string;
    comboAssemblyName: string;
    productGroups: Record<string, ProductGroupData>;
  }

  interface WrappedAssembly {
    parent: Component;
    productGroups?: Component[];
    wrappedAssemblies?: Record<string, WrappedAssembly>;
  }

  interface ComboAssembly {
    comboAssembly: string;
    comboAssemblyName: string;
    productGroups: Record<string, ProductGroupData>;
    wrappedAssemblies?: Record<string, WrappedAssembly>;
  }

  interface CadGeneration {
    [key: string]: ComboAssembly;
  }

  interface ProductGroupData {
    content?: {
      configurations?: Record<
        string,
        {
          properties?: Record<string, any>;
          configuration?: Record<string, any>;
        }
      >;
    };
  }

  interface ProductGroupRecipeData {
    [key: string]: any;
  }

  interface Datatypes {
    productGroup: Record<string, ProductGroupData>;
    productGroupRecipe: Record<string, ProductGroupRecipeData>;
  }

  interface UsecaseOutput {
    cadGeneration?: CadGeneration;
    comboAssemblies?: Record<string, any>;
    datatypes: Datatypes;
  }

  interface ApiResponse {
    data: UsecaseOutput;
  }

  // State
  const loading = writable(false);
  const error = writable<string | null>(null);
  const data = writable<ApiResponse | null>(null);
  const datatypes = writable<Datatypes | null>(null);
  const runId = writable("94610c67-aa39-4c22-bcee-f1bd74d5bd84");

  // Viewer state
  let svgElement: SVGSVGElement;
  let viewBox = { x: 0, y: 0, width: 1000, height: 1000 };
  let isPanning = false;
  let lastPanPoint = { x: 0, y: 0 };
  let selectedComponent: ResolvedComponent | null = null;
  let hoveredComponent: ResolvedComponent | null = null;

  // Wrapped assembly filtering state
  let selectedWrappedAssembly: string | null = null;
  let isolateMode = true; // Toggle between isolate mode and context mode

  // Color mapping for different product groups
  const colors = [
    "#FF6B6B",
    "#4ECDC4",
    "#45B7D1",
    "#96CEB4",
    "#FFEAA7",
    "#DDA0DD",
    "#98D8C8",
    "#F7DC6F",
    "#BB8FCE",
    "#85C1E9",
  ];
  let colorMap: Record<string, string> = {};

  // Resolution functions
  function resolveProductGroup(
    obj: Component,
    datatypes: Datatypes
  ): ProductGroup | null {
    if (!obj.properties.itemId || !obj.properties.productGroup) {
      return null;
    }

    const productGroupData =
      datatypes.productGroup[obj.properties.productGroup];
    if (!productGroupData) return null;

    // Find the specific configuration by itemId
    const configurations = productGroupData.content?.configurations || {};

    for (const [cfgId, config] of Object.entries(configurations)) {
      if (config.properties?.itemId === obj.properties.itemId) {
        return {
          name: config.properties?.name || "",
          itemId: config.properties?.itemId || "",
          revision: config.properties?.revision || "",
          configName: config.properties?.configName || "",
          itemRevision: cfgId,
          filename: obj.properties.productGroup,
          configuration: config.configuration || {},
        };
      }
    }

    return null;
  }

  function resolveProductGroupRecipe(
    obj: Component,
    datatypes: Datatypes
  ): ProductGroupRecipeData | null {
    if (!obj.properties.productGroupRecipe) {
      return null;
    }

    return (
      datatypes.productGroupRecipe[obj.properties.productGroupRecipe] || null
    );
  }

  function resolveCompleteObject(obj: Component, datatypes: Datatypes) {
    return {
      ...obj,
      resolved: {
        productGroup: resolveProductGroup(obj, datatypes),
        productGroupRecipe: resolveProductGroupRecipe(obj, datatypes),
      },
    };
  }

  // Fetch data from localhost:21520
  async function fetchData(id: string) {
    if (!id.trim()) return;

    loading.set(true);
    error.set(null);

    try {
      const response = await fetch(`/api/run/${id.trim()}?usecase=wrap`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      console.log("Fetched data:", result);

      // Extract cadGeneration and datatypes from the new response structure
      const {
        cadGeneration,
        comboAssemblies,
        datatypes: responseDatatypes,
      } = result.data;

      // Use cadGeneration if available, otherwise comboAssemblies
      const cadData = cadGeneration || comboAssemblies;
      if (!cadData) {
        throw new Error(
          "No cadGeneration or comboAssemblies found in response"
        );
      }

      // Set the data with the extracted cadGeneration/comboAssemblies
      data.set({
        data: {
          cadGeneration: cadData,
          datatypes: responseDatatypes,
        },
      });

      // Set datatypes for resolution functions
      datatypes.set(responseDatatypes);

      // Calculate viewBox and generate colorMap using the cadData
      calculateViewBox({
        data: {
          cadGeneration: cadData,
          datatypes: responseDatatypes,
        },
      });
      generateColorMap({
        data: {
          cadGeneration: cadData,
          datatypes: responseDatatypes,
        },
      });
    } catch (err) {
      console.error("Error fetching data:", err);
      error.set(err instanceof Error ? err.message : "Failed to fetch data");
    } finally {
      loading.set(false);
    }
  }

  // Calculate optimal viewBox based on all geometry
  function calculateViewBox(apiResponse: ApiResponse) {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    let hasGeometry = false;

    const cadGeneration = apiResponse.data.cadGeneration;
    if (!cadGeneration) return;

    // Iterate through all combos and components
    Object.values(cadGeneration).forEach((combo) => {
      Object.values(combo.productGroups).forEach((productGroup) => {
        productGroup.objects.forEach((component) => {
          if (component.geometry.type === "polygon") {
            const coords = component.geometry.coordinates as number[][][];
            coords[0].forEach(([x, y]) => {
              minX = Math.min(minX, x);
              minY = Math.min(minY, y);
              maxX = Math.max(maxX, x);
              maxY = Math.max(maxY, y);
              hasGeometry = true;
            });
          } else if (component.geometry.type === "point") {
            const [x, y] = component.geometry.coordinates as [number, number];
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
            hasGeometry = true;
          }
        });
      });
    });

    if (hasGeometry) {
      const padding = Math.max((maxX - minX) * 0.1, (maxY - minY) * 0.1, 100);
      viewBox = {
        x: minX - padding,
        y: minY - padding,
        width: maxX - minX + padding * 2,
        height: maxY - minY + padding * 2,
      };
    }
  }

  // Generate color map for product groups
  function generateColorMap(apiResponse: ApiResponse) {
    const productGroups = new Set<string>();

    const cadGeneration = apiResponse.data.cadGeneration;
    if (!cadGeneration) return;

    Object.values(cadGeneration).forEach((combo) => {
      Object.keys(combo.productGroups).forEach((pgName) => {
        productGroups.add(pgName);
      });
    });

    const pgArray = Array.from(productGroups);
    colorMap = {};
    pgArray.forEach((pg, index) => {
      colorMap[pg] = colors[index % colors.length];
    });
  }

  // Get all components as a flat array for rendering
  function getAllComponents(apiResponse: ApiResponse): ResolvedComponent[] {
    const components: ResolvedComponent[] = [];

    let counter = 0;

    const cadGeneration = apiResponse.data.cadGeneration;
    if (!cadGeneration) return components;

    Object.entries(cadGeneration).forEach(([comboKey, combo]) => {
      // Add regular placed pieces
      Object.entries(combo.productGroups).forEach(([pgName, productGroup]) => {
        productGroup.objects.forEach((component) => {
          const resolvedProductGroup = apiResponse.data.datatypes
            ? resolveProductGroup(component, apiResponse.data.datatypes)
            : null;
          components.push({
            ...component,
            productGroupName: pgName,
            comboName: combo.comboAssemblyName,
            comboKey,
            isWrapped: false,
            uniqueKey: `${component.id}-placed-${comboKey}-${counter++}`,
            resolvedProductGroup,
          });
        });
      });

      // Add wrapped assemblies if they exist
      if (combo.wrappedAssemblies) {
        Object.entries(combo.wrappedAssemblies).forEach(
          ([wrapKey, wrappedAssembly]) => {
            // Add the parent wrapper
            const parentResolvedProductGroup = apiResponse.data.datatypes
              ? resolveProductGroup(
                  wrappedAssembly.parent,
                  apiResponse.data.datatypes
                )
              : null;
            components.push({
              ...wrappedAssembly.parent,
              productGroupName:
                parentResolvedProductGroup?.filename ||
                wrappedAssembly.parent.properties.productGroup ||
                "",
              comboName: combo.comboAssemblyName,
              comboKey,
              isWrapped: true,
              uniqueKey: `${wrappedAssembly.parent.id}-wrapped-${comboKey}-${counter++}`,
              resolvedProductGroup: parentResolvedProductGroup,
            });

            // Add wrapped product groups if they exist
            if (wrappedAssembly.productGroups) {
              wrappedAssembly.productGroups.forEach((component) => {
                const pgResolvedProductGroup = apiResponse.data.datatypes
                  ? resolveProductGroup(component, apiResponse.data.datatypes)
                  : null;
                components.push({
                  ...component,
                  productGroupName:
                    pgResolvedProductGroup?.filename ||
                    component.properties.productGroup ||
                    "",
                  comboName: combo.comboAssemblyName,
                  comboKey,
                  isWrapped: true,
                  uniqueKey: `${component.id}-wrapped-pg-${comboKey}-${counter++}`,
                  resolvedProductGroup: pgResolvedProductGroup,
                });
              });
            }

            // Recursively add nested wrapped assemblies
            if (wrappedAssembly.wrappedAssemblies) {
              Object.entries(wrappedAssembly.wrappedAssemblies).forEach(
                ([nestedKey, nestedWrapped]) => {
                  const nestedResolvedProductGroup = apiResponse.data.datatypes
                    ? resolveProductGroup(
                        nestedWrapped.parent,
                        apiResponse.data.datatypes
                      )
                    : null;
                  components.push({
                    ...nestedWrapped.parent,
                    productGroupName:
                      nestedResolvedProductGroup?.filename ||
                      nestedWrapped.parent.properties.productGroup ||
                      "",
                    comboName: combo.comboAssemblyName,
                    comboKey,
                    isWrapped: true,
                    uniqueKey: `${nestedWrapped.parent.id}-nested-wrapped-${comboKey}-${counter++}`,
                    resolvedProductGroup: nestedResolvedProductGroup,
                  });

                  if (nestedWrapped.productGroups) {
                    nestedWrapped.productGroups.forEach((component) => {
                      const nestedPgResolvedProductGroup = apiResponse.data
                        .datatypes
                        ? resolveProductGroup(
                            component,
                            apiResponse.data.datatypes
                          )
                        : null;
                      components.push({
                        ...component,
                        productGroupName:
                          nestedPgResolvedProductGroup?.filename ||
                          component.properties.productGroup ||
                          "",
                        comboName: combo.comboAssemblyName,
                        comboKey,
                        isWrapped: true,
                        uniqueKey: `${component.id}-nested-wrapped-pg-${comboKey}-${counter++}`,
                        resolvedProductGroup: nestedPgResolvedProductGroup,
                      });
                    });
                  }
                }
              );
            }
          }
        );
      }
    });

    return components;
  }

  // Get hierarchical wrapped assemblies with their TC components
  function getWrappedAssembliesHierarchy(apiResponse: ApiResponse) {
    const hierarchy: Array<{
      type: "assembly" | "component";
      key: string;
      name: string;
      comboKey: string;
      comboName: string;
      assembly?: WrappedAssembly;
      component?: ResolvedComponent;
      componentCount?: number;
      level: number;
      isChild: boolean;
    }> = [];

    Object.entries(apiResponse.data.cadGeneration).forEach(
      ([comboKey, combo]) => {
        if (combo.wrappedAssemblies) {
          Object.entries(combo.wrappedAssemblies).forEach(
            ([wrapKey, wrappedAssembly]) => {
              let componentCount = 1; // Parent component
              if (wrappedAssembly.productGroups) {
                componentCount += wrappedAssembly.productGroups.length;
              }
              if (wrappedAssembly.wrappedAssemblies) {
                componentCount += Object.keys(
                  wrappedAssembly.wrappedAssemblies
                ).length;
              }

              // Add parent wrapped assembly
              hierarchy.push({
                type: "assembly",
                key: wrapKey,
                name: wrappedAssembly.parent.properties.name,
                comboKey,
                comboName: combo.comboAssemblyName,
                assembly: wrappedAssembly,
                componentCount,
                level: 0,
                isChild: false,
              });

              // Add TC components for this assembly (when selected)
              if (selectedWrappedAssembly === wrapKey) {
                // Add parent component with resolved data
                const parentResolvedProductGroup = apiResponse.data.datatypes
                  ? resolveProductGroup(
                      wrappedAssembly.parent,
                      apiResponse.data.datatypes
                    )
                  : null;

                hierarchy.push({
                  type: "component",
                  key: `${wrappedAssembly.parent.id}-parent`,
                  name: wrappedAssembly.parent.properties.name,
                  comboKey,
                  comboName: combo.comboAssemblyName,
                  component: {
                    ...wrappedAssembly.parent,
                    resolvedProductGroup: parentResolvedProductGroup,
                  } as ResolvedComponent,
                  level: 1,
                  isChild: false,
                });

                // Add product group components with resolved data
                if (wrappedAssembly.productGroups) {
                  wrappedAssembly.productGroups.forEach((component) => {
                    const pgResolvedProductGroup = apiResponse.data.datatypes
                      ? resolveProductGroup(
                          component,
                          apiResponse.data.datatypes
                        )
                      : null;

                    hierarchy.push({
                      type: "component",
                      key: `${component.id}-pg`,
                      name: component.properties.name,
                      comboKey,
                      comboName: combo.comboAssemblyName,
                      component: {
                        ...component,
                        resolvedProductGroup: pgResolvedProductGroup,
                      } as ResolvedComponent,
                      level: 1,
                      isChild: false,
                    });
                  });
                }
              }

              // Add nested wrapped assemblies as children
              if (wrappedAssembly.wrappedAssemblies) {
                Object.entries(wrappedAssembly.wrappedAssemblies).forEach(
                  ([nestedKey, nestedWrapped]) => {
                    let nestedCount = 1;
                    if (nestedWrapped.productGroups) {
                      nestedCount += nestedWrapped.productGroups.length;
                    }

                    hierarchy.push({
                      type: "assembly",
                      key: nestedKey,
                      name: nestedWrapped.parent.properties.name,
                      comboKey,
                      comboName: combo.comboAssemblyName,
                      assembly: nestedWrapped,
                      componentCount: nestedCount,
                      level: 0,
                      isChild: true,
                    });

                    // Add TC components for nested assembly (when selected)
                    if (selectedWrappedAssembly === nestedKey) {
                      // Add parent component with resolved data
                      const nestedParentResolvedProductGroup = apiResponse.data
                        .datatypes
                        ? resolveProductGroup(
                            nestedWrapped.parent,
                            apiResponse.data.datatypes
                          )
                        : null;

                      hierarchy.push({
                        type: "component",
                        key: `${nestedWrapped.parent.id}-nested-parent`,
                        name: nestedWrapped.parent.properties.name,
                        comboKey,
                        comboName: combo.comboAssemblyName,
                        component: {
                          ...nestedWrapped.parent,
                          resolvedProductGroup:
                            nestedParentResolvedProductGroup,
                        } as ResolvedComponent,
                        level: 1,
                        isChild: true,
                      });

                      // Add product group components with resolved data
                      if (nestedWrapped.productGroups) {
                        nestedWrapped.productGroups.forEach((component) => {
                          const nestedPgResolvedProductGroup = apiResponse.data
                            .datatypes
                            ? resolveProductGroup(
                                component,
                                apiResponse.data.datatypes
                              )
                            : null;

                          hierarchy.push({
                            type: "component",
                            key: `${component.id}-nested-pg`,
                            name: component.properties.name,
                            comboKey,
                            comboName: combo.comboAssemblyName,
                            component: {
                              ...component,
                              resolvedProductGroup:
                                nestedPgResolvedProductGroup,
                            } as ResolvedComponent,
                            level: 1,
                            isChild: true,
                          });
                        });
                      }
                    }
                  }
                );
              }
            }
          );
        }
      }
    );

    return hierarchy;
  }

  // Get components for the selected wrapped assembly
  function getWrappedAssemblyComponents(
    apiResponse: ApiResponse,
    assemblyKey: string
  ): ResolvedComponent[] {
    const components: ResolvedComponent[] = [];
    let counter = 0;

    const cadGeneration = apiResponse.data.cadGeneration;
    if (!cadGeneration) return components;

    Object.entries(cadGeneration).forEach(([comboKey, combo]) => {
      if (combo.wrappedAssemblies) {
        // Check direct wrapped assemblies
        Object.entries(combo.wrappedAssemblies).forEach(
          ([wrapKey, wrappedAssembly]) => {
            if (wrapKey === assemblyKey) {
              // Add parent
              const parentResolvedProductGroup = apiResponse.data.datatypes
                ? resolveProductGroup(
                    wrappedAssembly.parent,
                    apiResponse.data.datatypes
                  )
                : null;
              components.push({
                ...wrappedAssembly.parent,
                productGroupName:
                  parentResolvedProductGroup?.filename ||
                  wrappedAssembly.parent.properties.productGroup ||
                  "",
                comboName: combo.comboAssemblyName,
                uniqueKey: `${wrappedAssembly.parent.id}-parent-${counter++}`,
                resolvedProductGroup: parentResolvedProductGroup,
              });

              // Add product groups
              if (wrappedAssembly.productGroups) {
                wrappedAssembly.productGroups.forEach((component) => {
                  const pgResolvedProductGroup = apiResponse.data.datatypes
                    ? resolveProductGroup(component, apiResponse.data.datatypes)
                    : null;
                  components.push({
                    ...component,
                    productGroupName:
                      pgResolvedProductGroup?.filename ||
                      component.properties.productGroup ||
                      "",
                    comboName: combo.comboAssemblyName,
                    uniqueKey: `${component.id}-pg-${counter++}`,
                    resolvedProductGroup: pgResolvedProductGroup,
                  });
                });
              }

              // Add nested wrapped assemblies
              if (wrappedAssembly.wrappedAssemblies) {
                Object.entries(wrappedAssembly.wrappedAssemblies).forEach(
                  ([nestedKey, nestedWrapped]) => {
                    const nestedResolvedProductGroup = apiResponse.data
                      .datatypes
                      ? resolveProductGroup(
                          nestedWrapped.parent,
                          apiResponse.data.datatypes
                        )
                      : null;
                    components.push({
                      ...nestedWrapped.parent,
                      productGroupName:
                        nestedResolvedProductGroup?.filename ||
                        nestedWrapped.parent.properties.productGroup ||
                        "",
                      comboName: combo.comboAssemblyName,
                      uniqueKey: `${nestedWrapped.parent.id}-nested-parent-${counter++}`,
                      resolvedProductGroup: nestedResolvedProductGroup,
                    });

                    if (nestedWrapped.productGroups) {
                      nestedWrapped.productGroups.forEach((component) => {
                        const nestedPgResolvedProductGroup = apiResponse.data
                          .datatypes
                          ? resolveProductGroup(
                              component,
                              apiResponse.data.datatypes
                            )
                          : null;
                        components.push({
                          ...component,
                          productGroupName:
                            nestedPgResolvedProductGroup?.filename ||
                            component.properties.productGroup ||
                            "",
                          comboName: combo.comboAssemblyName,
                          uniqueKey: `${component.id}-nested-pg-${counter++}`,
                          resolvedProductGroup: nestedPgResolvedProductGroup,
                        });
                      });
                    }
                  }
                );
              }
            }
          }
        );

        // Check nested wrapped assemblies
        Object.entries(combo.wrappedAssemblies).forEach(
          ([wrapKey, wrappedAssembly]) => {
            if (wrappedAssembly.wrappedAssemblies) {
              Object.entries(wrappedAssembly.wrappedAssemblies).forEach(
                ([nestedKey, nestedWrapped]) => {
                  if (nestedKey === assemblyKey) {
                    const nestedSelectedResolvedProductGroup = apiResponse.data
                      .datatypes
                      ? resolveProductGroup(
                          nestedWrapped.parent,
                          apiResponse.data.datatypes
                        )
                      : null;
                    components.push({
                      ...nestedWrapped.parent,
                      productGroupName:
                        nestedSelectedResolvedProductGroup?.filename ||
                        nestedWrapped.parent.properties.productGroup ||
                        "",
                      comboName: combo.comboAssemblyName,
                      uniqueKey: `${nestedWrapped.parent.id}-nested-selected-parent-${counter++}`,
                      resolvedProductGroup: nestedSelectedResolvedProductGroup,
                    });

                    if (nestedWrapped.productGroups) {
                      nestedWrapped.productGroups.forEach((component) => {
                        const nestedSelectedPgResolvedProductGroup = apiResponse
                          .data.datatypes
                          ? resolveProductGroup(
                              component,
                              apiResponse.data.datatypes
                            )
                          : null;
                        components.push({
                          ...component,
                          productGroupName:
                            nestedSelectedPgResolvedProductGroup?.filename ||
                            component.properties.productGroup ||
                            "",
                          comboName: combo.comboAssemblyName,
                          uniqueKey: `${component.id}-nested-selected-pg-${counter++}`,
                          resolvedProductGroup:
                            nestedSelectedPgResolvedProductGroup,
                        });
                      });
                    }
                  }
                }
              );
            }
          }
        );
      }
    });

    return components;
  }

  // Get components for rendering with context mode support
  function getComponentsForRendering(apiResponse: ApiResponse) {
    if (!selectedWrappedAssembly) {
      // No wrapped assembly selected, show all components normally
      return getAllComponents(apiResponse).map((component) => ({
        ...component,
        isContextComponent: false,
        isSelectedAssembly: false,
      }));
    }

    if (isolateMode) {
      // Isolate mode: only show selected wrapped assembly components
      return getWrappedAssemblyComponents(
        apiResponse,
        selectedWrappedAssembly
      ).map((component) => ({
        ...component,
        isContextComponent: false,
        isSelectedAssembly: true,
      }));
    } else {
      // Context mode: show selected assembly + greyed out others
      const selectedComponents = getWrappedAssemblyComponents(
        apiResponse,
        selectedWrappedAssembly
      );
      const allComponents = getAllComponents(apiResponse);

      // Create a set of selected component IDs for quick lookup
      const selectedIds = new Set(selectedComponents.map((c) => c.id));

      return allComponents.map((component) => ({
        ...component,
        isContextComponent: !selectedIds.has(component.id),
        isSelectedAssembly: selectedIds.has(component.id),
      }));
    }
  }

  // Pan and zoom handlers
  function handleMouseDown(event: MouseEvent) {
    if (event.button === 0 || event.button === 2) {
      // Left or right click
      isPanning = true;
      lastPanPoint = { x: event.clientX, y: event.clientY };
      event.preventDefault();
    }
  }

  function handleMouseUp(event: MouseEvent) {
    isPanning = false;
  }

  function handleMouseMove(event: MouseEvent) {
    if (!isPanning || !svgElement) return;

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
    if (!svgElement) return;

    const zoomFactor = event.deltaY > 0 ? 1.1 : 0.9;
    const rect = svgElement.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    // Convert mouse position to SVG coordinates
    const svgX = viewBox.x + (mouseX / svgElement.clientWidth) * viewBox.width;
    const svgY =
      viewBox.y + (mouseY / svgElement.clientHeight) * viewBox.height;

    const newWidth = viewBox.width * zoomFactor;
    const newHeight = viewBox.height * zoomFactor;

    viewBox = {
      x: svgX - (mouseX / svgElement.clientWidth) * newWidth,
      y: svgY - (mouseY / svgElement.clientHeight) * newHeight,
      width: newWidth,
      height: newHeight,
    };
  }

  // Component interaction handlers
  function handleComponentClick(component: ResolvedComponent) {
    selectedComponent = component;
  }

  function handleComponentHover(component: ResolvedComponent) {
    hoveredComponent = component;
  }

  function handleComponentLeave() {
    hoveredComponent = null;
  }

  // Wrapped assembly handlers
  function selectWrappedAssembly(assemblyKey: string) {
    selectedWrappedAssembly =
      selectedWrappedAssembly === assemblyKey ? null : assemblyKey;
    selectedComponent = null; // Clear component selection when changing assembly
  }

  // Handle form submission
  function handleSubmit() {
    fetchData($runId);
  }

  // Reset view to fit all content
  function resetView() {
    if ($data) {
      calculateViewBox($data);
    }
  }

  // Auto-load on mount with default run ID
  onMount(() => {
    if ($runId) {
      fetchData($runId);
    }
  });
</script>

<div class="viewer-container">
  <!-- Header with controls -->
  <header class="header">
    <h1>Simple CAD Viewer</h1>
    <div class="controls">
      <form on:submit|preventDefault={handleSubmit} class="run-form">
        <label for="runId">Run ID:</label>
        <input
          id="runId"
          type="text"
          bind:value={$runId}
          placeholder="Enter run ID..."
          disabled={$loading}
        />
        <button type="submit" disabled={$loading || !$runId.trim()}>
          {$loading ? "Loading..." : "Load"}
        </button>
      </form>

      {#if $data}
        <button on:click={resetView} class="reset-btn">Reset View</button>

        <!-- Isolate Mode Toggle in Header -->
        {#if selectedWrappedAssembly}
          <label class="isolate-toggle-header">
            <input type="checkbox" bind:checked={isolateMode} />
            <span>Isolate Mode</span>
          </label>
        {/if}
      {/if}
    </div>
  </header>

  <!-- Main content area -->
  <div class="main-content">
    <!-- Viewer area -->
    <div class="viewer-area">
      {#if $loading}
        <div class="loading">Loading...</div>
      {/if}

      {#if $error}
        <div class="error">{$error}</div>
      {/if}

      {#if $data && !$loading}
        <svg
          bind:this={svgElement}
          viewBox="{viewBox.x} {viewBox.y} {viewBox.width} {viewBox.height}"
          on:mousedown={handleMouseDown}
          on:mouseup={handleMouseUp}
          on:mousemove={handleMouseMove}
          on:wheel={handleWheel}
          on:contextmenu|preventDefault
          class="viewer-svg"
        >
          <!-- Render components with context/isolate mode support -->
          <!-- First render context components (greyed out background) -->
          {#each getComponentsForRendering($data).filter((c) => c.isContextComponent) as component (component.uniqueKey)}
            {#if component.geometry.type === "polygon"}
              <polygon
                points={(component.geometry.coordinates as number[][][])[0]
                  .map(([x, y]: [number, number]) => `${x},${y}`)
                  .join(" ")}
                fill="#e0e0e0"
                stroke="#ccc"
                stroke-width="1"
                opacity="0.3"
                class="component polygon-component context-component"
                on:click={() => handleComponentClick(component)}
                on:mouseenter={() => handleComponentHover(component)}
                on:mouseleave={handleComponentLeave}
              />
            {:else if component.geometry.type === "point"}
              <circle
                cx={(component.geometry.coordinates as number[])[0]}
                cy={(component.geometry.coordinates as number[])[1]}
                r="4"
                fill="#e0e0e0"
                stroke="#ccc"
                stroke-width="1"
                opacity="0.3"
                class="component point-component context-component"
                on:click={() => handleComponentClick(component)}
                on:mouseenter={() => handleComponentHover(component)}
                on:mouseleave={handleComponentLeave}
              />
            {/if}
          {/each}

          <!-- Then render selected assembly components (on top) -->
          {#each getComponentsForRendering($data).filter((c) => !c.isContextComponent) as component (component.uniqueKey)}
            {#if component.geometry.type === "polygon"}
              <polygon
                points={(component.geometry.coordinates as number[][][])[0]
                  .map(([x, y]: [number, number]) => `${x},${y}`)
                  .join(" ")}
                fill={colorMap[component.productGroupName] || "#4ECDC4"}
                stroke="#333"
                stroke-width={hoveredComponent?.id === component.id ? "3" : "1"}
                opacity={selectedComponent?.id === component.id ? "0.9" : "0.7"}
                class="component polygon-component selected-assembly"
                on:click={() => handleComponentClick(component)}
                on:mouseenter={() => handleComponentHover(component)}
                on:mouseleave={handleComponentLeave}
              />
            {:else if component.geometry.type === "point"}
              <circle
                cx={(component.geometry.coordinates as number[])[0]}
                cy={(component.geometry.coordinates as number[])[1]}
                r="8"
                fill={colorMap[component.productGroupName] || "#4ECDC4"}
                stroke="#333"
                stroke-width={hoveredComponent?.id === component.id ? "3" : "1"}
                opacity={selectedComponent?.id === component.id ? "1" : "0.8"}
                class="component point-component selected-assembly"
                on:click={() => handleComponentClick(component)}
                on:mouseenter={() => handleComponentHover(component)}
                on:mouseleave={handleComponentLeave}
              />
            {/if}
          {/each}
        </svg>
      {/if}
    </div>

    <!-- Sidebar with wrapped assemblies -->
    <aside class="sidebar">
      {#if $data}
        <!-- Wrapped Assemblies List -->
        <div class="controls-section">
          <h2>Wrapped Assemblies</h2>
          <div class="wrapped-list">
            <!-- Show All option -->
            <button
              class="wrapped-item"
              class:selected={!selectedWrappedAssembly}
              on:click={() => selectWrappedAssembly(null)}
            >
              <div class="wrapped-info">
                <span class="wrapped-name">All Components</span>
                <span class="wrapped-combo">Show everything</span>
              </div>
              <span class="wrapped-count">
                {getAllComponents($data).length} total
              </span>
            </button>

            <!-- List all wrapped assemblies with hierarchy -->
            <!-- Hierarchical list with assemblies and their TC components -->
            {#each getWrappedAssembliesHierarchy($data) as item (item.key)}
              {#if item.type === "assembly"}
                <!-- Wrapped Assembly -->
                <button
                  class="wrapped-item"
                  class:selected={selectedWrappedAssembly === item.key}
                  class:nested={item.isChild}
                  on:click={() => selectWrappedAssembly(item.key)}
                >
                  <div class="wrapped-info">
                    <div class="wrapped-name-container">
                      {#if item.isChild}
                        <span class="hierarchy-indicator">└─</span>
                      {/if}
                      <span class="wrapped-name">{item.name}</span>
                    </div>
                    <span class="wrapped-combo">{item.comboName}</span>
                  </div>
                  <span class="wrapped-count">
                    {item.componentCount} items
                  </span>
                </button>
              {:else}
                <!-- TC Component -->
                <button
                  class="tc-item"
                  class:selected={selectedComponent?.id === item.component?.id}
                  class:nested={item.isChild}
                  on:click={() => handleComponentClick(item.component)}
                >
                  <div class="tc-info">
                    <span class="tc-id"
                      >{item.component?.resolvedProductGroup?.itemRevision ||
                        "N/A"}</span
                    >
                    <span class="tc-name"
                      >{item.component?.resolvedProductGroup?.name ||
                        item.component?.properties.name ||
                        "Unknown"}</span
                    >
                  </div>
                  <span class="tc-type">{item.component?.geometry.type}</span>
                </button>
              {/if}
            {/each}
          </div>
        </div>

        <!-- Component Details Section -->
        {#if selectedComponent}
          <div class="component-details">
            <h3>Component Details</h3>
            <div class="component-info">
              <h4>{selectedComponent.properties.name}</h4>
              <p class="combo-badge">{selectedComponent.comboName}</p>
            </div>

            <div class="detail-group">
              <h4>Product Group</h4>
              {#if selectedComponent.resolvedProductGroup}
                <p>
                  <strong>Name:</strong>
                  {selectedComponent.resolvedProductGroup.name}
                </p>
                <p>
                  <strong>Item ID:</strong>
                  {selectedComponent.resolvedProductGroup.itemId}
                </p>
                <p>
                  <strong>Revision:</strong>
                  {selectedComponent.resolvedProductGroup.revision}
                </p>
                <p>
                  <strong>Item Revision:</strong>
                  {selectedComponent.resolvedProductGroup.itemRevision}
                </p>
                <p>
                  <strong>Config:</strong>
                  {selectedComponent.resolvedProductGroup.configName}
                </p>
                <p>
                  <strong>Filename:</strong>
                  {selectedComponent.resolvedProductGroup.filename}
                </p>
              {:else}
                <p><em>Product group data not available</em></p>
              {/if}
            </div>

            <div class="detail-group">
              <h4>Properties</h4>
              <p>
                <strong>Story:</strong>
                {selectedComponent.properties.story}
              </p>
              <p>
                <strong>Rotation:</strong>
                {selectedComponent.properties.rotation}°
              </p>
              {#if selectedComponent.properties.length}
                <p>
                  <strong>Length:</strong>
                  {selectedComponent.properties.length}
                </p>
              {/if}
              {#if selectedComponent.properties.index}
                <p>
                  <strong>Index:</strong>
                  {selectedComponent.properties.index}
                </p>
              {/if}
              <p>
                <strong>Price Group:</strong>
                {selectedComponent.properties.priceGroup}
              </p>
            </div>

            <div class="detail-group">
              <h4>Geometry</h4>
              <p><strong>Type:</strong> {selectedComponent.geometry.type}</p>
              <p><strong>ID:</strong> {selectedComponent.id}</p>
            </div>
          </div>
        {:else}
          <div class="no-selection">
            <p>
              Select a wrapped assembly above, then click on a component to see
              its details.
            </p>
          </div>
        {/if}
      {:else}
        <div class="no-data">
          <p>Enter a run ID and click Load to view data.</p>
        </div>
      {/if}
    </aside>
  </div>
</div>

<style>
  .viewer-container {
    display: flex;
    flex-direction: column;
    height: 100vh;
    background: #f5f5f5;
  }

  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 2rem;
    background: white;
    border-bottom: 1px solid #ddd;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  }

  .header h1 {
    margin: 0;
    color: #333;
    font-size: 1.5rem;
  }

  .controls {
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .run-form {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .run-form label {
    font-weight: 600;
    color: #555;
  }

  .run-form input {
    padding: 0.5rem;
    border: 1px solid #ddd;
    border-radius: 4px;
    font-size: 0.9rem;
  }

  .run-form button,
  .reset-btn {
    padding: 0.5rem 1rem;
    background: #007acc;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.9rem;
  }

  .run-form button:hover,
  .reset-btn:hover {
    background: #005a99;
  }

  .run-form button:disabled {
    background: #ccc;
    cursor: not-allowed;
  }

  .isolate-toggle-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.85rem;
    color: #333;
    cursor: pointer;
    padding: 0.5rem 0.75rem;
    background: #f8f9fa;
    border: 1px solid #ddd;
    border-radius: 4px;
    transition: all 0.2s ease;
  }

  .isolate-toggle-header:hover {
    background: #e9ecef;
    border-color: #007acc;
  }

  .isolate-toggle-header input[type="checkbox"] {
    width: 14px;
    height: 14px;
    accent-color: #007acc;
  }

  .main-content {
    display: flex;
    flex: 1;
    overflow: hidden;
  }

  .viewer-area {
    flex: 1;
    position: relative;
    background: white;
    border-right: 1px solid #ddd;
  }

  .viewer-svg {
    width: 100%;
    height: 100%;
    cursor: grab;
  }

  .viewer-svg:active {
    cursor: grabbing;
  }

  .component {
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .component:hover {
    filter: brightness(1.1);
  }

  .component.context-component {
    pointer-events: auto;
    cursor: pointer;
  }

  .component.context-component:hover {
    filter: brightness(1.05) !important; /* Subtle hover for context */
  }

  .component.selected-assembly {
    filter: drop-shadow(0 0 3px rgba(0, 122, 204, 0.5));
    z-index: 10; /* Ensure selected components are above context */
  }

  .component.selected-assembly:hover {
    filter: brightness(1.2) drop-shadow(0 0 5px rgba(0, 122, 204, 0.8)) !important;
    z-index: 20; /* Even higher on hover */
  }

  .sidebar {
    width: 380px;
    min-width: 380px;
    max-width: 380px;
    background: white;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .controls-section {
    padding: 1rem;
    border-bottom: 1px solid #eee;
    flex-shrink: 0;
  }

  .controls-section h2 {
    margin: 0 0 1rem 0;
    color: #333;
    font-size: 1.2rem;
    border-bottom: 2px solid #007acc;
    padding-bottom: 0.5rem;
  }

  .filter-controls {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }

  .toggle-btn {
    flex: 1;
    padding: 0.5rem;
    border: 2px solid #ddd;
    background: white;
    color: #666;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.85rem;
    font-weight: 500;
    transition: all 0.2s ease;
  }

  .toggle-btn:hover {
    border-color: #007acc;
    color: #007acc;
  }

  .toggle-btn.active {
    background: #007acc;
    border-color: #007acc;
    color: white;
  }

  .combo-list {
    max-height: 400px;
    overflow-y: auto;
  }

  .combo-item-container {
    margin-bottom: 0.5rem;
  }

  .combo-item {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem;
    border: 1px solid #ddd;
    background: white;
    border-radius: 4px;
    transition: all 0.2s ease;
  }

  .combo-item:hover {
    background: #f5f5f5;
    border-color: #007acc;
  }

  .combo-item.selected {
    background: #e3f2fd;
    border-color: #007acc;
    border-width: 2px;
  }

  .combo-name-btn {
    background: none;
    border: none;
    cursor: pointer;
    padding: 0;
    flex: 1;
    text-align: left;
    font-size: 0.9rem;
    color: #333;
  }

  .combo-name-btn:hover {
    color: #007acc;
  }

  .combo-item.all-combo {
    background: #f9f9f9;
    font-weight: 600;
  }

  .combo-item.all-combo.selected {
    background: #e8f5e8;
    border-color: #4caf50;
  }

  .combo-main {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex: 1;
  }

  .expand-btn {
    background: none;
    border: none;
    cursor: pointer;
    padding: 0.25rem;
    color: #666;
    font-size: 0.8rem;
    width: 20px;
    text-align: center;
  }

  .expand-btn:hover {
    color: #007acc;
  }

  .combo-count {
    font-size: 0.8rem;
    color: #666;
    background: #f0f0f0;
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
  }

  .combo-details {
    padding: 0.5rem 1rem;
    background: #f9f9f9;
    border: 1px solid #eee;
    border-top: none;
    border-radius: 0 0 4px 4px;
  }

  .detail-item {
    display: flex;
    justify-content: space-between;
    margin-bottom: 0.25rem;
    font-size: 0.8rem;
    color: #666;
  }

  .component-details {
    flex: 1;
    padding: 1rem;
    overflow-y: auto;
  }

  .component-details h3 {
    margin: 0 0 1rem 0;
    color: #333;
    font-size: 1.1rem;
    border-bottom: 2px solid #007acc;
    padding-bottom: 0.5rem;
  }

  .component-info h4 {
    margin: 0;
    color: #007acc;
    font-size: 1rem;
  }

  .combo-badge {
    margin: 0.5rem 0;
    font-size: 0.8rem;
    color: #666;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .wrapped-badge,
  .placed-badge {
    padding: 0.2rem 0.5rem;
    border-radius: 12px;
    font-size: 0.7rem;
    font-weight: 600;
    text-transform: uppercase;
  }

  .wrapped-badge {
    background: #fff3e0;
    color: #f57c00;
    border: 1px solid #ffb74d;
  }

  .placed-badge {
    background: #e8f5e8;
    color: #2e7d32;
    border: 1px solid #81c784;
  }

  .detail-group {
    margin-bottom: 1.5rem;
    padding: 1rem;
    background: #f9f9f9;
    border-radius: 4px;
  }

  .detail-group h4 {
    margin: 0 0 0.5rem 0;
    color: #555;
    font-size: 0.9rem;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .detail-group p {
    margin: 0.25rem 0;
    font-size: 0.9rem;
    color: #666;
  }

  .no-selection,
  .no-data {
    padding: 2rem 1rem;
    text-align: center;
    color: #666;
    font-style: italic;
  }

  .loading,
  .error {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    padding: 2rem;
    background: white;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  }

  .error {
    color: #d32f2f;
    border-left: 4px solid #d32f2f;
  }

  .loading {
    color: #666;
  }

  /* Wrapped Assembly Styles */
  .wrapped-list {
    flex: 1;
    overflow-y: auto;
  }

  .wrapped-item {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem;
    margin-bottom: 0.5rem;
    border: 1px solid #ddd;
    background: white;
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.2s ease;
    text-align: left;
  }

  .wrapped-item:hover {
    background: #f5f5f5;
    border-color: #007acc;
  }

  .wrapped-item.selected {
    background: #e3f2fd;
    border-color: #007acc;
    border-width: 2px;
  }

  .wrapped-item.nested {
    border-left: 3px solid #007acc;
    background: #f8f9fa;
  }

  .wrapped-item.nested.selected {
    background: #e3f2fd;
    border-left: 3px solid #007acc;
  }

  .tc-item.nested {
    background: #f0f8ff;
    border-left: 2px solid #007acc;
    margin-left: 1rem;
  }

  .tc-item.nested.selected {
    background: #e3f2fd;
    border-left: 2px solid #007acc;
  }

  .wrapped-info {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    flex: 1;
    min-width: 0; /* Allow flex item to shrink below content size */
  }

  .wrapped-name-container {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }

  .hierarchy-indicator {
    color: #007acc;
    font-family: monospace;
    font-size: 0.8rem;
    font-weight: bold;
  }

  .wrapped-name {
    font-size: 0.9rem;
    font-weight: 600;
    color: #333;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wrapped-combo {
    font-size: 0.8rem;
    color: #666;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wrapped-count {
    font-size: 0.8rem;
    color: #666;
    background: #f0f0f0;
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
  }

  /* Isolate Mode Controls */
  .isolate-controls {
    margin-bottom: 1rem;
    padding: 0.75rem;
    background: #f8f9fa;
    border-radius: 4px;
    border: 1px solid #e9ecef;
  }

  .isolate-toggle {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
    font-size: 0.9rem;
    font-weight: 500;
    color: #333;
  }

  .isolate-toggle input[type="checkbox"] {
    width: 16px;
    height: 16px;
    accent-color: #007acc;
  }

  .isolate-help {
    margin: 0.5rem 0 0 0;
    font-size: 0.8rem;
    color: #666;
    font-style: italic;
  }

  /* TC IDs Section */
  .tc-section {
    padding: 1rem;
    border-bottom: 1px solid #eee;
    flex-shrink: 0;
    max-height: 40vh;
    display: flex;
    flex-direction: column;
  }

  .tc-section h3 {
    margin: 0 0 0.75rem 0;
    color: #333;
    font-size: 1rem;
    border-bottom: 1px solid #ddd;
    padding-bottom: 0.5rem;
  }

  .tc-list {
    flex: 1;
    overflow-y: auto;
  }

  .tc-item {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.4rem 0.5rem;
    margin-bottom: 0.2rem;
    border: 1px solid #eee;
    background: #fafbfc;
    border-radius: 3px;
    cursor: pointer;
    transition: all 0.15s ease;
    text-align: left;
    min-width: 0;
  }

  .tc-item:hover {
    background: #f5f5f5;
    border-color: #007acc;
  }

  .tc-item.selected {
    background: #e3f2fd;
    border-color: #007acc;
    border-width: 2px;
  }

  .tc-info {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    flex: 1;
    min-width: 0;
  }

  .tc-id {
    font-size: 0.8rem;
    font-weight: 600;
    color: #007acc;
    font-family: monospace;
  }

  .tc-name {
    font-size: 0.75rem;
    color: #666;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tc-type {
    font-size: 0.7rem;
    color: #999;
    background: #f0f0f0;
    padding: 0.15rem 0.3rem;
    border-radius: 8px;
    text-transform: uppercase;
  }
</style>
