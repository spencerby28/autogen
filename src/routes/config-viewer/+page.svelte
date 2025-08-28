<script lang="ts">
  import { onMount } from "svelte";
  import { CoverApi } from "$lib/services/cover-api.js";
  import { extractWrappers, type WrapperEntry } from "$lib/utils/recipe";
  import { toast } from "svelte-sonner";
  import { comboRecipes } from "$lib/hardcoded/recipes";
  import {
    generateConfigurationKey,
    extractUniqueProperties,
  } from "$lib/utils/configComparison";
  import ProjectSelector from "$lib/components/config-viewer/ProjectSelector.svelte";

  import ConfigurationTable from "$lib/components/config-viewer/ConfigurationTable.svelte";

  // Configuration comparison state
  let selectedTemplateProjectIds = $state<string[]>([]);
  let additionalRunIds = $state<string[]>([]);
  let selectedProjectPlan = $state<string>("");
  let loading = $state(false);
  let error = $state<string | null>(null);
  let templateProjects = $state<any[]>([]);
  let projectPlansData = $state<any[]>([]);

  // Derived state for available project plans
  let availableProjectPlans = $derived(projectPlansData.map((plan) => plan.id));

  // Data for each template project
  let templateProjectConfigurations = $state<
    Array<{
      templateProjectId: string;
      templateProjectName: string;
      runId: string;
      runData: any;
      wrappers: WrapperEntry[];
      error?: string;
    }>
  >([]);

  // Processed comparison data
  let configComparison = $state<
    Record<
      string,
      {
        recipeName: string;
        recipe: any;
        configurations: Record<
          string,
          {
            templateProjectId: string;
            templateProjectName: string;
            projectId: string;
            runId: string;
            instances: WrapperEntry[];
            uniqueProperties: any;
          }[]
        >;
      }
    >
  >({});

  // Fetch template projects and project plans on component mount
  async function fetchTemplateProjects() {
    try {
      console.log("Starting fetchTemplateProjects...");

      // Fetch template projects
      const templateResponse = await fetch("/api/template-projects");
      console.log("Template response status:", templateResponse.status);

      if (!templateResponse.ok) {
        console.error("Template response not ok:", templateResponse.statusText);
        throw new Error("Failed to fetch template projects");
      }

      const templateData = await templateResponse.json();
      templateProjects = Array.isArray(templateData) ? templateData : [];

      // Fetch project plans using CoverApi (same as ProjectPlanSelector)
      const projectPlansResult = await CoverApi.Postgres.$revs_file_content({
        params: { datatype: "projectPlan" },
      });

      const projectPlanDict =
        projectPlansResult?.data?.datatypes?.projectPlan || {};

      // Create ProjectPlan objects with runId (same as viewer)
      const plans: Array<{ id: string; name: string; runId: string }> =
        Object.entries(projectPlanDict).map(([key, value]: [string, any]) => {
          const buildings = value?.content?.buildings || {};
          let runId: string | null = null;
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
            runId: runId ?? "",
          };
        });

      projectPlansData = plans;

      console.log(
        `Loaded ${templateProjects.length} template projects and ${plans.length} project plans`
      );
    } catch (err) {
      console.error("Failed to fetch template projects:", err);
      toast.error("Failed to load template projects");
    }
  }

  // Handler functions for ProjectSelector props
  function handleRunIdsChange(runIds: string[]) {
    additionalRunIds = runIds;
  }

  function handleProjectPlanChange(planId: string) {
    selectedProjectPlan = planId;
  }

  async function fetchTemplateProjectConfigurations() {
    if (
      selectedTemplateProjectIds.length === 0 &&
      additionalRunIds.length === 0
    ) {
      toast.error(
        "Please select at least one template project or provide run IDs"
      );
      return;
    }

    loading = true;
    error = null;
    templateProjectConfigurations = [];
    configComparison = {};

    try {
      // Combine template project promises and additional run ID promises
      const allPromises: Promise<any>[] = [];

      // Add template project promises
      const templateProjectPromises = selectedTemplateProjectIds.map(
        async (templateProjectId) => {
          try {
            // Find template project for name and project plan
            const templateProject = templateProjects.find(
              (tp) => tp.id === templateProjectId
            );
            const templateProjectName =
              templateProject?.name || templateProjectId;
            // Use selected project plan override if provided, otherwise use template project's plan
            const projectPlanId =
              selectedProjectPlan || templateProject?.projectPlanId;

            if (!projectPlanId) {
              return {
                templateProjectId,
                templateProjectName,
                runId: null,
                runData: null,
                wrappers: [],
                error: "No project plan assigned to this template project",
              };
            }

            // Find the project plan to get the run ID
            // Match by projectPlanId (the key in project plans)
            const projectPlan = projectPlansData.find(
              (p) => p.id === projectPlanId
            );
            const runId = projectPlan?.runId;

            if (!runId) {
              return {
                templateProjectId,
                templateProjectName,
                runId: null,
                runData: null,
                wrappers: [],
                error: "No run ID found in project plan",
              };
            }

            // Get the run data using the project plan's run ID
            const runResp = await CoverApi.Bob.run({
              params: { id: runId, usecase: "cadGeneration" },
            });

            const outputs = runResp?.data?.data?.outputs ?? [];
            const wrappers = extractWrappers(outputs as any);

            return {
              templateProjectId,
              templateProjectName,
              runId,
              runData: runResp,
              wrappers,
            };
          } catch (err) {
            console.error(
              `Failed to fetch template project ${templateProjectId}:`,
              err
            );
            const templateProject = templateProjects.find(
              (tp) => tp.id === templateProjectId
            );
            const templateProjectName =
              templateProject?.name || templateProjectId;
            const projectPlan = projectPlansData.find(
              (p) => p.id === templateProject.projectPlanId
            );
            const runId = projectPlan?.runId || null;

            return {
              templateProjectId,
              templateProjectName,
              runId,
              runData: null,
              wrappers: [],
              error: err instanceof Error ? err.message : String(err),
            };
          }
        }
      );

      allPromises.push(...templateProjectPromises);

      // Add additional run ID promises
      const additionalRunPromises = additionalRunIds.map(async (runId) => {
        try {
          const runResp = await CoverApi.Bob.run({
            params: { id: runId, usecase: "cadGeneration" },
          });

          const outputs = runResp?.data?.data?.outputs ?? [];
          const wrappers = extractWrappers(outputs as any);

          return {
            templateProjectId: `run-${runId}`,
            templateProjectName: `Run ${runId}`,
            runId,
            runData: runResp,
            wrappers,
          };
        } catch (err) {
          console.error(`Failed to fetch run ${runId}:`, err);
          return {
            templateProjectId: `run-${runId}`,
            templateProjectName: `Run ${runId}`,
            runId,
            runData: null,
            wrappers: [],
            error: err instanceof Error ? err.message : String(err),
          };
        }
      });

      allPromises.push(...additionalRunPromises);

      const results = await Promise.all(allPromises);
      templateProjectConfigurations = results;

      // Process configurations for comparison
      processConfigurationsForComparison();

      const totalCount =
        selectedTemplateProjectIds.length + additionalRunIds.length;
      toast.success(`Loaded ${totalCount} configurations for comparison`);
    } catch (err) {
      console.error("Error fetching template project configurations:", err);
      error = err instanceof Error ? err.message : String(err);
      toast.error("Failed to fetch template project configurations");
    } finally {
      loading = false;
    }
  }

  function processConfigurationsForComparison() {
    configComparison = {};

    // Group all wrappers by recipe name
    for (const templateProjectConfig of templateProjectConfigurations) {
      if (templateProjectConfig.error) continue;

      for (const wrapper of templateProjectConfig.wrappers) {
        const recipeName = wrapper.recipeName;

        if (!configComparison[recipeName]) {
          const recipe = comboRecipes.find((r) => r.recipeName === recipeName);
          configComparison[recipeName] = {
            recipeName,
            recipe,
            configurations: {},
          };
        }

        // Create a unique configuration key based on wrapper properties
        const configKey = generateConfigurationKey(wrapper);

        if (!configComparison[recipeName].configurations[configKey]) {
          configComparison[recipeName].configurations[configKey] = [];
        }

        // Find the template project to get the actual projectId
        const templateProject = templateProjects.find(
          (tp) => tp.id === templateProjectConfig.templateProjectId
        );

        configComparison[recipeName].configurations[configKey].push({
          templateProjectId: templateProjectConfig.templateProjectId,
          templateProjectName: templateProjectConfig.templateProjectName,
          projectId:
            templateProject?.projectId ||
            templateProjectConfig.templateProjectId,
          runId: templateProjectConfig.runId,
          instances: [wrapper],
          uniqueProperties: extractUniqueProperties(wrapper),
        });
      }
    }
  }

  onMount(() => {
    fetchTemplateProjects();
  });
