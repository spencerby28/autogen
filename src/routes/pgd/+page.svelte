<script lang="ts">
  import { CoverApi } from "$lib/services/cover-api.js";
  import { writable, derived, get } from "svelte/store";
  import { onMount } from "svelte";
  import { getPartProperties } from "$lib/services/atlantis";
  import { buildAndSendAssembly } from "$lib/assembly";
  import { toast } from "svelte-sonner";
  import OperationModal from "$lib/components/pgd/OperationModal.svelte";
  import RunSelector from "$lib/components/pgd/RunSelector.svelte";
  import ProjectPlanSelector from "$lib/components/pgd/ProjectPlanSelector.svelte";
  import type {
    ProductGroupsApiResponse,
    RunApiResponse,
    CsysEntry,
    AssemblyEntry,
    ModalOperationItem,
  } from "$lib/types/api.types";
  import BatchBuildModal from "$lib/components/pgd/BatchBuildModal.svelte";
  import { buildBatchAssembly } from "$lib/assembly";
  import { page } from "$app/stores";
  import type { PageData } from "./$types";
  import Kitchen from "$lib/components/pgd/Kitchen.svelte";
  import ComboAssemblyBuilder from "$lib/components/pgd/ComboAssemblyBuilder.svelte";
  import { buildFinalTransform } from "$lib/assembly";
  import {
    baseProductGroupsData,
    productGroupsData,
    runData,
    csysData,
    assembliesData as sharedAssembliesData,
    projectPlans as sharedProjectPlans,
    selectedProjectPlanId as sharedSelectedProjectPlanId,
    selectedRunIdStore as sharedSelectedRunIdStore,
    usageCounts as sharedUsageCounts,
    loading,
    error,
    currentProjectId,
  } from "$lib/stores/project-data";

  // Get data from page load
  let { data }: { data: PageData } = $props();
  const {
    projects: allProjects,
    planId: serverPlanId,
    project: serverProjectId,
    runId: serverRunId,
  } = data;

  // Use shared stores but keep local aliases for backwards compatibility
  const projectPlans = sharedProjectPlans;
  const selectedProjectPlanId = sharedSelectedProjectPlanId;
  const selectedRunIdStore = sharedSelectedRunIdStore;
  const usageCounts = sharedUsageCounts;
  const expandedGroups = writable<Record<string, boolean>>({});
  const searchQuery = writable<string>("");
  const selectedFilter = writable<string>("");
  const fetchingCsys = writable<Record<string, boolean>>({});
  const fetchingConfigCsys = writable<Record<string, boolean>>({});

  // Set project configurations visibility to true by default
  const showOnlyProjectConfigs = writable<boolean>(true);

  // === NEW: toggle to show only product-groups with missing CSYS ===
  const showOnlyMissingCsys = writable<boolean>(false);
  // React to url param ?onlyMissingCsys=true
  const onlyMissingCsysParam = derived(
    page,
    ($page) => $page.url.searchParams.get("onlyMissingCsys") === "true"
  );

  // Optional project id param
  const projectIdParam = derived(
    page,
    ($page) => $page.url.searchParams.get("project") || null
  );

  // Optional plan id param for pre-selecting project plan
  const planIdParam = derived(
    page,
    ($page) => $page.url.searchParams.get("planId") || null
  );

  // Optional run id param for direct run ID entry
  const runIdParam = derived(
    page,
    ($page) => $page.url.searchParams.get("runid") || null
  );

  // Template mode: hide selectors when planId param is present
  const isTemplateMode = derived([planIdParam], ([$planIdParam]) =>
    Boolean($planIdParam)
  );

  // Run ID mode: hide selectors when runid param is present
  const isRunIdMode = derived([runIdParam], ([$runIdParam]) =>
    Boolean($runIdParam)
  );

  // Hide selectors in either template mode or runId mode
  const shouldHideSelectors = derived(
    [isTemplateMode, isRunIdMode],
    ([$isTemplateMode, $isRunIdMode]) => $isTemplateMode || $isRunIdMode
  );

  // Derived store for current project data
  const currentProject = derived([projectIdParam], ([$projectIdParam]) => {
    if (!$projectIdParam) return null;
    return allProjects.find((p) => p.projectId === $projectIdParam) || null;
  });

  // Derived store for current project plan data
  const currentProjectPlan = derived(
    [selectedProjectPlanId, projectPlans],
    ([$selectedProjectPlanId, $projectPlans]) => {
      if (!$selectedProjectPlanId || !$projectPlans) return null;
      return $projectPlans.find((p) => p.id === $selectedProjectPlanId) || null;
    }
  );

  // State for showing/hiding run ID
  let showRunId = $state(false);

  // Add template project state and Template Mode toggle
  const templateProject = writable<import("$lib/types").TemplateProject | null>(
    null
  );
  const templateMode = writable<boolean>(false);

  async function fetchTemplateProject() {
    try {
      const project = get(currentProject);
      if (!project?.projectId) {
        templateProject.set(null);
        return;
      }
      const resp = await fetch("/api/template-projects");
      const list = await resp.json();
      const matches = (Array.isArray(list) ? list : []).filter(
        (t: any) =>
          t.projectId === project.projectId &&
          Array.isArray(t.generatedAssemblies) &&
          t.generatedAssemblies.length > 0
      );
      if (matches.length > 0) {
        matches.sort(
          (a: any, b: any) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        templateProject.set(matches[0]);
        const viewParam = get(page).url.searchParams.get("view");
        if (viewParam === "template") templateMode.set(true);
      } else {
        templateProject.set(null);
      }
    } catch (err) {
      console.error("[TemplateProject] load failed", err);
      templateProject.set(null);
    }
  }

  // If Template Mode is enabled, collapse the product groups table to show the builder view
  $effect(() => {
    if ($templateMode) {
      showProductGroupsTable.set(false);
    }
  });

  // Store for tracking usage counts (using shared store)

  // Derived store to track configuration usage (exact matches only)
  const configUsageCounts = derived(runData, ($runData) => {
    const counts: Record<
      string,
      {
        total: number;
        direct: number;
        partRecipe: number;
        items: string[];
        directItems: string[];
        partRecipeItems: string[];
      }
    > = {};

    if ($runData?.data?.data?.outputs) {
      $runData.data.data.outputs.forEach((output: any) => {
        // Check direct productGroup
        const pgData = output.properties?.productGroup;
        if (pgData && typeof pgData.itemRevision === "string") {
          const key = pgData.itemRevision; // exact key
          if (!counts[key])
            counts[key] = {
              total: 0,
              direct: 0,
              partRecipe: 0,
              items: [],
              directItems: [],
              partRecipeItems: [],
            };
          counts[key].total += 1;
          counts[key].direct += 1;
          counts[key].items.push(output.properties.name);
          counts[key].directItems.push(output.properties.name);
        }

        // Check productGroups within partRecipe children
        const recipeChildren = output.properties?.partRecipe?.children;
        if (Array.isArray(recipeChildren)) {
          recipeChildren.forEach((child: any) => {
            const childPgData = child.properties?.productGroup;
            if (childPgData && typeof childPgData.itemRevision === "string") {
              const key = childPgData.itemRevision; // exact key
              if (!counts[key])
                counts[key] = {
                  total: 0,
                  direct: 0,
                  partRecipe: 0,
                  items: [],
                  directItems: [],
                  partRecipeItems: [],
                };
              counts[key].total += 1;
              counts[key].partRecipe += 1;
              counts[key].items.push(
                child.properties?.name || output.properties?.name
              );
              counts[key].partRecipeItems.push(
                child.properties?.name || output.properties?.name
              );
            }
          });
        }
      });
    }

    return counts;
  });

  // Derived store for filtered product groups
  const filteredProductGroups = derived(
    [
      productGroupsData,
      searchQuery,
      runData,
      selectedFilter,
      usageCounts,
      showOnlyMissingCsys,
      csysData,
    ],
    ([
      $productGroupsData,
      $searchQuery,
      $runData,
      $selectedFilter,
      $usageCounts,
      $showOnlyMissingCsys,
      $csysData,
    ]) => {
      if (!$productGroupsData?.datatypes?.productGroup) return [];

      // Convert product groups object to sorted array of [name, data] entries
      const entries = Object.entries(
        $productGroupsData.datatypes.productGroup
      ).sort(([nameA], [nameB]) => nameA.localeCompare(nameB));

      // Filter by run data if project filter selected and we have run data
      let filtered = entries;
      if ($selectedFilter && Object.keys($usageCounts).length > 0) {
        filtered = entries.filter(([name, _]) => {
          return $usageCounts[name] !== undefined;
        });
      }

      // If user requested to see only groups missing CSYS, filter here
      if ($showOnlyMissingCsys) {
        filtered = filtered.filter(([name, data]) => {
          const status = getCsysStatus(name, data);
          return status.status === "no-data";
        });
      }

      // If no search query, return filtered results
      if (!$searchQuery.trim()) return filtered;

      // Further filter by search query
      const lowerQuery = $searchQuery.toLowerCase().trim();
      return filtered.filter(([name, data]) => {
        const searchableContent = [
          name,
          data.content?.description,
          data.content?.system,
          data.content?.prefix,
          data.createdBy,
        ].map((item) => (item || "").toLowerCase());

        return searchableContent.some((content) =>
          content.includes(lowerQuery)
        );
      });
    }
  );

  // Derived stores for counts
  const filteredCount = derived(
    filteredProductGroups,
    ($groups) => $groups.length
  );
  const totalCount = derived(productGroupsData, ($data) =>
    $data?.datatypes?.productGroup
      ? Object.keys($data.datatypes.productGroup).length
      : 0
  );

  // Use shared assemblies store
  const assembliesData = sharedAssembliesData;

  // Add new store for tracking building state
  const buildingAssembly = writable<Record<string, boolean>>({});

  // Add new store for tracking push-to-parent assembly state
  const pushingAssembly = writable<Record<number, boolean>>({});

  // Add new store for build modal
  const showBuildModal = writable(false);
  const buildModalItems = writable<ModalOperationItem[]>([]);
  const buildingProductGroup = writable<string | null>(null);
  // NEW: optional send-into-template controls for build modal
  const allowSendIntoAssembly = writable<boolean>(false);
  const templateTargetInfoForModal = writable<{
    name?: string;
    teamcenterID?: string;
    revision?: string;
  } | null>(null);

  // NEW: template assembly content viewing
  const showTemplateContentModal = writable<boolean>(false);
  const templateContentData = writable<any>(null);
  const loadingTemplateContent = writable<boolean>(false);

  // Add new stores for fetch modal
  const showFetchModal = writable(false);
  const fetchModalItems = writable<ModalOperationItem[]>([]);
  const fetchingProductGroup = writable<string | null>(null);

  // Store run revisions
  const runRevisions = writable<any[]>([]);

  // Add new store for no run data modal
  const showNoRunDataModal = writable(false);
  const overrideRunId = writable<string | null>(null);

  // Track the most recent run fetch so stale responses don't overwrite new ones
  let latestRunRequestToken = 0;

  // Track which product groups we have already loaded full assemblies for
  const loadedAssemblyGroups: Set<string> = new Set();

  // Add new store for comparison assembly
  const comparisonAssemblyId = writable<string | null>(null);
  const comparisonAssemblyData = writable<any | null>(null);

  // Add new writable stores after other store declarations
  const showBatchBuildModal = writable(false);
  const batchBuildLoading = writable(false);

  // Filename from URL param with instabom prefix
  // COMMENTED OUT: Removing instabom run functionality
  // const filenameParam = derived(page, ($page) => {
  //   const file = $page.url.searchParams.get("file");
  //   return file ? `instabom\\${file}` : null;
  // });
  const filenameParam = derived(page, ($page) => null);

  // Track last synced missing CSYS hash to avoid redundant updates
  let lastSyncedMissingHash: string | null = null;

  // Add new store for table visibility
  const showProductGroupsTable = writable<boolean>(true);

  // Set selectedFilter when project is available
  $effect(() => {
    if ($currentProject?.projectId) {
      selectedFilter.set($currentProject.projectId);
    }
  });

  // Add effect to refetch data when URL params change
  $effect(() => {
    const projectId = $projectIdParam;
    const filename = $filenameParam;
    const planId = $planIdParam;

    // Only refetch if we don't already have server-provided data or if params actually changed
    const shouldRefetch =
      (projectId || filename) && !(serverPlanId && serverProjectId); // Don't refetch if we have server data

    if (shouldRefetch) {
      console.log("[PGD] Refetching data due to URL param changes:", {
        projectId,
        filename,
        planId,
      });
      loading.set(true);
      Promise.all([
        fetchProductGroups(),
        // fetchRunRevisions(), // COMMENTED OUT: Removing instabom run functionality
        fetchCsysData(),
        fetchAssemblies(),
        // Only refetch project plans if we don't have a specific server-provided plan
        serverPlanId
          ? Promise.resolve()
          : fetchProjectPlans(planId || undefined),
        fetchTemplateProject(),
      ])
        .then(() => {
          const plans = get(projectPlans);
          if (plans && plans.length > 0) {
            // Try to auto-sync project plan with current project
            let targetPlanId = null;
            const currentProj = get(currentProject);

            if (currentProj?.projectId) {
              // Try to find a matching project plan by various patterns
              const projectId = currentProj.projectId.toLowerCase();

              // Look for exact match first
              let matchingPlan = plans.find(
                (p) => p.id.toLowerCase() === projectId
              );

              // If no exact match, try without suffix (e.g., "446-a" -> "446")
              if (!matchingPlan) {
                const baseProjectId = projectId.split("-")[0];
                matchingPlan = plans.find(
                  (p) => p.id.toLowerCase() === baseProjectId
                );
              }

              // If still no match, try with "CS" prefix (e.g., "446" -> "CS446")
              if (!matchingPlan) {
                const baseProjectId = projectId.split("-")[0];
                matchingPlan = plans.find(
                  (p) => p.id.toLowerCase() === `cs${baseProjectId}`
                );
              }

              if (matchingPlan) {
                targetPlanId = matchingPlan.id;
              }
            }

            // Fallback to first plan if no match found
            if (!targetPlanId) {
              targetPlanId = plans[0].id;
            }

            selectedProjectPlanId.set(targetPlanId);
          } else {
            selectedRunIdStore.set(null);
          }
        })
        .finally(() => loading.set(false));
    }
  });

  // Helper to sync missing CSYS list to project metadata
  async function syncProjectMissingCsys() {
    const projectId = get(projectIdParam);
    if (!projectId) return;

    const missingList = collectMissingCsysConfigs();
    const hash = JSON.stringify(missingList);
    if (hash === lastSyncedMissingHash) return;

    // Don't update if no missing configs
    if (missingList.length === 0) return;

    try {
      await fetch("/api/projects", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          metadata: { missingCsys: missingList },
        }),
      });
      lastSyncedMissingHash = hash;
    } catch (err) {
      console.error("Failed to sync missing CSYS to project", err);
    }
  }

  // Effect to reactively sync when data ready
  $effect(() => {
    if ($csysData && $productGroupsData) {
      syncProjectMissingCsys();
    }
  });

  // Watch store and fetch run content on change
  selectedRunIdStore.subscribe((id) => {
    if (id) {
      // Clear previous data immediately so derived stores recompute and UI shows loading state
      runData.set(null);
      fetchRunContent(id);
      localStorage.setItem("pgd_selected_run_id", id);
    }
  });

  // Watch for project plan changes
  selectedProjectPlanId.subscribe((id) => {
    if (id) {
      const plan = get(projectPlans).find((p) => p.id === id);
      if (plan && plan.runId) {
        selectedRunIdStore.set(plan.runId);
      } else {
        selectedRunIdStore.set(null);
      }
    } else {
      selectedRunIdStore.set(null);
    }
  });

  // Helper function to extract revision from configuration key
  function extractRevisionFromKey(configKey: string): string {
    const parts = configKey.split("\\");
    // If the key contains a revision segment, return it; otherwise assume "00"
    return parts.length === 2 && parts[1] !== "" ? parts[1] : "00";
  }

  // Helper function to extract item ID from configuration key
  function extractItemIdFromKey(configKey: string): string {
    const parts = configKey.split("\\");
    return parts.length >= 1 ? parts[0] : "unknown";
  }

  // Modify fetchProductGroupCsys to handle single configuration
  async function fetchProductGroupCsys(
    configurations: any,
    singleConfigId?: string
  ) {
    try {
      console.group("Fetching CSYS for configurations");
      // Log the configurations we're working with
      console.log("Input configurations:", configurations);
      console.log("Current configUsageCounts:", $configUsageCounts);
      console.log("showOnlyProjectConfigs:", $showOnlyProjectConfigs);

      // Filter configurations based on settings
      const projectConfigs = Object.entries(configurations)
        .filter(([configId, _]) => {
          if (singleConfigId) {
            // If fetching for a single config, only match that one
            return configId === singleConfigId;
          } else {
            // For product group level fetch:
            // If showing all configs, include everything
            // If showing only project configs, filter by usage counts
            const isMatch =
              !$showOnlyProjectConfigs || $configUsageCounts[configId];
            console.log(`Checking config ${configId}:`, {
              showOnlyProjectConfigs: $showOnlyProjectConfigs,
              hasUsageCount: !!$configUsageCounts[configId],
              isMatch,
            });
            return isMatch;
          }
        })
        .map(([configId, config]: [string, any]) => {
          const itemId = extractItemIdFromKey(configId);
          const currentRevision = extractRevisionFromKey(configId);
          console.log(`Mapping config ${configId}:`, {
            itemId,
            extractedRevision: currentRevision,
            originalRevision: config.properties?.revision,
          });
          return {
            itemId,
            revision: currentRevision,
            name: config.properties?.name || "Unknown",
          };
        })
        .filter((config) => config.itemId && config.revision);

      console.log("Filtered configs:", projectConfigs);
      console.groupEnd();

      if (projectConfigs.length === 0) {
        console.log("No configurations found");
        toast.error("No valid configurations found to fetch CSYS for");
        return [];
      }

      // Set up modal items
      const modalItems = projectConfigs.map((config) => ({
        itemId: config.itemId,
        name: config.name,
        currentRevision: config.revision,
      }));

      // Reset loading states before showing modal
      if (singleConfigId) {
        fetchingConfigCsys.update((state) => ({
          ...state,
          [singleConfigId]: false,
        }));
      } else {
        const pg = get(fetchingProductGroup);
        if (pg) {
          fetchingCsys.update((state) => ({
            ...state,
            [pg]: false,
          }));
        }
      }

      fetchModalItems.set(modalItems);
      showFetchModal.set(true);

      // Return early - actual fetch will happen after modal confirmation
      return [];
    } catch (err) {
      console.error("Error preparing CSYS fetch:", err);
      toast.error(
        `Error preparing CSYS fetch: ${err instanceof Error ? err.message : String(err)}`
      );
      // Reset loading states on error
      if (singleConfigId) {
        fetchingConfigCsys.update((state) => ({
          ...state,
          [singleConfigId]: false,
        }));
      } else {
        const pgErr = get(fetchingProductGroup);
        if (pgErr) {
          fetchingCsys.update((state) => ({
            ...state,
            [pgErr]: false,
          }));
        }
      }
      return [];
    }
  }

  // Fetch product groups data on component mount
  async function fetchProductGroups() {
    try {
      console.log("[Product Groups] Fetching data...");
      const result = await CoverApi.Postgres.$revs_file_content({
        params: { datatype: "productGroup" },
      });

      if (result.error) {
        error.set(result.error);
        baseProductGroupsData.set(null);
        productGroupsData.set(null);
      } else {
        baseProductGroupsData.set(result.data || result);
        productGroupsData.set(result.data || result);
        error.set(null);
      }
    } catch (err) {
      error.set(err instanceof Error ? err.message : "Unknown error");
      baseProductGroupsData.set(null);
      productGroupsData.set(null);
      console.error("[Product Groups] Error:", err);
    } finally {
      loading.set(false);
    }
  }

  // Fetch project plans
  async function fetchProjectPlans(specificPlanId?: string) {
    try {
      console.log(
        "[Project Plans] Fetching data...",
        specificPlanId ? `for plan: ${specificPlanId}` : "all plans"
      );

      const result = await CoverApi.Postgres.$revs_file_content({
        params: { datatype: "projectPlan" },
      });

      if (result.error) {
        error.set(result.error);
        projectPlans.set([]);
        return;
      }

      const allPlans = Object.entries(result.data.datatypes.projectPlan).map(
        ([key, value]: [string, any]) => {
          // Safely extract runId from buildings object (not array!)
          const buildings = value?.content?.buildings || {};

          // Find the first building that has a run with runId
          let runId = null;
          for (const buildingKey in buildings) {
            const building = buildings[buildingKey];
            if (building?.run?.runId) {
              runId = building.run.runId;
              break;
            }
          }

          return {
            id: key,
            name: key,
            runId,
            content: value?.content, // Include full content for buildTag access
          };
        }
      );

      // If specific plan ID is requested, filter to only that plan
      if (specificPlanId) {
        const specificPlan = allPlans.find(
          (plan) => plan.id === specificPlanId
        );
        if (specificPlan) {
          projectPlans.set([specificPlan]);
          console.log("[Project Plans] Loaded specific plan:", specificPlan.id);
        } else {
          console.warn(
            "[Project Plans] Requested plan not found:",
            specificPlanId
          );
          projectPlans.set([]);
        }
      } else {
        // Load all plans
        projectPlans.set(allPlans);
        console.log("[Project Plans] Loaded all plans:", allPlans.length);
      }

      error.set(null);
    } catch (err) {
      error.set(err instanceof Error ? err.message : "Unknown error");
      projectPlans.set([]);
      console.error("[Project Plans] Error:", err);
    }
  }

  // COMMENTED OUT: Removing instabom run functionality
  // Modify fetchRunRevisions to populate revisions and set default
  // async function fetchRunRevisions() {
  //   try {
  //     const filename = get(filenameParam);
  //     const result = await CoverApi.Postgres.revs_file_revisions({
  //       params: { datatype: "run", filename },
  //     });

  //     // Check if we have valid data with revisions
  //     if (!result.error && result.data?.data && result.data.data.length > 0) {
  //       runRevisions.set(result.data.data);
  //     } else {
  //       // No run data found - show modal only if no planId is specified
  //       const planId = get(planIdParam);
  //       if (!planId) {
  //         showNoRunDataModal.set(true);
  //       }
  //     }
  //   } catch (err) {
  //     console.error("[Run Revisions] Error", err);
  //     // Show modal on error as well, but only if no planId is specified
  //     const planId = get(planIdParam);
  //     if (!planId) {
  //       showNoRunDataModal.set(true);
  //     }
  //   }
  // }

  // Stub function to replace fetchRunRevisions
  async function fetchRunRevisions() {
    // No-op: instabom run functionality removed
    runRevisions.set([]);
  }

  // Fetch run content and ensure only the latest response updates state
  async function fetchRunContent(runId: string) {
    const requestToken = ++latestRunRequestToken;
    try {
      const result = await CoverApi.Bob.run({
        params: {
          id: runId,
          usecase: "cadGeneration",
        },
      });

      // If another fetch started after this one, ignore the stale response
      if (requestToken !== latestRunRequestToken) return;

      runData.set(result);

      // Merge any newer productGroup/config information coming from this run
      if (result?.data?.data?.outputs) {
        integrateRunProductGroups(result.data.data.outputs);
      }
    } catch (err) {
      console.error("[Run Content] Error:", err);
    }
  }

  // Fetch CSYS data
  async function fetchCsysData() {
    try {
      const response = await fetch("/api/db");
      const data = await response.json();
      if (data.error) {
        console.error("[CSYS] Error:", data.error);
        csysData.set(null);
      } else {
        csysData.set(data);
      }
    } catch (err) {
      console.error("[CSYS] Error:", err);
      csysData.set(null);
    }
  }

  // Add function to fetch assemblies
  async function fetchAssemblies() {
    try {
      const projectId = get(projectIdParam);
      const url = projectId
        ? `/api/db/assemblies?projectId=${encodeURIComponent(projectId)}`
        : "/api/db/assemblies";

      const response = await fetch(url);
      const data = await response.json();
      assembliesData.set(data);
    } catch (err) {
      console.error("[Assemblies] Error:", err);
      assembliesData.set([]);
    }
  }

  // Add function to collect missing CSYS configurations
  function collectMissingCsysConfigs() {
    const missingConfigs: Array<{
      tcId: string;
      productGroup: string;
      revision: string;
      configName: string;
      status: string;
    }> = [];

    if (!$productGroupsData?.datatypes?.productGroup || !$csysData) {
      return missingConfigs;
    }

    // Iterate through all product groups
    Object.entries($productGroupsData.datatypes.productGroup).forEach(
      ([pgName, pgData]: [string, any]) => {
        const configurations = pgData.content?.configurations || {};

        // Check each configuration
        Object.entries(configurations).forEach(
          ([configId, config]: [string, any]) => {
            // Apply filter based on current view mode
            if ($showOnlyProjectConfigs && !$configUsageCounts[configId]) {
              return; // Skip non-project configs when in project-only mode
            }

            const itemId = extractItemIdFromKey(configId);
            const revision = extractRevisionFromKey(configId);
            const status = getConfigCsysStatus(itemId, revision);

            // Only include configs that don't have CSYS data
            if (status.status === "no-data") {
              missingConfigs.push({
                tcId: itemId,
                productGroup: pgName,
                revision: revision,
                configName: config.properties?.configName || configId,
                status: status.label,
              });
            }
          }
        );
      }
    );

    return missingConfigs;
  }

  // Fetch all assemblies for a specific product group (called on hover)
  async function fetchAssembliesForGroup(productGroup: string) {
    // Avoid duplicate network requests for the same group
    if (loadedAssemblyGroups.has(productGroup)) return;

    try {
      const projectId = get(projectIdParam);
      const url = `/api/db/assemblies?productGroup=${encodeURIComponent(productGroup)}${
        projectId ? `&projectId=${encodeURIComponent(projectId)}` : ""
      }`;

      const response = await fetch(url);
      const data = await response.json();

      assembliesData.update((existing) => {
        // Remove any previously stored assemblies for this group then merge
        const filtered = existing.filter(
          (a) => a.productGroup !== productGroup
        );
        return [...filtered, ...data];
      });

      loadedAssemblyGroups.add(productGroup);
    } catch (err) {
      console.error(
        `[Assemblies] Error fetching for group ${productGroup}:`,
        err
      );
    }
  }

  // Toggle expansion state for a product group
  function toggleGroup(groupName: string) {
    expandedGroups.update(($groups) => ({
      ...$groups,
      [groupName]: !$groups[groupName],
    }));
  }

  // Format JSON for display
  function formatJson(obj: any) {
    return JSON.stringify(obj, null, 2);
  }

  // Modify onMount to include assemblies fetch
  onMount(async () => {
    // Use server-provided planId if available, otherwise use URL param
    const targetPlanId = serverPlanId || get(planIdParam);

    // Determine project ID from server data or URL params
    const targetProjectId = serverProjectId || get(projectIdParam);

    // Use server-provided runId if available, otherwise use URL param
    const targetRunId = serverRunId || get(runIdParam);

    console.log("[PGD] Initializing with:", {
      targetPlanId,
      targetProjectId,
      targetRunId,
    });

    await Promise.all([
      fetchProductGroups(),
      // fetchRunRevisions(), // COMMENTED OUT: Removing instabom run functionality
      fetchCsysData(),
      fetchAssemblies(),
      // Only fetch specific project plan if planId is provided
      targetPlanId ? fetchProjectPlans(targetPlanId) : fetchProjectPlans(),
      fetchTemplateProject(),
    ]);

    // Set selected project plan if planId is provided
    if (targetPlanId) {
      selectedProjectPlanId.set(targetPlanId);
      console.log("[PGD] Pre-selected project plan:", targetPlanId);
    }

    // Set current project if provided
    if (targetProjectId) {
      currentProjectId.set(targetProjectId);
    }

    // Set override run ID if provided
    if (targetRunId) {
      selectedRunIdStore.set(targetRunId);
      console.log("[PGD] Pre-set override run ID:", targetRunId);
    }

    // Initialise missing-CSYS filter based on URL or project context
    // const initialMissing =
    //   get(onlyMissingCsysParam) || get(projectIdParam) !== null;
    // showOnlyMissingCsys.set(initialMissing);
  });

  // Helper function to get CSYS status
  function getCsysStatus(productGroupName: string, data: any) {
    if (!$csysData) return { status: "no-data", label: "No Data" };

    // Get configurations based on current view mode
    const configurations = data?.content?.configurations || {};
    const relevantConfigs = Object.entries(configurations)
      .filter(
        ([configId, _]) =>
          // If showing all configs, include everything
          // If showing only project configs, filter by usage counts
          !$showOnlyProjectConfigs || $configUsageCounts[configId]
      )
      .map(([configId, _]) => ({
        itemId: extractItemIdFromKey(configId),
      }))
      .filter((config) => config.itemId);

    if (relevantConfigs.length === 0) {
      return { status: "no-data", label: "No Data" };
    }

    const allRelevantConfigsFinalized = relevantConfigs.every((config) => {
      return $csysData.some(
        (entry) => entry.itemId === config.itemId && entry.finalized
      );
    });

    if (allRelevantConfigsFinalized) {
      return { status: "finalized", label: "Locked" };
    }

    const allRelevantConfigsHaveCsys = relevantConfigs.every((config) => {
      const hasCsys = $csysData.some((entry) => entry.itemId === config.itemId);
      return hasCsys;
    });

    if (allRelevantConfigsHaveCsys) {
      return { status: "saved", label: "Complete" };
    }

    // If we get here, some configs don't have CSYS data
    return { status: "no-data", label: "No Data" };
  }

  // Helper function to get CSYS status for a specific configuration
  function getConfigCsysStatus(itemId: string, revision: string) {
    if (!$csysData) return { status: "no-data", label: "NO CSYS" };

    // First try to find exact match
    const exactMatch = $csysData.find(
      (entry: any) => entry.itemId === itemId && entry.revision === revision
    );
    if (exactMatch) {
      if (exactMatch.finalized) {
        return {
          status: "finalized",
          label: "Finalized",
          metadata: exactMatch.data || {},
          isExactMatch: true,
          id: exactMatch.id,
        };
      }
      return {
        status: "saved",
        label: "CSYS OK",
        metadata: exactMatch.data || {},
        isExactMatch: true,
        id: exactMatch.id,
      };
    }

    // If no exact match, look for the most recent revision of this item
    const futureRevision = $csysData
      .filter((entry: any) => entry.itemId === itemId)
      .sort((a: any, b: any) => {
        // Sort by revision number (descending) to get most recent
        const revA = parseInt(a.revision || "0", 10);
        const revB = parseInt(b.revision || "0", 10);
        return revB - revA;
      })[0];
    if (futureRevision) {
      if (futureRevision.finalized) {
        return {
          status: "finalized",
          label: "Finalized",
          metadata: futureRevision.data || {},
          isExactMatch: false,
          id: futureRevision.id,
        };
      }
      return {
        status: "partial",
        label: `CSYS Rev ${futureRevision.revision}`,
        metadata: futureRevision.data || {},
        isExactMatch: false,
        id: futureRevision.id,
      };
    }

    return { status: "no-data", label: "NO CSYS" };
  }

  // Helper function to check if product group is part of a combo assembly
  function isProductGroupPartOfCombo(groupData: any): boolean {
    return Boolean(groupData?.content?.comboAssembly);
  }

  // Mapping from comboAssembly key to canonical assembly name (mirrors ComboAssemblyBuilder)
  const comboAssemblyMap: Record<string, string> = {
    ACElectricalCombo: "AC ELECTRICAL COMBO ASM",
    HVACCondensateCombo: "HVAC CONDENSATE COMBO ASM",
    HVACDuctCombo: "HVAC DUCT COMBO ASM",
    HVACRefrigerantCombo: "HVAC REFRIGERANT COMBO ASM",
    bathCombo: "BATH COMBO ASM",
    ceilingCombo: "CEILING COMBO ASM",
    closetCombo: "CLOSET COMBO ASM",
    deckCombo: "DECK COMBO ASM",
    facadeCombo: "FACADE COMBO ASM",
    finishFloorCombo: "FINISH FLOOR COMBO ASM",
    fireSprinklerCombo: "FIRE SPRINKLER COMBO ASM",
    fndAdapterCombo: "FDN ADAPTER COMBO ASM",
    foundationCombo: "FOUNDATION COMBO ASM",
    hSystemGroundCombo: "HSYSTEM GROUND COMBO ASM",
    hSystemRoofCombo: "HSYSTEM ROOF COMBO ASM",
    interiorFenestrationCombo: "FENESTRATION INTERIOR COMBO ASM",
    kitchenCombo: "KITCHEN COMBO ASM",
    mechClosetCombo: "MECH CLOSET COMBO ASM",
    mechDeckCombo: "MECH DECK COMBO ASM",
    roofCombo: "ROOFING COMBO ASM",
    siteUtilitiesCombo: "SITE UTILITIES COMBO ASM",
    supplyPlumbingCombo: "SUPPLY PLUMBING COMBO ASM",
    unplacedItemsCombo: "UNPLACED ITEMS COMBO ASM",
    vSystemExteriorCombo: "VSYSTEM EXTERIOR COMBO ASM",
    vSystemInteriorCombo: "VSYSTEM INTERIOR COMBO ASM",
    wallTileCombo: "WALL TILE COMBO ASM",
    wastePlumbingCombo: "WASTE PLUMBING COMBO ASM",
  };

  function resolveComboAssemblyName(
    comboKey?: string,
    providedName?: string
  ): string {
    if (comboKey && comboAssemblyMap[comboKey])
      return comboAssemblyMap[comboKey];
    if (providedName) return providedName;
    return comboKey || "Unknown Combo";
  }

  function findTemplateComboAssemblyForGroup(groupData: any) {
    const comboKey = groupData?.content?.comboAssembly;
    const comboName = groupData?.content?.comboAssemblyName;
    const targetName = resolveComboAssemblyName(comboKey, comboName);
    const tpl = get(templateProject);

    console.log("[DEBUG] Finding template combo assembly:", {
      comboKey,
      comboName,
      targetName,
      hasTemplateProject: !!tpl,
      hasGeneratedAssemblies: !!tpl?.generatedAssemblies,
      assemblyCount: tpl?.generatedAssemblies?.length || 0,
      assemblyNames: tpl?.generatedAssemblies?.map((a) => a.name) || [],
    });

    if (!tpl?.generatedAssemblies) return null;
    return (
      tpl.generatedAssemblies.find(
        (a: any) =>
          a.type === "combo" &&
          (a.name === targetName || a.name.startsWith(`${targetName},`))
      ) || null
    );
  }

  // Function to view template assembly contents
  async function handleViewTemplateAssembly(groupData: any) {
    const target = findTemplateComboAssemblyForGroup(groupData);
    if (!target?.teamcenterID) {
      toast.error("No template assembly found for this product group");
      return;
    }

    try {
      loadingTemplateContent.set(true);

      // Fetch assembly structure from Atlantis API
      const response = await fetch(
        `/api/atlantis/assembly-structure?itemId=${target.teamcenterID}&revision=${target.revision || "00"}`
      );

      if (!response.ok) {
        throw new Error(
          `Failed to fetch assembly structure: ${response.status} ${response.statusText}`
        );
      }

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || "Failed to fetch assembly structure");
      }

      templateContentData.set({
        target,
        structure: data.data,
        fetchedAt: new Date().toISOString(),
      });

      showTemplateContentModal.set(true);
    } catch (error) {
      console.error("Failed to fetch template assembly content:", error);
      toast.error(
        `Failed to fetch template assembly: ${error instanceof Error ? error.message : String(error)}`
      );
    } finally {
      loadingTemplateContent.set(false);
    }
  }

  // Modify build assembly function
  async function handleBuildAssembly(groupName: string, groupData: any) {
    try {
      // Get configurations used DIRECTLY in the run (not in part recipes)
      const directlyUsedConfigs = new Set();
      $runData?.data?.data?.outputs?.forEach((output: any) => {
        // Only check direct productGroup, skip partRecipe children
        if (output.properties?.productGroup?.itemRevision) {
          directlyUsedConfigs.add(output.properties.productGroup.itemRevision);
        }
      });

      // Prepare items for the modal, but only those used directly in the run
      const items = Object.entries(groupData.content.configurations)
        .filter(([configId, _]) => directlyUsedConfigs.has(configId))
        .map(([configId, config]: [string, any]) => {
          const itemId = extractItemIdFromKey(configId);
          const pgRevision = extractRevisionFromKey(configId);

          // Prefer revision stored in CSYS (if any) so placement matrix matches
          // Get the most recent CSYS entry for this item ID
          const csysEntry = $csysData
            ?.filter((e: any) => e.itemId === itemId)
            .sort((a: any, b: any) => {
              // Sort by revision number (descending) to get most recent
              const revA = parseInt(a.revision || "0", 10);
              const revB = parseInt(b.revision || "0", 10);
              return revB - revA;
            })[0];
          const effectiveRevision: string = csysEntry?.revision ?? pgRevision;

          // If we picked the CSYS revision, disable auto-increment so we actually
          // place that exact revision. Otherwise keep previous behaviour.
          const fromCsys = csysEntry?.revision !== undefined;

          return {
            itemId,
            name: config.properties?.name || "Unknown",
            currentRevision: effectiveRevision,
            useNextRevision: fromCsys ? false : true,
            newRevision: fromCsys
              ? undefined
              : String(Number(effectiveRevision) + 1).padStart(2, "0"),
            revisionSource: fromCsys ? "csys" : "config",
          };
        });

      if (items.length === 0) {
        // Check if there are any configs used only in part recipes
        const recipeOnlyConfigs = Object.entries(
          groupData.content.configurations
        ).filter(([configId, _]) => {
          const usage = $configUsageCounts[configId];
          return usage && usage.partRecipe > 0 && usage.direct === 0;
        });

        if (recipeOnlyConfigs.length > 0) {
          toast.error(
            `This product group is only used within part recipes (${recipeOnlyConfigs.length} configs). Part recipes will build their own assemblies.`
          );
        } else {
          toast.error(
            "No configurations from this product group are used directly in the run"
          );
        }
        return;
      }

      // If this PG belongs to a combo, enable optional send-into-template in modal
      console.log("[DEBUG] Checking combo assembly for:", groupName, {
        isPartOfCombo: isProductGroupPartOfCombo(groupData),
        comboAssembly: groupData?.content?.comboAssembly,
        comboAssemblyName: groupData?.content?.comboAssemblyName,
      });

      if (isProductGroupPartOfCombo(groupData)) {
        const target = findTemplateComboAssemblyForGroup(groupData);
        console.log("[DEBUG] Template target found:", target);

        if (target?.teamcenterID) {
          allowSendIntoAssembly.set(true);
          templateTargetInfoForModal.set({
            name: target.name,
            teamcenterID: target.teamcenterID,
            revision: target.revision,
          });
          console.log("[DEBUG] Enabled send into assembly option");
        } else {
          allowSendIntoAssembly.set(false);
          templateTargetInfoForModal.set(null);
          console.log(
            "[DEBUG] No template target found - disabled send into assembly"
          );
        }
      } else {
        allowSendIntoAssembly.set(false);
        templateTargetInfoForModal.set(null);
        console.log("[DEBUG] Not part of combo - disabled send into assembly");
      }

      buildModalItems.set(items);
      buildingProductGroup.set(groupName);
      showBuildModal.set(true);
    } catch (err) {
      console.error("Build assembly preparation failed", err);
      toast.error(
        `Failed to prepare build: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // Add new function to handle modal confirmation
  async function handleBuildConfirm(
    event: CustomEvent<{
      items: Array<any>;
      notes: string;
      sendIntoAssembly?: boolean;
    }>
  ) {
    const groupName = $buildingProductGroup;
    if (!groupName) return;

    try {
      buildingAssembly.update((state) => ({ ...state, [groupName]: true }));
      const outputs = $runData?.data?.data?.outputs ?? [];
      const csysEntriesRaw = $csysData ?? [];

      // Create a map of itemId to new revision
      const revisionMap = new Map(
        event.detail.items.map((item) => [
          item.itemId,
          item.useNextRevision
            ? String(Number(item.currentRevision) + 1).padStart(2, "0")
            : item.newRevision || item.currentRevision,
        ])
      );

      // If requested, insert directly into template assembly using full CSYS transforms
      if (event.detail.sendIntoAssembly) {
        const targetInfo = get(templateTargetInfoForModal);
        if (!targetInfo?.teamcenterID) {
          toast.error("No template target found for this product group");
          return;
        }

        // Build PGD map for transforms
        const pgMap: Record<string, any> = {};
        (csysEntriesRaw as any[]).forEach((e: any) => {
          if (e?.itemId && e?.revision && e?.data) {
            pgMap[`${e.itemId}:${e.revision}`] = e.data;
          }
        });

        // Collect parts for this product group using EXACT same logic as buildAndSendAssembly
        const parts: Array<{
          itemId: string;
          revision: string;
          xform: number[];
        }> = [];

        console.log(
          `[PATCH] Processing ${outputs.length} outputs for product group: ${groupName}`
        );

        for (const output of outputs as any[]) {
          // Get product group data - prefer root level, fallback to properties
          const productGroup =
            output.productGroup || output.properties?.productGroup;

          // Only include items belonging to the chosen product-group filename
          if (productGroup?.filename !== groupName) {
            continue;
          }

          // ------------------------------------------------------------------
          // Derive itemId / revision – favour the reliable itemRevision string
          // ------------------------------------------------------------------

          let itemId: string | undefined;
          let revision: string | undefined;

          // 1) Attempt to parse `itemRevision` (e.g. "009494\02" or "009494:02")
          const itemRevision = productGroup?.itemRevision;
          if (itemRevision) {
            console.log("Parsing itemRevision:", itemRevision);
            const match = itemRevision.match(/^(\d+)[:\\](\d+)$/);
            if (match) {
              itemId = match[1];
              revision = match[2];
              console.log(
                "Parsed from itemRevision - itemId:",
                itemId,
                "revision:",
                revision
              );
            } else {
              console.warn("Could not parse itemRevision:", itemRevision);
            }
          }

          // 2) Fallbacks if parse failed
          if (!itemId) {
            itemId = output.itemId || productGroup?.itemId;
          }
          if (!revision) {
            revision = output.revision || productGroup?.revision;
          }

          console.log(
            "Resolved identifiers - itemId:",
            itemId,
            "revision:",
            revision
          );

          // Check if we have a custom revision for this item
          const customRevision = revisionMap.get(itemId ?? "");
          if (customRevision) {
            console.log(
              `Using custom revision for ${itemId}: ${customRevision}`
            );
            revision = customRevision;
          }

          // Guard against unresolved identifiers
          if (!itemId || !revision) {
            console.warn("Skipping output - missing itemId/revision:", output);
            continue;
          }

          const xform = buildFinalTransform(
            output as any,
            itemId,
            revision,
            pgMap
          );
          if (!xform) continue;

          console.table({
            itemId,
            revision,
            rotation: output.rotation ?? output.properties?.rotation ?? 0,
            hasPg: `${itemId}:${revision}` in pgMap,
            usedAltKey:
              `${itemId}:${String(Number(revision) + 1).padStart(2, "0")}` in
                pgMap && !(`${itemId}:${revision}` in pgMap),
            geometryType: output.geometry?.type,
            xform_sample: `[${xform[0].toFixed(1)}, ${xform[1].toFixed(
              1
            )}, ${xform[3].toFixed(1)}, ${xform[4].toFixed(1)}, ${xform[5].toFixed(
              1
            )}, ${xform[7].toFixed(1)}...]`,
          });

          parts.push({ itemId, revision, xform });
        }

        if (parts.length === 0) {
          toast.error("No parts available to insert for this product group");
          return;
        }

        console.log(
          `[PATCH] Inserting ${parts.length} parts into template assembly ${targetInfo.teamcenterID} (${targetInfo.name})`
        );
        console.log("[PATCH] Parts to insert:", parts);

        const patchPayload = {
          assemblyItemId: targetInfo.teamcenterID,
          assemblyRevision: targetInfo.revision ?? "00",
          parts,
        };

        console.log(
          "[PATCH] Full payload:",
          JSON.stringify(patchPayload, null, 2)
        );

        const patchResp = await CoverApi.Atlantis.assembly({
          body: patchPayload,
        });

        if (patchResp.error) {
          throw new Error(patchResp.error);
        }

        toast.success(
          `Successfully inserted ${parts.length} parts into ${targetInfo.name} (TC: ${targetInfo.teamcenterID})`
        );
        await fetchAssemblies();
        return;
      }

      const resp = await buildAndSendAssembly(
        groupName,
        event.detail.notes ||
          `Generated from PGD page – ${new Date().toISOString()}`,
        groupName,
        outputs as any,
        csysEntriesRaw,
        { revisionMap },
        $currentProject?.projectId,
        true
      );

      if (!resp.ok) {
        const text = await resp.text();
        toast.error(`Assembly API error (${resp.status}): ${text}`);
        return;
      }

      toast.success("Assembly built successfully");
      await fetchAssemblies();
    } catch (err) {
      console.error("Build assembly failed", err);
      toast.error(
        `Build assembly failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      buildingAssembly.update((state) => ({ ...state, [groupName]: false }));
      showBuildModal.set(false);
      buildingProductGroup.set(null);
      allowSendIntoAssembly.set(false);
      templateTargetInfoForModal.set(null);
    }
  }

  // Add helper function to filter assemblies by product group
  function getAssembliesForProductGroup(productGroup: string) {
    console.log("Getting assemblies for product group:", productGroup);
    // No need to filter by projectId here as it's handled by the server
    const assemblies =
      $assembliesData?.filter((a) => a.productGroup === productGroup) ?? [];
    console.log("Found assemblies:", assemblies);
    return assemblies;
  }

  // Add new function to handle fetch modal confirmation
  async function handleFetchConfirm(event: CustomEvent<{ items: Array<any> }>) {
    const groupName = $fetchingProductGroup;
    if (!groupName) return;

    try {
      // Set loading state when actually starting the fetch
      fetchingCsys.update((state) => ({
        ...state,
        [groupName]: true,
      }));

      const results = await Promise.all(
        event.detail.items.map((item) =>
          getPartProperties(
            item.itemId,
            item.newRevision || item.currentRevision,
            ["csys"]
          )
        )
      );

      // Check for errors and missing PGD CSYS in results
      const errors = results
        .filter((result) => !result.data?.success)
        .map((result) => {
          if (result.data?.errors) {
            return Object.entries(result.data.errors)
              .map(([key, message]) => `${key}: ${message}`)
              .join("\n");
          }
          return result.error || "Unknown error occurred";
        });

      // Check for missing PGD CSYS
      const missingPgdWarnings = results
        .filter((result) => result.data?.success && result.data?.data)
        .map((result) => {
          const itemId = Object.keys(result.data.data)[0];
          const csysArray = result.data.data[itemId];

          if (
            !csysArray.some((csys: { name: string }) => csys.name === "PGD")
          ) {
            return `${itemId}: CSYS found but no PGD-named coordinate system. Autogen will NOT correctly place this item.`;
          }
          return null;
        })
        .filter(Boolean);

      if (errors.length > 0) {
        // Display each error as a separate toast
        errors.forEach((error) => {
          toast.error(error);
        });
      }

      if (missingPgdWarnings.length > 0) {
        // Display warnings for missing PGD CSYS
        (missingPgdWarnings as string[]).forEach((warning) => {
          toast.warning(warning as string, {
            duration: 6000, // Show warning for longer
          });
        });
      }

      // Update CSYS data store with new results
      const successfulResults = results.filter(
        (result) => result.data?.success && !result.error
      );

      if (successfulResults.length > 0) {
        // Fetch fresh CSYS data from database to update the store
        const response = await fetch("/api/db");
        const freshData = await response.json();
        if (!response.ok) {
          console.error("Error fetching updated CSYS data:", freshData);
          toast.error("Error updating CSYS data");
        } else {
          csysData.set(freshData);
          if (successfulResults.length === event.detail.items.length) {
            if (missingPgdWarnings.length === 0) {
              toast.success("CSYS data updated successfully");
            } else {
              console.log(missingPgdWarnings);
            }
          } else {
            toast.success(
              `Updated CSYS data for ${successfulResults.length} of ${event.detail.items.length} items`
            );
          }
        }
      }

      showFetchModal.set(false);
      return results;
    } catch (err) {
      console.error("Error fetching CSYS:", err);
      toast.error(
        `Error fetching CSYS: ${err instanceof Error ? err.message : String(err)}`
      );
      return [];
    } finally {
      // Reset loading state after fetch completes
      fetchingCsys.update((state) => ({
        ...state,
        [groupName]: false,
      }));

      fetchingProductGroup.set(null);
    }
  }

  // Helper to integrate/overlay productGroup data from run outputs into our cached productGroupsData
  function integrateRunProductGroups(outputs: any[]) {
    if (!outputs || outputs.length === 0) return;

    const base = get(baseProductGroupsData);
    if (!base?.datatypes?.productGroup) return;

    // Deep-clone base so we can safely mutate
    const merged: any = structuredClone(base);

    outputs.forEach((out) => {
      // Process direct productGroup
      const pgOut = out?.properties?.productGroup;
      if (pgOut && pgOut.itemRevision && pgOut.filename) {
        processProductGroup(pgOut, merged, out);
      }

      // Process productGroups within partRecipe children
      const recipeChildren = out?.properties?.partRecipe?.children;
      if (Array.isArray(recipeChildren)) {
        recipeChildren.forEach((child) => {
          const childPgOut = child?.properties?.productGroup;
          if (childPgOut && childPgOut.itemRevision && childPgOut.filename) {
            processProductGroup(childPgOut, merged, child);
          }
        });
      }
    });

    // Push merged data to UI store
    productGroupsData.set(merged);
  }

  // Helper function to process a single product group
  function processProductGroup(pgOut: any, merged: any, sourceOutput: any) {
    const filename: string = pgOut.filename;
    const configKey: string = pgOut.itemRevision; // e.g. "032437\\01"

    if (!merged.datatypes.productGroup[filename]) {
      // Create skeleton entry if base data is missing
      merged.datatypes.productGroup[filename] = {
        content: { configurations: {} },
        properties: {},
        revisionNumber: 0,
        createdBy: "run-import",
        createdAt: new Date().toISOString(),
      };
    }

    const group = merged.datatypes.productGroup[filename];
    if (!group.content) group.content = {};
    if (!group.content.configurations) group.content.configurations = {};

    // Remove older revisions for this itemId (keep only newest)
    const [itemIdPart, revPart] = configKey.split("\\");
    const revNum = parseInt(revPart ?? "0", 10);
    Object.keys(group.content.configurations).forEach((existingKey) => {
      const [exId, exRev] = existingKey.split("\\");
      if (exId === itemIdPart) {
        const exNum = parseInt(exRev ?? "0", 10);
        if (exNum < revNum) delete group.content.configurations[existingKey];
        if (exNum > revNum) return; // don't overwrite with older
      }
    });

    // Insert/overwrite with run data (ensures latest)
    group.content.configurations[configKey] = {
      configuration: sourceOutput.properties ?? {},
      properties: {
        name: pgOut.name,
        itemId: pgOut.itemId,
        configName: pgOut.configName,
        revision: pgOut.revision,
        // Origin flag for UI (run-provided)
        origin: "run",
      },
    };
  }

  // Add function to get previous assembly in sequence
  function getPreviousAssembly(currentAssembly: any, assemblies: any[]) {
    const sortedAssemblies = assemblies
      .filter((a) => a.productGroup === currentAssembly.productGroup)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

    const currentIndex = sortedAssemblies.findIndex(
      (a) => a.id === currentAssembly.id
    );
    return currentIndex >= 0 && currentIndex < sortedAssemblies.length - 1
      ? sortedAssemblies[currentIndex + 1]
      : null;
  }

  // Add new handler function below handleBuildConfirm
  async function handleBatchBuildConfirm(
    event: CustomEvent<{
      productGroups: string[];
      manualParts: { itemId: string; revision: string }[];
      notes: string;
      assemblyName: string;
    }>
  ) {
    try {
      batchBuildLoading.set(true);
      const outputs = $runData?.data?.data?.outputs ?? [];
      const csysEntriesRaw = $csysData ?? [];

      const resp = await buildBatchAssembly(
        event.detail.assemblyName,
        event.detail.notes ||
          `AUTOGEN ASM ${$currentProject?.projectId || "Unknown Project"} – ${new Date().toISOString()}`,
        event.detail.productGroups,
        outputs as any,
        csysEntriesRaw,
        { manualParts: event.detail.manualParts, notes: event.detail.notes },
        $currentProject?.projectId,
        true
      );

      if (!resp.ok) {
        const text = await resp.text();
        toast.error(`Batch assembly error (${resp.status}): ${text}`);
        return;
      }

      const result = await resp.json();
      toast.success(
        `[BATCH] Built assembly with itemId: ${result.data.itemId}`
      );

      await fetchAssemblies();
    } catch (err) {
      console.error("Batch assembly failed", err);
      toast.error(
        `Batch assembly failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      batchBuildLoading.set(false);
      showBatchBuildModal.set(false);
    }
  }

  // === NEW: toggle button handler (click toggles view, cmd/ctrl/alt/shift+click copies) ===
  function handleMissingCsysButton(event: MouseEvent) {
    showOnlyMissingCsys.update((prev) => {
      const next = !prev;
      // persist to URL
      const url = new URL(window.location.href);
      if (next) {
        url.searchParams.set("onlyMissingCsys", "true");
      } else {
        url.searchParams.delete("onlyMissingCsys");
      }
      history.replaceState(null, "", url.toString());
      return next;
    });
  }

  function handleOverrideRunId() {
    const runId = get(overrideRunId);
    if (runId) {
      selectedRunIdStore.set(runId);
    }
  }

  // Add function to delete an assembly record
  async function deleteAssembly(id: number) {
    try {
      const resp = await fetch("/api/db/assemblies", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await resp.json();

      if (!resp.ok || data.error) {
        toast.error(data.error || "Failed to delete assembly");
        return;
      }

      toast.success("Assembly deleted");
      assembliesData.update((list) => list.filter((a) => a.id !== id));
    } catch (err) {
      console.error("Delete assembly failed", err);
      toast.error(
        `Delete assembly failed: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // Add function to push a child assembly into the main assembly
  async function pushAssembly(assembly: any) {
    const project = get(currentProject);

    if (!project || !project.tcId) {
      toast.error("Project TC ID not found – cannot push assembly");
      return;
    }

    // Validate we have the assembly's TC ID
    if (!assembly.teamcenterID) {
      toast.error("Assembly TC ID not found");
      return;
    }

    pushingAssembly.update((state) => ({ ...state, [assembly.id]: true }));

    try {
      // Create a single part entry for the assembly with identity transform
      const assemblyPart = {
        itemId: assembly.teamcenterID,
        revision: assembly.revision ?? "00",
        // Identity matrix for 3D transform
        xform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      };

      const resp = await CoverApi.Atlantis.assembly({
        body: {
          assemblyItemId: project.tcId,
          assemblyRevision: assembly.revision ?? "00",
          parts: [assemblyPart], // Just send the single assembly as a part
        },
      });

      if (resp.error) {
        throw new Error(resp.error);
      }

      toast.success("Assembly pushed to parent successfully");
    } catch (err) {
      console.error("Push assembly failed", err);
      toast.error(
        `Push assembly failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      pushingAssembly.update((state) => ({ ...state, [assembly.id]: false }));
    }
  }

  // Add new function for direct CSYS fetching without modal
  async function fetchCsysDirectly(
    configurations: any,
    productGroupName: string,
    singleConfigId?: string
  ) {
    try {
      console.group("Direct CSYS fetch for", productGroupName);

      // Filter configurations based on settings
      const projectConfigs = Object.entries(configurations)
        .filter(([configId, _]) => {
          if (singleConfigId) {
            return configId === singleConfigId;
          } else {
            const isMatch =
              !$showOnlyProjectConfigs || $configUsageCounts[configId];
            return isMatch;
          }
        })
        .map(([configId, config]: [string, any]) => {
          const itemId = extractItemIdFromKey(configId);
          const currentRevision = extractRevisionFromKey(configId);
          return {
            itemId,
            revision: currentRevision,
            name: config.properties?.name || "Unknown",
          };
        })
        .filter((config) => config.itemId && config.revision);

      console.log("Direct fetch configs:", projectConfigs);
      console.groupEnd();

      if (projectConfigs.length === 0) {
        toast.error("No valid configurations found to fetch CSYS for");
        return [];
      }

      // Set loading state
      if (singleConfigId) {
        fetchingConfigCsys.update((state) => ({
          ...state,
          [singleConfigId]: true,
        }));
      } else {
        fetchingCsys.update((state) => ({
          ...state,
          [productGroupName]: true,
        }));
      }

      // Execute the fetch directly
      const results = await Promise.all(
        projectConfigs.map((config) =>
          getPartProperties(config.itemId, config.revision, ["csys"])
        )
      );

      // Handle results (same logic as modal confirmation)
      const errors = results
        .filter((result) => !result.data?.success)
        .map((result) => {
          if (result.data?.errors) {
            return Object.entries(result.data.errors)
              .map(([key, message]) => `${key}: ${message}`)
              .join("\n");
          }
          return result.error || "Unknown error occurred";
        });

      const missingPgdWarnings = results
        .filter((result) => result.data?.success && result.data?.data)
        .map((result) => {
          const itemId = Object.keys(result.data.data)[0];
          const csysArray = result.data.data[itemId];

          if (
            !csysArray.some((csys: { name: string }) => csys.name === "PGD")
          ) {
            return `${itemId}: CSYS found but no PGD-named coordinate system. Autogen will NOT correctly place this item.`;
          }
          return null;
        })
        .filter(Boolean);

      if (errors.length > 0) {
        errors.forEach((error) => {
          toast.error(error);
        });
      }

      if (missingPgdWarnings.length > 0) {
        (missingPgdWarnings as string[]).forEach((warning) => {
          toast.warning(warning as string, {
            duration: 6000,
          });
        });
      }

      const successfulResults = results.filter(
        (result) => result.data?.success && !result.error
      );

      if (successfulResults.length > 0) {
        const response = await fetch("/api/db");
        const freshData = await response.json();
        if (!response.ok) {
          console.error("Error fetching updated CSYS data:", freshData);
          toast.error("Error updating CSYS data");
        } else {
          csysData.set(freshData);
          if (successfulResults.length === projectConfigs.length) {
            if (missingPgdWarnings.length === 0) {
              toast.success(
                `CSYS updated for ${successfulResults.length} items`
              );
            }
          } else {
            toast.success(
              `Updated CSYS data for ${successfulResults.length} of ${projectConfigs.length} items`
            );
          }
        }
      }

      return results;
    } catch (err) {
      console.error("Error in direct CSYS fetch:", err);
      toast.error(
        `Error fetching CSYS: ${err instanceof Error ? err.message : String(err)}`
      );
      return [];
    } finally {
      // Reset loading states
      if (singleConfigId) {
        fetchingConfigCsys.update((state) => ({
          ...state,
          [singleConfigId]: false,
        }));
      } else {
        fetchingCsys.update((state) => ({
          ...state,
          [productGroupName]: false,
        }));
      }
    }
  }
</script>

<div class="max-w-7xl mx-auto p-6 space-y-6 overflow-x-hidden">
  <!-- Header -->
  <div class="bg-white rounded-lg p-6">
    <div class="flex flex-col items-center justify-center mb-4">
      {#if $currentProject}
        <h1 class="text-4xl font-cover text-gray-900 mb-2 text-center">
          {$currentProject.projectId.toUpperCase()}
        </h1>
        {#if $currentProjectPlan?.content?.buildTag}
          <button
            class="inline-flex items-center px-3 py-1 rounded-md text-sm font-cover bg-purple-100 text-purple-800 hover:bg-purple-200 transition-colors cursor-pointer"
            on:click={() => (showRunId = !showRunId)}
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
                d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"
              ></path>
            </svg>
            {$currentProjectPlan.content.buildTag}
          </button>
          {#if showRunId}
            <div class="text-center mt-2 space-y-2">
              {#if $selectedRunIdStore}
                <div class="text-sm text-gray-600">
                  Run ID: {$selectedRunIdStore}
                </div>
              {/if}
              <a
                href="https://work3.buildcover.com/project/{$currentProject.projectId.toUpperCase()}"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center px-3 py-1 rounded-md text-sm font-cover bg-blue-100 text-blue-800 hover:bg-blue-200 transition-colors"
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
                  ></path>
                </svg>
                Open in WorkHub
              </a>
            </div>
          {/if}
        {:else if $selectedRunIdStore}
          <div class="text-sm text-gray-600 text-center">
            Run ID: {$selectedRunIdStore}
          </div>
        {/if}
      {/if}

      <!-- Controls Section - Hidden in template mode or runId mode -->
      {#if !$shouldHideSelectors}
        <div class="flex items-center space-x-4 mt-4">
          <!-- Run Selector Component -->
          <!-- <div class="flex items-center space-x-2">
            <RunSelector
              revisions={$runRevisions}
              selectedRunId={$selectedRunIdStore}
              on:change={(e) => {
                selectedRunIdStore.set(e.detail.runId);
                selectedProjectPlanId.set(null);
              }}
            />
          </div> -->
          <!-- Project Plan Selector -->
          <div class="flex items-center space-x-2">
            <ProjectPlanSelector
              plans={$projectPlans}
              selectedPlanId={$selectedProjectPlanId}
              on:change={(e) => selectedProjectPlanId.set(e.detail.planId)}
            />
          </div>
        </div>
        <!-- Override Run ID -->
        <div class="flex items-center space-x-2 mt-4">
          <input
            type="text"
            bind:value={$overrideRunId}
            placeholder="Override Run ID"
            class="block w-full rounded-md border-gray-300 pl-3 pr-10 focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
          />
          <button
            on:click={handleOverrideRunId}
            class="px-3 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
          >
            Go
          </button>
        </div>
      {/if}
    </div>
  </div>

  <!-- Loading State -->
  {#if $loading}
    <div class="bg-white shadow-sm border border-gray-200 rounded-lg p-8">
      <div class="flex items-center justify-center space-x-3">
        <div
          class="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"
        ></div>
        <span class="text-gray-600">Loading product groups...</span>
      </div>
    </div>
  {/if}

  <!-- Error State -->
  {#if $error}
    <div class="bg-red-50 border border-red-200 rounded-lg p-6">
      <div class="flex items-center space-x-3">
        <div class="flex-shrink-0">
          <svg
            class="h-5 w-5 text-red-400"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fill-rule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clip-rule="evenodd"
            />
          </svg>
        </div>
        <div>
          <h3 class="text-sm font-medium text-red-800">
            Error loading product groups
          </h3>
          <p class="text-sm text-red-700 mt-1">{$error}</p>
        </div>
      </div>
    </div>
  {/if}

  <!-- Data Display -->
  {#if $productGroupsData && !$loading && !$error}
    <div
      class="bg-white shadow-sm border border-gray-200 rounded-lg overflow-hidden"
    >
      <!-- Table Controls -->
      <div class="bg-gray-50 px-6 py-3 border-b border-gray-200">
        <div
          class="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-2 sm:space-y-0"
        >
          <div class="flex items-center space-x-4">
            <button
              on:click={() => showProductGroupsTable.update((v) => !v)}
              class="flex items-center space-x-2 px-3 py-1 text-sm font-medium {$showProductGroupsTable
                ? 'text-gray-700 bg-gray-100 hover:bg-gray-200'
                : 'text-blue-700 bg-blue-100 hover:bg-blue-200'} rounded-md transition-colors"
            >
              <svg
                class="w-4 h-4 transform transition-transform duration-200 {$showProductGroupsTable
                  ? 'rotate-90'
                  : ''}"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M9 5l7 7-7 7"
                />
              </svg>
              <span>
                {$showProductGroupsTable ? "Hide" : "Show"} Product Groups
              </span>
            </button>
            <span class="text-sm font-medium text-gray-700">
              {$filteredCount} of {$totalCount} Product Groups
            </span>
          </div>
          <div class="flex items-center space-x-2">
            <div class="relative rounded-md shadow-sm max-w-xs">
              <input
                type="text"
                bind:value={$searchQuery}
                placeholder="Search product groups..."
                class="block w-full rounded-md border-gray-300 pl-3 pr-10 focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
              />
              {#if $searchQuery}
                <!-- svelte-ignore a11y_consider_explicit_label -->
                <button
                  class="absolute inset-y-0 right-0 flex items-center pr-3"
                  on:click={() => searchQuery.set("")}
                >
                  <svg
                    class="h-4 w-4 text-gray-400 hover:text-gray-500"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fill-rule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                      clip-rule="evenodd"
                    />
                  </svg>
                </button>
              {/if}
            </div>
            {#if $showProductGroupsTable}
              <!-- <button
                on:click={() =>
                  toggleAllGroups(
                    !$expandedGroups[Object.keys($expandedGroups)[0]]
                  )}
                class="px-3 py-1 text-xs font-medium {$expandedGroups[
                  Object.keys($expandedGroups)[0]
                ]
                  ? 'text-gray-700 bg-gray-100 hover:bg-gray-200'
                  : 'text-blue-700 bg-blue-100 hover:bg-blue-200'} rounded-md transition-colors"
              >
                {$expandedGroups[Object.keys($expandedGroups)[0]]
                  ? "Collapse All"
                  : "Expand All"}
              </button> -->
              <button
                on:click={() => showOnlyProjectConfigs.update((v) => !v)}
                class="px-3 py-1 text-xs font-medium {$showOnlyProjectConfigs
                  ? 'text-green-700 bg-green-100 hover:bg-green-200'
                  : 'text-gray-700 bg-gray-100 hover:bg-gray-200'} rounded-md transition-colors"
              >
                {$showOnlyProjectConfigs
                  ? "Show All Configs"
                  : `Show ${$currentProject?.projectId.toUpperCase() || "Project"} Only`}
              </button>

              <button
                on:click={handleMissingCsysButton}
                class={`px-3 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1 ${$showOnlyMissingCsys ? "text-white bg-red-600" : "text-red-700 bg-red-100 hover:bg-red-200"}`}
                title="Click to toggle view of missing CSYS only. Hold Ctrl/⌘/Alt/Shift and click to copy list to clipboard."
              >
                <svg
                  class="w-3 h-3"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"
                  />
                </svg>
                {$showOnlyMissingCsys ? "Show All" : "Show Missing"}
              </button>

              <!-- <button
                on:click={() => showBatchBuildModal.set(true)}
                class="px-3 py-1 text-xs font-medium text-purple-700 bg-purple-100 hover:bg-purple-200 rounded-md transition-colors"
              >
                Batch Build
              </button> -->

              <a
                href="/combo-assembly{$currentProject
                  ? `?project=${$currentProject.projectId}`
                  : ''}"
                class="px-3 py-1 text-xs font-medium text-blue-700 bg-blue-100 hover:bg-blue-200 rounded-md transition-colors"
                title="Switch to Combo Assembly view"
              >
                Combo View
              </a>
            {/if}
          </div>
        </div>
      </div>

      <!-- Table - conditionally rendered -->
      {#if $showProductGroupsTable}
        <!-- Table -->
        <div class="overflow-x-auto">
          <table class="min-w-full table-fixed divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th
                  class="w-0 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  <!-- Expand/Collapse column -->
                </th>
                <th
                  class="w-1/3 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Product Group
                </th>
                <th
                  class="w-16 px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Count
                </th>
                <th
                  class="w-32 px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  CSYS Status
                </th>
                <th
                  class="w-24 px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  <div class="flex flex-col items-center">
                    <span>Fetch CSYS</span>
                  </div>
                </th>
                <th
                  class="w-32 px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Build Assembly
                </th>
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200">
              {#each $filteredProductGroups as [name, data]}
                {@const status = getCsysStatus(name, data)}
                <!-- Main row -->
                <!-- svelte-ignore event_directive_deprecated -->
                <tr
                  class="hover:bg-gray-50 transition-colors cursor-pointer"
                  on:click={() => toggleGroup(name)}
                  on:mouseenter={() => fetchAssembliesForGroup(name)}
                >
                  <td class="pl-2 pr-1 py-4 whitespace-nowrap">
                    <div class="flex items-center gap-0.5">
                      <div
                        class="flex items-center justify-center w-5 h-5 text-gray-400 group-hover:text-gray-600 transition-colors"
                      >
                        <svg
                          class="w-3 h-3 transform transition-transform duration-200 {$expandedGroups[
                            name
                          ]
                            ? 'rotate-90'
                            : ''}"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M9 5l7 7-7 7"
                          />
                        </svg>
                      </div>
                      <span
                        class="text-[10px] font-medium text-gray-500 bg-gray-100 px-1 py-0.5 rounded"
                        >r{data.revisionNumber}</span
                      >
                    </div>
                  </td>
                  <td class="px-4 py-4">
                    <div class="max-w-[350px]">
                      <div class="text-md font-medium text-cover-off-black">
                        {name}
                      </div>
                      <!-- {#if data.content?.comboAssembly}
                        <div class="mt-1">
                          <a
                            href="/combo-assembly?project={$currentProject?.projectId}&combo={data
                              .content.comboAssembly}"
                            class="inline-flex items-center px-2 py-1 text-xs font-medium text-purple-700 bg-purple-100 hover:bg-purple-200 rounded-md transition-colors"
                            title="View in Combo Assembly Builder"
                            on:click|stopPropagation
                          >
                            <svg
                              class="w-3 h-3 mr-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M13 10V3L4 14h7v7l9-11h-7z"
                              />
                            </svg>
                            {resolveComboAssemblyName(
                              data.content.comboAssembly,
                              data.content.comboAssemblyName
                            )}
                          </a>
                        </div>
                      {/if} -->
                      <!-- <div class="text-sm text-gray-500 truncate">
                        {data.content?.description || "No description"}
                      </div> -->
                    </div>
                  </td>
                  <td class="px-4 py-4 whitespace-nowrap text-center">
                    {#if $usageCounts[name]}
                      <div class="text-lg font-medium text-cover-off-black">
                        {$usageCounts[name].total}
                      </div>
                    {:else}
                      <span class="text-sm text-gray-500">-</span>
                    {/if}
                  </td>
                  <td class="px-4 py-4 whitespace-nowrap text-center">
                    <div class="flex items-center justify-center">
                      <span
                        class="inline-flex items-center px-3 py-2 rounded text-xs font-medium gap-1 border
                        {status.status === 'saved' ||
                        status.status === 'finalized'
                          ? 'bg-green-100 text-green-800 border-green-300'
                          : status.status === 'partial'
                            ? 'bg-yellow-100 text-yellow-800 border-yellow-300'
                            : 'bg-red-100 text-red-800 border-red-300'}"
                      >
                        {#if status.status === "saved" || status.status === "finalized"}
                          <svg
                            class="w-3 h-3"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fill-rule="evenodd"
                              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                              clip-rule="evenodd"
                            />
                          </svg>
                        {:else if status.status === "partial"}
                          <svg
                            class="w-3 h-3"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fill-rule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                              clip-rule="evenodd"
                            />
                          </svg>
                        {:else}
                          <svg
                            class="w-3 h-3"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fill-rule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                              clip-rule="evenodd"
                            />
                          </svg>
                        {/if}
                        {status.label}
                      </span>
                    </div>
                  </td>
                  <td class="px-4 py-4 whitespace-nowrap text-center">
                    {#if status.status === "finalized"}
                      <span
                        class="inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium bg-green-100 text-green-800"
                        >Finalized</span
                      >
                    {:else}
                      <button
                        class="inline-flex items-center px-2.5 py-1.5 border border-gray-300 shadow-sm text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={$fetchingCsys[name]}
                        on:click={(e) => {
                          e.stopPropagation();
                          const configs = data.content?.configurations ?? {};

                          // Check if Shift key is held for direct mode
                          if (e.shiftKey) {
                            // Direct fetch without modal
                            fetchCsysDirectly(configs, name)
                              .then((result) => {
                                console.log("Direct fetch completed:", result);
                              })
                              .catch((err) => {
                                console.error("Error in direct fetch:", err);
                              });
                          } else {
                            // Show modal for review (default behavior)
                            fetchingProductGroup.set(name);
                            fetchProductGroupCsys(configs)
                              .then((result) => {
                                console.log(result);
                              })
                              .catch((err) => {
                                console.error("Error fetching CSYS:", err);
                                toast.error(
                                  `Error fetching CSYS: ${err instanceof Error ? err.message : String(err)}`
                                );
                              });
                          }
                        }}
                      >
                        {#if $fetchingCsys[name]}
                          <svg
                            class="animate-spin -ml-1 mr-2 h-4 w-4 text-gray-700"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              class="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              stroke-width="4"
                            ></circle>
                            <path
                              class="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            ></path>
                          </svg>
                          Processing...
                        {:else}
                          <span
                            title="Click to review in modal, Shift+Click to fetch directly"
                            >Fetch</span
                          >
                        {/if}
                      </button>
                    {/if}
                  </td>
                  <td class="px-4 py-4 whitespace-nowrap text-center">
                    {#if isProductGroupPartOfCombo(data)}
                      <div class="flex flex-col items-center gap-1">
                        <div class="flex gap-1">
                          <button
                            class="inline-flex items-center px-2.5 py-1.5 border border-gray-300 shadow-sm text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                            disabled={$buildingAssembly[name]}
                            on:click={(e) => {
                              e.stopPropagation();
                              handleBuildAssembly(name, data);
                            }}
                          >
                            {#if $buildingAssembly[name]}
                              <svg
                                class="animate-spin -ml-1 mr-2 h-4 w-4 text-gray-700"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  class="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  stroke-width="4"
                                ></circle>
                                <path
                                  class="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                              Processing...
                            {:else}
                              Send / Build
                            {/if}
                          </button>
                          <!-- <button
                            class="inline-flex items-center px-2 py-1.5 border border-purple-300 shadow-sm text-xs font-medium rounded text-purple-700 bg-purple-50 hover:bg-purple-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
                            disabled={$loadingTemplateContent}
                            title="View what's currently in the template assembly"
                            on:click={(e) => {
                              e.stopPropagation();
                              handleViewTemplateAssembly(data);
                            }}
                          >
                            {#if $loadingTemplateContent}
                              <svg
                                class="animate-spin h-3 w-3"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  class="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  stroke-width="4"
                                ></circle>
                                <path
                                  class="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                            {:else}
                              <svg
                                class="h-3 w-3"
                                fill="currentColor"
                                viewBox="0 0 20 20"
                              >
                                <path d="M10 12a2 2 0 100-4 2 2 0 000 4z" />
                                <path
                                  fill-rule="evenodd"
                                  d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z"
                                  clip-rule="evenodd"
                                />
                              </svg>
                            {/if}
                          </button> -->
                        </div>
                        <span class="text-[10px] text-gray-500 mt-1">
                          {resolveComboAssemblyName(
                            data.content.comboAssembly,
                            data.content.comboAssemblyName
                          )}
                        </span>
                      </div>
                    {:else}
                      <button
                        class="inline-flex items-center px-2.5 py-1.5 border border-gray-300 shadow-sm text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={$buildingAssembly[name]}
                        on:click={(e) => {
                          e.stopPropagation();
                          handleBuildAssembly(name, data);
                        }}
                      >
                        {#if $buildingAssembly[name]}
                          <svg
                            class="animate-spin -ml-1 mr-2 h-4 w-4 text-gray-700"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              class="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              stroke-width="4"
                            ></circle>
                            <path
                              class="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            ></path>
                          </svg>
                          Building...
                        {:else}
                          Build
                        {/if}
                      </button>
                    {/if}
                  </td>
                </tr>

                <!-- Expanded content -->
                {#if $expandedGroups[name]}
                  <tr class="bg-gray-50">
                    <td colspan="8" class="px-6 py-4">
                      <div class="space-y-4">
                        <!-- Usage Breakdown (only show if there's both direct and recipe usage) -->
                        {#if $usageCounts[name] && $usageCounts[name].direct > 0 && $usageCounts[name].partRecipe > 0}
                          <div
                            class="bg-yellow-50 border border-yellow-200 rounded p-3"
                          >
                            <h4
                              class="text-sm font-medium text-yellow-900 mb-2"
                            >
                              Usage Breakdown
                            </h4>
                            <div class="flex items-center gap-4 text-sm">
                              <div class="flex items-center gap-2">
                                <span
                                  class="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-blue-100 text-blue-800"
                                >
                                  {$usageCounts[name].direct} Direct
                                </span>
                                <span class="text-gray-600">
                                  Will be included in builds
                                </span>
                              </div>
                              <div class="flex items-center gap-2">
                                <span
                                  class="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-orange-100 text-orange-800"
                                >
                                  {$usageCounts[name].partRecipe} Recipe
                                </span>
                                <span class="text-gray-600">
                                  Consumed by part recipes
                                </span>
                              </div>
                            </div>
                            {#if $usageCounts[name].directItems?.size > 0}
                              <div class="mt-2 text-xs text-gray-600">
                                <span class="font-medium">Direct items:</span>
                                {Array.from(
                                  $usageCounts[name].directItems
                                ).join(", ")}
                              </div>
                            {/if}
                            {#if $usageCounts[name].partRecipeItems.size > 0}
                              <div class="mt-1 text-xs text-gray-600">
                                <span class="font-medium">Recipe items:</span>
                                {Array.from(
                                  $usageCounts[name].partRecipeItems
                                ).join(", ")}
                              </div>
                            {/if}
                          </div>
                        {:else if $usageCounts[name] && $usageCounts[name].partRecipe > 0 && $usageCounts[name].direct === 0}
                          <div
                            class="bg-orange-50 border border-orange-200 rounded p-3"
                          >
                            <div class="flex items-center gap-2">
                              <svg
                                class="w-4 h-4 text-orange-600"
                                fill="currentColor"
                                viewBox="0 0 20 20"
                              >
                                <path
                                  fill-rule="evenodd"
                                  d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                                  clip-rule="evenodd"
                                />
                              </svg>
                              <span class="text-sm font-medium text-orange-900">
                                Recipe Only - This product group is only used
                                within part recipes
                              </span>
                            </div>
                            <div class="mt-1 text-xs text-orange-700">
                              Part recipes will build their own assemblies.
                              Direct build is not available.
                            </div>
                          </div>
                        {/if}

                        <!-- Assemblies for this product group -->
                        {#if getAssembliesForProductGroup(name).length > 0}
                          <details class="bg-white rounded border">
                            <summary
                              class="p-3 cursor-pointer hover:bg-gray-50 flex items-center justify-between group"
                            >
                              <div class="flex items-center">
                                <svg
                                  class="w-4 h-4 text-gray-400 group-hover:text-gray-600 transform transition-transform duration-200 mr-2 group-open:rotate-90"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M9 5l7 7-7 7"
                                  />
                                </svg>
                                <h4 class="text-sm font-medium text-gray-900">
                                  Recent Assemblies
                                </h4>
                              </div>
                              <span class="text-xs text-gray-500">
                                {getAssembliesForProductGroup(name).length} assemblies
                              </span>
                            </summary>
                            <div class="border-t divide-y">
                              {#each getAssembliesForProductGroup(name) as assembly}
                                <details class="group">
                                  <summary
                                    class="p-3 cursor-pointer hover:bg-gray-50 flex items-start justify-between"
                                  >
                                    <div class="flex items-center space-x-3">
                                      <svg
                                        class="w-4 h-4 text-gray-400 group-hover:text-gray-600 transform transition-transform duration-200 mr-2 group-open:rotate-90"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                      >
                                        <path
                                          stroke-linecap="round"
                                          stroke-linejoin="round"
                                          stroke-width="2"
                                          d="M9 5l7 7-7 7"
                                        />
                                      </svg>
                                      <div>
                                        <div
                                          class="text-sm font-medium text-gray-900"
                                        >
                                          TC ID: {assembly.teamcenterID} Rev: {assembly.revision}
                                        </div>
                                        <div class="text-xs text-gray-500">
                                          {new Date(
                                            assembly.createdAt
                                          ).toLocaleString()}
                                        </div>
                                        {#if assembly.notes}
                                          <div
                                            class="text-sm text-gray-600 mt-1 italic"
                                          >
                                            "{assembly.notes}"
                                          </div>
                                        {/if}
                                      </div>
                                    </div>
                                    <div class="flex items-center gap-1">
                                      <!-- Delete -->
                                      <button
                                        class="p-1.5 text-red-600 hover:text-red-800 rounded focus:outline-none"
                                        title="Delete assembly"
                                        on:click|stopPropagation={() =>
                                          deleteAssembly(assembly.id)}
                                      >
                                        <svg
                                          class="w-4 h-4"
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
                                      </button>

                                      <!-- Copy TC ID -->
                                      <button
                                        class="p-1.5 text-gray-600 hover:text-gray-900 rounded focus:outline-none"
                                        title="Copy TC ID"
                                        on:click|stopPropagation={() => {
                                          toast("Copied to clipboard");
                                          navigator.clipboard.writeText(
                                            assembly.teamcenterID
                                          );
                                        }}
                                      >
                                        <svg
                                          class="w-4 h-4"
                                          fill="none"
                                          stroke="currentColor"
                                          viewBox="0 0 24 24"
                                        >
                                          <path
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                            stroke-width="2"
                                            d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"
                                          />
                                        </svg>
                                      </button>

                                      <!-- Push to parent assembly -->
                                      <button
                                        class="p-1.5 text-blue-600 hover:text-blue-800 rounded focus:outline-none disabled:opacity-50"
                                        title="Push to parent assembly"
                                        disabled={$pushingAssembly[assembly.id]}
                                        on:click|stopPropagation={() =>
                                          pushAssembly(assembly)}
                                      >
                                        {#if $pushingAssembly[assembly.id]}
                                          <svg
                                            class="animate-spin w-4 h-4"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                          >
                                            <circle
                                              class="opacity-25"
                                              cx="12"
                                              cy="12"
                                              r="10"
                                              stroke-width="4"
                                            ></circle>
                                            <path
                                              class="opacity-75"
                                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                              stroke-width="4"
                                            ></path>
                                          </svg>
                                        {:else}
                                          <svg
                                            class="w-4 h-4"
                                            fill="none"
                                            stroke="currentColor"
                                            viewBox="0 0 24 24"
                                          >
                                            <path
                                              stroke-linecap="round"
                                              stroke-linejoin="round"
                                              stroke-width="2"
                                              d="M14 5l7 7m0 0l-7 7m7-7H3"
                                            />
                                          </svg>
                                        {/if}
                                      </button>
                                    </div>
                                  </summary>
                                  <div class="p-4 bg-gray-50">
                                    <div class="space-y-2">
                                      <div>
                                        <span class="font-medium"
                                          >Assembly Name:</span
                                        >
                                        {assembly.data.assemblyName}
                                      </div>
                                      <div>
                                        <span class="font-medium">UID:</span>
                                        {assembly.data.uid}
                                      </div>
                                      {#if assembly.data.warnings && assembly.data.warnings.length > 0}
                                        <div>
                                          <span
                                            class="font-medium text-yellow-600"
                                            >Warnings:</span
                                          >
                                          <ul class="list-disc list-inside">
                                            {#each assembly.data.warnings as warning}
                                              <li class="text-yellow-600">
                                                {warning}
                                              </li>
                                            {/each}
                                          </ul>
                                        </div>
                                      {/if}
                                      <details class="mt-2">
                                        <summary
                                          class="cursor-pointer text-sm text-blue-600 hover:text-blue-800"
                                        >
                                          View Raw Transform Data
                                        </summary>
                                        <div class="mt-2 space-y-2">
                                          <!-- Comparison Controls -->
                                          <div
                                            class="flex items-center gap-2 mb-2"
                                          >
                                            <div class="text-xs text-gray-600">
                                              Compare with:
                                            </div>
                                            <div class="flex-1">
                                              {#if assembly.productGroup}
                                                {@const availableAssemblies =
                                                  getAssembliesForProductGroup(
                                                    assembly.productGroup
                                                  )
                                                    .filter(
                                                      (a) =>
                                                        a.id !== assembly.id
                                                    )
                                                    .sort(
                                                      (a, b) =>
                                                        new Date(
                                                          b.createdAt
                                                        ).getTime() -
                                                        new Date(
                                                          a.createdAt
                                                        ).getTime()
                                                    )}
                                                <select
                                                  class="w-full px-2 py-1 text-xs border rounded focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white"
                                                  bind:value={
                                                    $comparisonAssemblyId
                                                  }
                                                  on:change={() => {
                                                    if ($comparisonAssemblyId) {
                                                      const selectedAssembly =
                                                        availableAssemblies.find(
                                                          (a) =>
                                                            a.id ===
                                                            $comparisonAssemblyId
                                                        );
                                                      comparisonAssemblyData.set(
                                                        selectedAssembly
                                                      );
                                                    } else {
                                                      comparisonAssemblyData.set(
                                                        null
                                                      );
                                                    }
                                                  }}
                                                >
                                                  <option value=""
                                                    >Compare with previous
                                                    version</option
                                                  >
                                                  {#each availableAssemblies as prevAssembly}
                                                    <option
                                                      value={prevAssembly.id}
                                                    >
                                                      {prevAssembly.teamcenterID}
                                                      (Rev:
                                                      {prevAssembly.revision}) - {new Date(
                                                        prevAssembly.createdAt
                                                      ).toLocaleString()}
                                                    </option>
                                                  {/each}
                                                </select>
                                              {:else}
                                                <div
                                                  class="text-xs text-gray-500 italic"
                                                >
                                                  No previous assemblies
                                                  available
                                                </div>
                                              {/if}
                                            </div>
                                          </div>

                                          <!-- Diff View -->
                                          {#key $comparisonAssemblyData}
                                            {@const compareWith =
                                              $comparisonAssemblyData ||
                                              getPreviousAssembly(
                                                assembly,
                                                $assembliesData
                                              )}
                                            {#if compareWith}
                                              <div
                                                class="text-xs text-gray-600 mb-1"
                                              >
                                                Comparing with: {compareWith.teamcenterID}
                                                (Rev: {compareWith.revision}) - {new Date(
                                                  compareWith.createdAt
                                                ).toLocaleString()}
                                              </div>
                                              <div
                                                class="bg-gray-100 rounded p-2 overflow-auto font-mono text-xs"
                                              >
                                                <!-- Parts Comparison -->
                                                {#if assembly.data.originalPayload.parts && compareWith.data.originalPayload.parts}
                                                  {#key [assembly.data.originalPayload.parts, compareWith.data.originalPayload.parts]}
                                                    {@const oldParts =
                                                      compareWith.data
                                                        .originalPayload.parts}
                                                    {@const newParts =
                                                      assembly.data
                                                        .originalPayload.parts}
                                                    <div class="mb-4">
                                                      <div
                                                        class="font-medium text-blue-600 mb-2"
                                                      >
                                                        Parts Changes:
                                                      </div>
                                                      {#each newParts as part, i}
                                                        {@const oldPart =
                                                          oldParts[i]}
                                                        {#if oldPart}
                                                          {#if JSON.stringify(part) !== JSON.stringify(oldPart)}
                                                            <div
                                                              class="mb-4 border-l-2 border-yellow-400 pl-2"
                                                            >
                                                              <div
                                                                class="text-gray-700 font-medium"
                                                              >
                                                                Part {i + 1}: {part.itemId}
                                                                (Rev: {part.revision})
                                                              </div>
                                                              <!-- Transform Changes -->
                                                              {#if JSON.stringify(part.xform) !== JSON.stringify(oldPart.xform)}
                                                                <div
                                                                  class="pl-4 mt-1"
                                                                >
                                                                  <div
                                                                    class="text-gray-600 font-medium"
                                                                  >
                                                                    Transform:
                                                                  </div>
                                                                  <div
                                                                    class="text-red-600 font-mono whitespace-pre"
                                                                  >
                                                                    - [{oldPart.xform.join(
                                                                      ", "
                                                                    )}]
                                                                  </div>
                                                                  <div
                                                                    class="text-green-600 font-mono whitespace-pre"
                                                                  >
                                                                    + [{part.xform.join(
                                                                      ", "
                                                                    )}]
                                                                  </div>
                                                                  <!-- Show key position changes -->
                                                                  <div
                                                                    class="text-gray-500 mt-1"
                                                                  >
                                                                    Position
                                                                    changes:
                                                                    {#if part.xform[3] !== oldPart.xform[3] || part.xform[7] !== oldPart.xform[7] || part.xform[11] !== oldPart.xform[11]}
                                                                      <div
                                                                        class="pl-2"
                                                                      >
                                                                        X: {oldPart
                                                                          .xform[3]}
                                                                        → {part
                                                                          .xform[3]}
                                                                        ({(
                                                                          part
                                                                            .xform[3] -
                                                                          oldPart
                                                                            .xform[3]
                                                                        ).toFixed(
                                                                          2
                                                                        )}) Y: {oldPart
                                                                          .xform[7]}
                                                                        → {part
                                                                          .xform[7]}
                                                                        ({(
                                                                          part
                                                                            .xform[7] -
                                                                          oldPart
                                                                            .xform[7]
                                                                        ).toFixed(
                                                                          2
                                                                        )}) Z: {oldPart
                                                                          .xform[11]}
                                                                        → {part
                                                                          .xform[11]}
                                                                        ({(
                                                                          part
                                                                            .xform[11] -
                                                                          oldPart
                                                                            .xform[11]
                                                                        ).toFixed(
                                                                          2
                                                                        )})
                                                                      </div>
                                                                    {:else}
                                                                      <span
                                                                        class="text-gray-400"
                                                                        >(rotation
                                                                        only)</span
                                                                      >
                                                                    {/if}
                                                                  </div>
                                                                </div>
                                                              {/if}
                                                            </div>
                                                          {/if}
                                                        {:else}
                                                          <div
                                                            class="mb-4 border-l-2 border-green-400 pl-2"
                                                          >
                                                            <div
                                                              class="text-gray-700 font-medium"
                                                            >
                                                              Added Part {i +
                                                                1}: {part.itemId}
                                                              (Rev: {part.revision})
                                                            </div>
                                                            <div
                                                              class="pl-4 text-green-600 font-mono whitespace-pre"
                                                            >
                                                              + [{part.xform.join(
                                                                ", "
                                                              )}]
                                                            </div>
                                                          </div>
                                                        {/if}
                                                      {/each}
                                                      <!-- Check for removed parts -->
                                                      {#each oldParts as part, i}
                                                        {#if i >= newParts.length}
                                                          <div
                                                            class="mb-4 border-l-2 border-red-400 pl-2"
                                                          >
                                                            <div
                                                              class="text-gray-700 font-medium"
                                                            >
                                                              Removed Part {i +
                                                                1}: {part.itemId}
                                                              (Rev: {part.revision})
                                                            </div>
                                                            <div
                                                              class="pl-4 text-red-600 font-mono whitespace-pre"
                                                            >
                                                              - [{part.xform.join(
                                                                ", "
                                                              )}]
                                                            </div>
                                                          </div>
                                                        {/if}
                                                      {/each}
                                                    </div>
                                                  {/key}
                                                {/if}

                                                <!-- Other Changed Values -->
                                                {#each Object.entries(assembly.data.originalPayload) as [key, newValue]}
                                                  {@const oldValue =
                                                    compareWith.data
                                                      .originalPayload[key]}
                                                  {#if key !== "parts" && oldValue && JSON.stringify(oldValue) !== JSON.stringify(newValue)}
                                                    <div
                                                      class="mb-2 border-l-2 border-yellow-400 pl-2"
                                                    >
                                                      <div
                                                        class="text-gray-700 font-medium"
                                                      >
                                                        {key}:
                                                      </div>
                                                      <div class="pl-4">
                                                        <div
                                                          class="text-red-600"
                                                        >
                                                          - {JSON.stringify(
                                                            oldValue
                                                          )}
                                                        </div>
                                                        <div
                                                          class="text-green-600"
                                                        >
                                                          + {JSON.stringify(
                                                            newValue
                                                          )}
                                                        </div>
                                                      </div>
                                                    </div>
                                                  {/if}
                                                {/each}

                                                <!-- Notes Comparison -->
                                                {#if assembly.notes !== compareWith.notes}
                                                  <div
                                                    class="mb-2 border-l-2 border-yellow-400 pl-2"
                                                  >
                                                    <div
                                                      class="text-gray-700 font-medium"
                                                    >
                                                      Notes:
                                                    </div>
                                                    <div class="pl-4">
                                                      {#if compareWith.notes}
                                                        <div
                                                          class="text-red-600"
                                                        >
                                                          - "{compareWith.notes}"
                                                        </div>
                                                      {/if}
                                                      {#if assembly.notes}
                                                        <div
                                                          class="text-green-600"
                                                        >
                                                          + "{assembly.notes}"
                                                        </div>
                                                      {/if}
                                                    </div>
                                                  </div>
                                                {/if}

                                                <!-- Unchanged Keys -->
                                                {#key compareWith}
                                                  {@const unchangedKeys =
                                                    Object.keys(
                                                      assembly.data
                                                        .originalPayload
                                                    ).filter((key) => {
                                                      if (key === "parts")
                                                        return false;
                                                      const oldVal =
                                                        compareWith.data
                                                          .originalPayload[key];
                                                      const newVal =
                                                        assembly.data
                                                          .originalPayload[key];
                                                      return (
                                                        oldVal &&
                                                        JSON.stringify(
                                                          oldVal
                                                        ) ===
                                                          JSON.stringify(newVal)
                                                      );
                                                    })}
                                                  {#if unchangedKeys.length > 0}
                                                    <div>
                                                      <div
                                                        class="font-medium text-gray-600 mb-2"
                                                      >
                                                        Unchanged Values:
                                                      </div>
                                                      <div
                                                        class="pl-2 text-gray-500"
                                                      >
                                                        {unchangedKeys.join(
                                                          ", "
                                                        )}
                                                      </div>
                                                    </div>
                                                  {/if}
                                                {/key}
                                              </div>
                                            {:else}
                                              <div
                                                class="text-xs text-gray-500 italic mb-2"
                                              >
                                                No previous version available
                                                for comparison
                                              </div>
                                            {/if}
                                          {/key}

                                          <!-- Current raw data -->
                                          <div
                                            class="text-xs text-gray-600 mb-1"
                                          >
                                            Current raw data:
                                          </div>
                                          <pre
                                            class="bg-gray-100 rounded p-2 overflow-auto text-xs">
                                        {JSON.stringify(
                                              assembly.data.originalPayload,
                                              null,
                                              2
                                            )}
                                      </pre>
                                        </div>
                                      </details>
                                    </div>
                                  </div>
                                </details>
                              {/each}
                            </div>
                          </details>
                        {/if}

                        <!-- Configurations -->
                        {#if data.content?.configurations}
                          <details class="bg-white rounded border" open>
                            <summary
                              class="p-3 cursor-pointer hover:bg-gray-50 flex items-center justify-between group"
                            >
                              <div class="flex items-center">
                                <svg
                                  class="w-4 h-4 text-gray-400 group-hover:text-gray-600 transform transition-transform duration-200 mr-2 group-open:rotate-90"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M9 5l7 7-7 7"
                                  />
                                </svg>
                                <h4 class="text-sm font-medium text-gray-900">
                                  Configurations
                                  {#if $showOnlyProjectConfigs}
                                    <span class="text-xs text-green-600 ml-2"
                                      >({$currentProject?.projectId.toUpperCase() ||
                                        "Project"} Only)</span
                                    >
                                  {/if}
                                </h4>
                              </div>
                              <span class="text-xs text-gray-500">
                                {Object.entries(
                                  data.content.configurations
                                ).filter(
                                  ([configId, _]) =>
                                    !$showOnlyProjectConfigs ||
                                    $configUsageCounts[configId]
                                ).length} items
                                {#if $selectedFilter}
                                  <span class="ml-2 text-blue-600">
                                    ({$usageCounts[name]?.total || 0} used in {$currentProject?.projectId.toUpperCase() ||
                                      "project"})
                                  </span>
                                {/if}
                              </span>
                            </summary>
                            <div class="border-t divide-y">
                              {#each Object.entries(data.content.configurations).filter(([configId, _]) => !$showOnlyProjectConfigs || $configUsageCounts[configId]) as [configId, config]}
                                {@const isUsedInProject =
                                  $selectedFilter &&
                                  $configUsageCounts[configId]}
                                {@const configStatus = getConfigCsysStatus(
                                  extractItemIdFromKey(configId),
                                  extractRevisionFromKey(configId)
                                )}
                                <details class="group">
                                  <summary
                                    class="p-3 cursor-pointer hover:bg-gray-50 flex items-start justify-between {isUsedInProject
                                      ? 'bg-blue-50'
                                      : ''}"
                                  >
                                    <div class="flex items-center space-x-3">
                                      <svg
                                        class="w-4 h-4 text-gray-400 group-hover:text-gray-600 transform transition-transform duration-200 mr-2 group-open:rotate-90"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                      >
                                        <path
                                          stroke-linecap="round"
                                          stroke-linejoin="round"
                                          stroke-width="2"
                                          d="M9 5l7 7-7 7"
                                        />
                                      </svg>
                                      <div>
                                        <h5
                                          class="text-sm font-medium text-gray-900 flex items-center gap-2"
                                        >
                                          {config.properties?.configName ||
                                            configId}
                                          {#if config.properties?.origin === "run"}
                                            <span
                                              class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-green-100 text-green-800"
                                              >Run</span
                                            >
                                          {/if}
                                          {#if isUsedInProject}
                                            <span
                                              class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800"
                                            >
                                              {$configUsageCounts[configId]
                                                .total}× in {$currentProject?.projectId.toUpperCase() ||
                                                "project"}
                                            </span>
                                            {#if $configUsageCounts[configId].direct > 0 && $configUsageCounts[configId].partRecipe > 0}
                                              <span
                                                class="text-[10px] text-gray-500"
                                              >
                                                ({$configUsageCounts[configId]
                                                  .direct} direct,
                                                {$configUsageCounts[configId]
                                                  .partRecipe} recipe)
                                              </span>
                                            {:else if $configUsageCounts[configId].partRecipe > 0}
                                              <span
                                                class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-orange-100 text-orange-800"
                                                title="Only used in part recipes - will not be built directly"
                                              >
                                                recipe only
                                              </span>
                                            {/if}
                                          {/if}
                                        </h5>
                                        <p class="text-xs text-gray-600 mt-0.5">
                                          {config.properties?.name || "No name"}
                                        </p>
                                      </div>
                                    </div>
                                    <div class="flex items-center gap-4">
                                      <div class="flex items-center gap-2">
                                        <span
                                          class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium {(configStatus.status ===
                                            'saved' ||
                                            configStatus.status ===
                                              'finalized') &&
                                          configStatus.isExactMatch
                                            ? 'bg-green-100 text-green-800'
                                            : configStatus.status === 'partial'
                                              ? 'bg-yellow-100 text-yellow-800'
                                              : 'bg-red-100 text-red-800'}"
                                        >
                                          {#if (configStatus.status === "saved" || configStatus.status === "finalized") && configStatus.isExactMatch}
                                            <svg
                                              class="w-3 h-3 mr-1"
                                              fill="currentColor"
                                              viewBox="0 0 20 20"
                                            >
                                              <path
                                                fill-rule="evenodd"
                                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                                clip-rule="evenodd"
                                              />
                                            </svg>
                                          {/if}
                                          {configStatus.label}
                                        </span>

                                        {#if configStatus.status !== "finalized"}
                                          <!-- Existing Fetch button -->
                                          <button
                                            class="inline-flex items-center px-2 py-1 text-xs font-medium rounded text-gray-700 bg-gray-100 hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                            disabled={$fetchingConfigCsys[
                                              configId
                                            ]}
                                            on:click={(e) => {
                                              e.stopPropagation();
                                              e.preventDefault();

                                              const itemId =
                                                extractItemIdFromKey(configId);
                                              const hasCsys = $csysData?.some(
                                                (entry: any) =>
                                                  entry.itemId === itemId
                                              );

                                              // Check if Shift key is held for direct mode
                                              if (e.shiftKey) {
                                                // Direct fetch without modal
                                                fetchCsysDirectly(
                                                  data.content.configurations,
                                                  name,
                                                  configId
                                                )
                                                  .then((result) => {
                                                    console.log(
                                                      "Direct config fetch completed:",
                                                      result
                                                    );
                                                  })
                                                  .catch((err) => {
                                                    console.error(
                                                      "Error in direct config fetch:",
                                                      err
                                                    );
                                                  });
                                              } else {
                                                // Show modal for review (default behavior)
                                                if (hasCsys) {
                                                  if (
                                                    !confirm(
                                                      "Are you sure? This will OVERWRITE currently stored CSYS data for this configuration"
                                                    )
                                                  ) {
                                                    return;
                                                  }
                                                }

                                                console.log(
                                                  "Fetching CSYS for config:",
                                                  configId
                                                );
                                                fetchingProductGroup.set(name);

                                                fetchProductGroupCsys(
                                                  data.content.configurations,
                                                  configId
                                                )
                                                  .then((result) => {
                                                    console.log(result);
                                                  })
                                                  .catch((err) => {
                                                    console.error(
                                                      "Error fetching CSYS:",
                                                      err
                                                    );
                                                    toast.error(
                                                      `Error fetching CSYS: ${err instanceof Error ? err.message : String(err)}`
                                                    );
                                                  });
                                              }
                                            }}
                                          >
                                            {#if $fetchingConfigCsys[configId]}
                                              <svg
                                                class="animate-spin -ml-1 mr-1 h-3 w-3 text-gray-700"
                                                xmlns="http://www.w3.org/2000/svg"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                              >
                                                <circle
                                                  class="opacity-25"
                                                  cx="12"
                                                  cy="12"
                                                  r="10"
                                                  stroke="currentColor"
                                                  stroke-width="4"
                                                ></circle>
                                                <path
                                                  class="opacity-75"
                                                  fill="currentColor"
                                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                                ></path>
                                              </svg>
                                              Fetching...
                                            {:else}
                                              <span
                                                title="Click to review in modal, Shift+Click to fetch directly"
                                                >Fetch CSYS</span
                                              >
                                            {/if}
                                          </button>

                                          <!-- {#if configStatus.status === "saved" || configStatus.status === "partial"}
                                          <button
                                            class="inline-flex items-center px-2 py-1 text-xs font-medium rounded text-green-700 bg-green-100 hover:bg-green-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                                            on:click|stopPropagation={() => {
                                              if (
                                                configStatus.id !== undefined
                                              ) {
                                                finalizeCsys(configStatus.id);
                                              }
                                            }}
                                          >
                                            Finalize CSYS
                                          </button>
                                        {/if} -->
                                        {/if}
                                      </div>
                                      <div class="text-right text-xs">
                                        <div class="font-medium text-gray-700">
                                          ID: {extractItemIdFromKey(configId)}
                                        </div>
                                        <div class="text-gray-500 mt-0.5">
                                          Rev: {extractRevisionFromKey(
                                            configId
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </summary>

                                  {#if config.configuration && Object.keys(config.configuration).length > 0}
                                    <div class="p-3 bg-gray-50 space-y-2">
                                      {#if isUsedInProject}
                                        <div
                                          class="bg-blue-50 p-2 rounded mb-3"
                                        >
                                          <div
                                            class="flex justify-between items-start"
                                          >
                                            <div>
                                              <div
                                                class="text-sm font-medium text-blue-900 mb-1"
                                              >
                                                {$currentProject?.projectId.toUpperCase() ||
                                                  "Project"} Usage:
                                              </div>
                                              <div
                                                class="text-sm text-blue-800"
                                              >
                                                Used {$configUsageCounts[
                                                  configId
                                                ].total} times
                                              </div>
                                              {#if $configUsageCounts[configId].direct > 0}
                                                <div
                                                  class="text-xs text-blue-600 mt-1"
                                                >
                                                  Direct items ({$configUsageCounts[
                                                    configId
                                                  ].direct}): {$configUsageCounts[
                                                    configId
                                                  ].directItems.join(", ")}
                                                </div>
                                              {/if}
                                              {#if $configUsageCounts[configId].partRecipe > 0}
                                                <div
                                                  class="text-xs text-orange-600 mt-1"
                                                >
                                                  Recipe items ({$configUsageCounts[
                                                    configId
                                                  ].partRecipe}): {$configUsageCounts[
                                                    configId
                                                  ].partRecipeItems.join(", ")}
                                                </div>
                                              {/if}
                                            </div>
                                          </div>
                                        </div>
                                      {/if}
                                      {#each Object.entries(config.configuration) as [key, value]}
                                        <div
                                          class="flex items-start bg-white p-2 rounded"
                                        >
                                          <span
                                            class="text-xs font-medium text-gray-700 min-w-[120px]"
                                            >{key}:</span
                                          >
                                          <span
                                            class="text-xs text-gray-900 break-all"
                                            >{value}</span
                                          >
                                        </div>
                                      {/each}
                                    </div>
                                  {/if}
                                </details>
                              {/each}
                            </div>
                          </details>
                        {/if}

                        <!-- Raw Content -->
                        <details class="bg-white rounded border">
                          <summary
                            class="p-3 cursor-pointer hover:bg-gray-50 flex items-center justify-between group"
                          >
                            <div class="flex items-center">
                              <svg
                                class="w-4 h-4 text-gray-400 group-hover:text-gray-600 transform transition-transform duration-200 mr-2 group-open:rotate-90"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  stroke-width="2"
                                  d="M9 5l7 7-7 7"
                                />
                              </svg>
                              <h4 class="text-sm font-medium text-gray-900">
                                Raw Content Comparison
                              </h4>
                            </div>
                            <span class="text-xs text-gray-500">Full Data</span>
                          </summary>
                          <div class="border-t p-3">
                            <div class="grid grid-cols-2 gap-4">
                              <!-- Product Group Data -->
                              <div>
                                <h5
                                  class="text-sm font-medium text-gray-900 mb-2"
                                >
                                  Product Group Configuration
                                </h5>
                                <pre
                                  class="text-xs text-gray-700 whitespace-pre-wrap overflow-auto max-h-120 bg-gray-50 p-2 rounded">{formatJson(
                                    data.content
                                  )}</pre>
                              </div>

                              <!-- Matching Run Data -->
                              <div>
                                <h5
                                  class="text-sm font-medium text-gray-900 mb-2"
                                >
                                  Matching Run Data
                                </h5>
                                {#if $runData?.data?.data?.outputs}
                                  <div class="space-y-4">
                                    <!-- Counts Summary -->
                                    <div
                                      class="bg-blue-50 p-3 rounded space-y-2"
                                    >
                                      <div
                                        class="text-sm font-medium text-blue-900"
                                      >
                                        Usage Counts:
                                      </div>
                                      <!-- By Filename -->
                                      {#if $usageCounts[data.content?.configurations?.[Object.keys(data.content.configurations)[0]]?.properties?.filename]}
                                        {@const filename =
                                          data.content?.configurations?.[
                                            Object.keys(
                                              data.content?.configurations ?? {}
                                            )[0]
                                          ]?.properties?.filename}
                                        <div class="text-xs text-blue-800">
                                          <span class="font-medium"
                                            >By Filename ({filename}):</span
                                          >
                                          {$usageCounts[filename].total} total uses
                                          {#if $usageCounts[filename].direct > 0 && $usageCounts[filename].partRecipe > 0}
                                            ({$usageCounts[filename].direct} direct,
                                            {$usageCounts[filename].partRecipe} recipe)
                                          {:else if $usageCounts[filename].partRecipe > 0}
                                            (all from recipes)
                                          {/if}
                                        </div>
                                      {/if}
                                      <!-- By Configuration -->
                                      <div class="text-xs text-blue-800">
                                        <span class="font-medium"
                                          >By Configuration:</span
                                        >
                                        {#each Object.entries(data.content?.configurations ?? {}) as [configId, config]}
                                          {#if $configUsageCounts[configId]}
                                            <div class="ml-2">
                                              • {config.properties.configName}: {$configUsageCounts[
                                                configId
                                              ].total} uses
                                              {#if $configUsageCounts[configId].direct > 0 && $configUsageCounts[configId].partRecipe > 0}
                                                <span class="text-[10px]">
                                                  ({$configUsageCounts[configId]
                                                    .direct} direct, {$configUsageCounts[
                                                    configId
                                                  ].partRecipe} recipe)
                                                </span>
                                              {:else if $configUsageCounts[configId].partRecipe > 0}
                                                <span
                                                  class="text-[10px] text-orange-600"
                                                  >(recipe only)</span
                                                >
                                              {/if}
                                            </div>
                                          {/if}
                                        {/each}
                                      </div>
                                    </div>

                                    <!-- Detailed Matches -->
                                    <div class="space-y-2">
                                      {#each Object.entries(data.content?.configurations ?? {}) as [configId, config]}
                                        {@const matchingOutputs =
                                          $runData.data.data.outputs.filter(
                                            (output) =>
                                              output.properties?.productGroup
                                                ?.itemRevision === configId
                                          )}
                                        {#if matchingOutputs.length > 0}
                                          <div class="bg-gray-50 p-2 rounded">
                                            <div
                                              class="text-xs font-medium text-blue-600 mb-1"
                                            >
                                              Configuration: {configId} ({matchingOutputs.length}
                                              matches)
                                            </div>
                                            <pre
                                              class="text-xs text-gray-700 whitespace-pre-wrap overflow-auto max-h-48">{formatJson(
                                                matchingOutputs
                                              )}</pre>
                                          </div>
                                        {/if}
                                      {/each}
                                    </div>
                                  </div>
                                {:else}
                                  <div class="text-sm text-gray-500 italic">
                                    No matching run data available
                                  </div>
                                {/if}
                              </div>
                            </div>
                          </div>
                        </details>
                      </div>
                    </td>
                  </tr>
                {/if}
              {/each}
            </tbody>
          </table>

          <!-- No Results Message -->
          {#if $filteredCount === 0 && $searchQuery}
            <div class="text-center py-12">
              <p class="text-sm text-gray-500">
                No product groups match your search.
              </p>
            </div>
          {/if}
        </div>
      {:else}
        <!-- Collapsed state summary -->
        <div class="px-6 py-4 text-center">
          <p class="text-sm text-gray-600">
            Product Groups table is hidden. Click "Show Product Groups" to
            expand.
          </p>
          <p class="text-xs text-gray-500 mt-1">
            {$filteredCount} of {$totalCount} groups available
          </p>
        </div>
      {/if}
    </div>
  {/if}

  <!-- Space for additional component when table is minimized -->
  {#if !$showProductGroupsTable || !$productGroupsData}
    <Kitchen runData={$runData} currentProject={$currentProject} />
    <ComboAssemblyBuilder
      productGroupsData={$productGroupsData}
      runData={$runData}
      currentProject={$currentProject}
      configUsageCounts={$configUsageCounts}
      csysData={$csysData || []}
      templateProject={$templateProject}
    />
  {/if}

  <!-- Add modal component -->
  <OperationModal
    show={$showBuildModal}
    title="Build Assembly"
    description="Review and adjust revisions for each item before building"
    confirmText="Build"
    cancelText="Cancel"
    loading={$buildingProductGroup !== null &&
      $buildingAssembly[$buildingProductGroup]}
    items={$buildModalItems}
    allowSendIntoAssembly={$allowSendIntoAssembly}
    templateTargetInfo={$templateTargetInfoForModal}
    on:confirm={handleBuildConfirm}
    on:cancel={() => {
      showBuildModal.set(false);
      buildingProductGroup.set(null);
      allowSendIntoAssembly.set(false);
      templateTargetInfoForModal.set(null);
    }}
  />

  <!-- Add fetch modal component -->
  <OperationModal
    show={$showFetchModal}
    title="Fetch CSYS"
    description="Review items before fetching CSYS data"
    confirmText="Fetch"
    cancelText="Cancel"
    loading={$fetchingProductGroup
      ? $fetchingCsys[$fetchingProductGroup]
      : false}
    items={$fetchModalItems}
    csysData={$csysData || []}
    showMissingCsysFilter={true}
    on:confirm={handleFetchConfirm}
    on:cancel={() => {
      showFetchModal.set(false);
      fetchingProductGroup.set(null);
    }}
  />

  <!-- Add batch build modal component -->
  <BatchBuildModal
    show={$showBatchBuildModal}
    productGroups={Object.keys(
      $productGroupsData?.datatypes?.productGroup ?? {}
    )}
    configUsageCounts={$configUsageCounts}
    csysData={$csysData ?? []}
    productGroupsData={$productGroupsData}
    usageCounts={$usageCounts}
    loading={$batchBuildLoading}
    projectNumber={$currentProject?.projectId
      ? $currentProject.projectId.toUpperCase()
      : "Unknown Project"}
    on:confirm={handleBatchBuildConfirm}
    on:cancel={() => {
      showBatchBuildModal.set(false);
    }}
  />

  <!-- No Run Data Modal -->
  <!-- {#if $showNoRunDataModal}
    <div
      class="fixed inset-0 bg-black/30 flex items-center justify-center p-4 z-50"
      on:click={() => showNoRunDataModal.set(false)}
    >
      <div
        class="bg-white rounded-lg shadow-xl max-w-md w-full p-6"
        on:click|stopPropagation
      >
        <div class="flex items-center mb-4">
          <div class="flex-shrink-0">
            <svg
              class="h-6 w-6 text-yellow-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <!-- COMMENTED OUT: Removing instabom run functionality -->
  <!-- <h3 class="ml-3 text-lg font-medium text-gray-900">
            No Instabom Run Found
          </h3>
        </div>

        <div class="mt-2 text-sm text-gray-600">
          <p>
            No Instabom run found for layout <span class="font-semibold"
              >{$currentProject?.name || "Unknown"}</span
            >.
          </p>
          <p class="mt-2">
            Either save & revision a layout or let Spencer know you're seeing
            this message.
          </p>
        </div> 

        <div class="mt-6 flex justify-end gap-3">
          <a
            href="/projects"
            class="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500"
          >
            Go back
          </a>
          <button
            class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            on:click={() => showNoRunDataModal.set(false)}
          >
            OK
          </button>
        </div>
      </div>
    </div>
  {/if} -->

  <!-- Template Assembly Content Modal -->
  {#if $showTemplateContentModal && $templateContentData}
    <div
      class="fixed inset-0 bg-black/30 flex items-center justify-center p-4 z-50"
      on:click={() => showTemplateContentModal.set(false)}
    >
      <div
        class="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden"
        on:click|stopPropagation
      >
        <!-- Header -->
        <div class="px-6 py-4 border-b border-gray-200">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-lg font-medium text-gray-900">
                Template Assembly Contents
              </h3>
              <p class="text-sm text-gray-600 mt-1">
                {$templateContentData.target.name} (TC: {$templateContentData
                  .target.teamcenterID})
              </p>
            </div>
            <button
              class="text-gray-400 hover:text-gray-600"
              on:click={() => showTemplateContentModal.set(false)}
            >
              <svg
                class="w-6 h-6"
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
            </button>
          </div>
        </div>

        <!-- Content -->
        <div class="px-6 py-4 overflow-y-auto max-h-[calc(90vh-140px)]">
          {#if $templateContentData.structure && $templateContentData.structure.parts}
            <div class="space-y-4">
              <div class="flex items-center justify-between">
                <h4 class="font-medium text-gray-900">Assembly Parts</h4>
                <span class="text-sm text-gray-500">
                  {$templateContentData.structure.parts.length} parts
                </span>
              </div>

              {#if $templateContentData.structure.parts.length === 0}
                <div class="text-center py-8 text-gray-500">
                  <svg
                    class="mx-auto h-12 w-12 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                    />
                  </svg>
                  <p class="mt-2">This template assembly is empty</p>
                  <p class="text-xs">No parts have been added yet</p>
                </div>
              {:else}
                <div class="bg-gray-50 rounded-lg overflow-hidden">
                  <table class="min-w-full divide-y divide-gray-200">
                    <thead class="bg-gray-100">
                      <tr>
                        <th
                          class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                        >
                          Item ID
                        </th>
                        <th
                          class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                        >
                          Revision
                        </th>
                        <th
                          class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                        >
                          Name
                        </th>
                        <th
                          class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                        >
                          Quantity
                        </th>
                      </tr>
                    </thead>
                    <tbody class="bg-white divide-y divide-gray-200">
                      {#each $templateContentData.structure.parts as part, i}
                        <tr class={i % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                          <td
                            class="px-4 py-3 text-sm font-medium text-gray-900"
                          >
                            {part.itemId || part.item_id || "N/A"}
                          </td>
                          <td class="px-4 py-3 text-sm text-gray-500">
                            {part.revision || part.rev || "N/A"}
                          </td>
                          <td class="px-4 py-3 text-sm text-gray-900">
                            {part.name ||
                              part.displayName ||
                              part.item_name ||
                              "Unknown"}
                          </td>
                          <td class="px-4 py-3 text-sm text-gray-500">
                            {part.quantity || part.count || 1}
                          </td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </div>
              {/if}
            </div>
          {:else}
            <div class="text-center py-8 text-gray-500">
              <svg
                class="mx-auto h-12 w-12 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <p class="mt-2">Unable to load assembly structure</p>
              <p class="text-xs">The assembly data could not be retrieved</p>
            </div>
          {/if}
        </div>

        <!-- Footer -->
        <div
          class="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-between items-center"
        >
          <span class="text-xs text-gray-500">
            Fetched: {new Date($templateContentData.fetchedAt).toLocaleString()}
          </span>
          <button
            class="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500"
            on:click={() => showTemplateContentModal.set(false)}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>