</script>

<div class="max-w-7xl mx-auto p-6 space-y-6 overflow-x-hidden">
  <!-- Header -->
  <div class="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
    <div class="flex justify-between items-start mb-6">
      <div>
        <h1 class="text-4xl font-cover text-gray-900 mb-2">
          Configuration Viewer
        </h1>
        <p class="text-gray-600">
          Compare part recipe configurations across multiple template projects
          to identify unique patterns and reusable components.
        </p>
      </div>
    </div>

    <!-- Project Selection Controls -->
    <ProjectSelector
      {templateProjects}
      {selectedTemplateProjectIds}
      {additionalRunIds}
      {selectedProjectPlan}
      {availableProjectPlans}
      {loading}
      onSelectionChange={(selected) => (selectedTemplateProjectIds = selected)}
      onRunIdsChange={handleRunIdsChange}
      onProjectPlanChange={handleProjectPlanChange}
      onAnalyze={fetchTemplateProjectConfigurations}
      onClear={() => {
        selectedTemplateProjectIds = [];
        additionalRunIds = [];
        selectedProjectPlan = "";
        templateProjectConfigurations = [];
        configComparison = {};
      }}
      hasConfigurations={templateProjectConfigurations.length > 0}
    />
  </div>

  <!-- Loading State -->
  {#if loading}
    <div class="bg-white shadow-sm border border-gray-200 rounded-lg p-8">
      <div class="flex items-center justify-center space-x-3">
        <div
          class="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"
        ></div>
        <span class="text-gray-600">Loading run configurations...</span>
      </div>
    </div>
  {/if}

  <!-- Error State -->
  {#if error}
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
            Error loading configurations
          </h3>
          <p class="text-sm text-red-700 mt-1">{error}</p>
        </div>
      </div>
    </div>
  {/if}

  <!-- Configuration Comparison -->
  <ConfigurationTable {configComparison} {templateProjectConfigurations} />

  <!-- Empty State -->
  {#if !loading && !error && templateProjectConfigurations.length === 0}
    <div class="bg-white shadow-sm border border-gray-200 rounded-lg p-8">
      <div class="text-center">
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
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
        <h3 class="mt-2 text-sm font-medium text-gray-900">
          No configurations loaded
        </h3>
        <p class="mt-1 text-sm text-gray-500">
          Select template projects above to start comparing part recipe
          configurations.
        </p>
      </div>
    </div>
  {/if}
</div>
