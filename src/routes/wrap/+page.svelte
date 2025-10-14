<script lang="ts">
  import { onMount } from "svelte";
  import type {
    ProcessFullRequest,
    ProcessFullResponse,
    AssemblyConfiguration,
    ConfigurationListResponse,
  } from "$lib/types/assembly.types";

  // State management
  let runIds: string = "";
  let loading = false;
  let error = "";
  let success = "";

  // Run processing results
  let processedRuns: {
    runId: string;
    data: any;
    result?: ProcessFullResponse;
    error?: string;
  }[] = [];
  let allConfigurations: AssemblyConfiguration[] = [];
  let overlapData: { [configHash: string]: string[] } = {};

  // UI state
  let showAllConfigurations = false;
  let filterByStatus: string = "all";
  let showProjectList = false;

  // Hardcoded project/building data
  const projectBuildingData = [
    {
      projectBuildingKey: "CS0-3bd 2,5ba home-1",
      projectKey: "CS0-3bd 2,5ba home",
      buildingNumber: 1,
      runId: "01598d12-5bae-4f42-8023-cf66d957f7d0",
    },
    {
      projectBuildingKey: "CS0-3bd 2ba home-1",
      projectKey: "CS0-3bd 2ba home",
      buildingNumber: 1,
      runId: "d04f06ec-6dcd-44f9-8e2c-18113171cf63",
    },
    {
      projectBuildingKey: "CS0-3bd 3,5ba home-1",
      projectKey: "CS0-3bd 3,5ba home",
      buildingNumber: 1,
      runId: "125b5d1a-a475-4945-902d-be04b5051064",
    },
    {
      projectBuildingKey: "CS0-Large ADU size 2 bd 2 ba-1",
      projectKey: "CS0-Large ADU size 2 bd 2 ba",
      buildingNumber: 1,
      runId: "71cab4b8-fe99-4a36-88f2-436857026f0e",
    },
    {
      projectBuildingKey: "CS0-Three Bedroom-1",
      projectKey: "CS0-Three Bedroom",
      buildingNumber: 1,
      runId: "b72c3fdb-d785-4498-a337-8e89d6218c95",
    },
    {
      projectBuildingKey: "CS375-A-1",
      projectKey: "CS375-A",
      buildingNumber: 1,
      runId: "015b8bfb-ca54-4429-a759-daac8eee9ae8",
    },
    {
      projectBuildingKey: "CS388-Design 1-1",
      projectKey: "CS388-Design 1",
      buildingNumber: 1,
      runId: "5ee2e94c-4c6a-434b-b600-dba13b4639b9",
    },
    {
      projectBuildingKey: "CS412-ADU-1",
      projectKey: "CS412-ADU",
      buildingNumber: 1,
      runId: "fcd2ad1e-e30b-4106-8d9a-d8eb58c1252a",
    },
    {
      projectBuildingKey: "CS412-ADU 2-1",
      projectKey: "CS412-ADU 2",
      buildingNumber: 1,
      runId: "ed5203ac-40be-473d-8878-7c37eec8443c",
    },
    {
      projectBuildingKey: "CS426-Design 4-1",
      projectKey: "CS426-Design 4",
      buildingNumber: 1,
      runId: "15070fa1-a3bf-4150-8e85-64c73dc10f28",
    },
    {
      projectBuildingKey: "CS438-Design 4-1",
      projectKey: "CS438-Design 4",
      buildingNumber: 1,
      runId: "bb402a6c-b50e-4510-b8e5-eecb571ecf27",
    },
    {
      projectBuildingKey: "CS447-B-R2-1",
      projectKey: "CS447-B-R2",
      buildingNumber: 1,
      runId: "d060e8cf-6be3-4fdc-b9a3-387355111bef",
    },
    {
      projectBuildingKey: "CS448-C2-1",
      projectKey: "CS448-C2",
      buildingNumber: 1,
      runId: "3443e889-c3e7-430a-bbb0-e4e165cc99f5",
    },
    {
      projectBuildingKey: "CS457-Design A R4-1",
      projectKey: "CS457-Design A R4",
      buildingNumber: 1,
      runId: "36861d96-892f-4e5c-bab7-00a9d123b94b",
    },
    {
      projectBuildingKey: "CS481-Design 1-1",
      projectKey: "CS481-Design 1",
      buildingNumber: 1,
      runId: "869f986b-1857-424f-a777-9c5027431176",
    },
    {
      projectBuildingKey: "CS483-Design 1-1",
      projectKey: "CS483-Design 1",
      buildingNumber: 1,
      runId: "eecaddcc-2b3e-4bce-9706-d4dcd170b5dc",
    },
    {
      projectBuildingKey: "CS486-Design 1 - R1-1",
      projectKey: "CS486-Design 1 - R1",
      buildingNumber: 1,
      runId: "5444749c-7c05-4cf2-aa80-654b6c3a8bba",
    },
    {
      projectBuildingKey: "CS490-Design 4-1",
      projectKey: "CS490-Design 4",
      buildingNumber: 1,
      runId: "53d70870-f629-4a06-ae17-9a72a7111f67",
    },
    {
      projectBuildingKey: "CS490-Design 5-1",
      projectKey: "CS490-Design 5",
      buildingNumber: 1,
      runId: "13d62b62-a2e5-4ed4-b48a-a5d35ba2e2ce",
    },
    {
      projectBuildingKey: "CS516-Design A R1-1",
      projectKey: "CS516-Design A R1",
      buildingNumber: 1,
      runId: "8bf41fcf-6357-4808-85e8-9adab48e2983",
    },
    {
      projectBuildingKey: "CS516-Design B-1",
      projectKey: "CS516-Design B",
      buildingNumber: 1,
      runId: "d7f074de-c3bf-4c92-b920-c08d39fd35fb",
    },
    {
      projectBuildingKey: "CS517-CS517 R1-1",
      projectKey: "CS517-CS517 R1",
      buildingNumber: 1,
      runId: "fccc7909-b94d-4cbe-a333-8d7b5eebe7fc",
    },
    {
      projectBuildingKey: "CS522-Custom-1",
      projectKey: "CS522-Custom",
      buildingNumber: 1,
      runId: "53df05c4-0655-4012-9940-f05b5bfd1bfb",
    },
    {
      projectBuildingKey: "CS522-S2-1",
      projectKey: "CS522-S2",
      buildingNumber: 1,
      runId: "32dcd47f-9a8a-44a1-867f-3fd15da0bdf5",
    },
    {
      projectBuildingKey: "CS522-S2-2-1",
      projectKey: "CS522-S2-2",
      buildingNumber: 1,
      runId: "a79a6c9f-5501-4ea5-b872-67ad5cc4c023",
    },
    {
      projectBuildingKey: "CS523-S1-1",
      projectKey: "CS523-S1",
      buildingNumber: 1,
      runId: "34ceed22-24b6-46bc-8771-f97f91473def",
    },
  ];

  // Fetch Bob usecase wrap data for a run ID
  async function fetchBobWrapData(runId: string) {
    const response = await fetch(
      `/api/run/${encodeURIComponent(runId.trim())}?usecase=wrap`
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch run ${runId}: ${response.statusText}`);
    }

    return await response.json();
  }

  // Process multiple runs
  async function processRuns() {
    if (!runIds.trim()) {
      error = "Please enter at least one run ID";
      return;
    }

    loading = true;
    error = "";
    success = "";
    processedRuns = [];

    try {
      const runIdList = runIds
        .split(/[\n,]/)
        .map((id) => id.trim())
        .filter(Boolean);
      const newProcessedRuns = [];

      // Fetch all run data in parallel
      const runDataPromises = runIdList.map(async (runId) => {
        try {
          const data = await fetchBobWrapData(runId);
          return { runId, data, error: null };
        } catch (err) {
          return {
            runId,
            data: null,
            error: err instanceof Error ? err.message : "Unknown error",
          };
        }
      });

      const runResults = await Promise.all(runDataPromises);

      // Process each successful run through the assembly API
      for (const runResult of runResults) {
        if (runResult.error) {
          console.error(
            `Error fetching run ${runResult.runId}:`,
            runResult.error
          );
          newProcessedRuns.push({
            runId: runResult.runId,
            data: null,
            error: runResult.error,
          });
          continue;
        }

        try {
          // Process through proxy to pipe backend assembly-v3/process-full endpoint
          const processResponse = await fetch("/api/assembly-v3/process-full", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(runResult.data),
          });

          if (!processResponse.ok) {
            throw new Error(`Processing failed: ${processResponse.statusText}`);
          }

          const result: ProcessFullResponse = await processResponse.json();

          newProcessedRuns.push({
            runId: runResult.runId,
            data: runResult.data,
            result,
          });
        } catch (err) {
          console.error(`Error processing run ${runResult.runId}:`, err);
          newProcessedRuns.push({
            runId: runResult.runId,
            data: runResult.data,
            error: err instanceof Error ? err.message : "Processing failed",
          });
        }
      }

      processedRuns = newProcessedRuns;
      calculateOverlaps();
      await refreshAllConfigurations();

      const successfulRuns = processedRuns.filter((r) => r.result && !r.error);
      const totalConfigs = successfulRuns.reduce(
        (sum, r) => sum + (r.result?.data.processedAssemblies.length || 0),
        0
      );

      success = `Processed ${successfulRuns.length}/${runIdList.length} runs successfully. Found ${totalConfigs} assembly configurations.`;
    } catch (err) {
      error = err instanceof Error ? err.message : "Unknown error occurred";
    } finally {
      loading = false;
    }
  }

  // Calculate overlaps between runs
  function calculateOverlaps() {
    const hashToRuns: { [hash: string]: string[] } = {};

    processedRuns.forEach((run) => {
      if (run.result?.data.processedAssemblies) {
        run.result.data.processedAssemblies.forEach((config) => {
          if (!hashToRuns[config.configHash]) {
            hashToRuns[config.configHash] = [];
          }
          hashToRuns[config.configHash].push(run.runId);
        });
      }

      if (run.result?.data.existingAssemblies) {
        run.result.data.existingAssemblies.forEach((config) => {
          if (!hashToRuns[config.configHash]) {
            hashToRuns[config.configHash] = [];
          }
          hashToRuns[config.configHash].push(run.runId);
        });
      }
    });

    // Only keep hashes that appear in multiple runs
    overlapData = Object.fromEntries(
      Object.entries(hashToRuns).filter(([_, runIds]) => runIds.length > 1)
    );
  }

  // Refresh all configurations list
  async function refreshAllConfigurations() {
    try {
      const response = await fetch("/api/assembly-v3/configurations?limit=500");
      if (response.ok) {
        const result: ConfigurationListResponse = await response.json();
        allConfigurations = result.data;
      }
    } catch (err) {
      console.error("Error refreshing configurations:", err);
    }
  }

  // Get filtered configurations
  $: filteredConfigurations = allConfigurations.filter((config) => {
    if (filterByStatus === "all") return true;
    return config.buildStatus === filterByStatus;
  });

  // Get build status badge variant
  function getBuildStatusVariant(status: string) {
    switch (status) {
      case "built":
        return "default";
      case "building":
        return "secondary";
      case "pending":
        return "outline";
      case "failed":
        return "destructive";
      default:
        return "outline";
    }
  }

  // Format timestamp
  function formatTimestamp(timestamp: string) {
    return new Date(timestamp).toLocaleString();
  }

  // Project data utility functions
  function copyAllRunIds() {
    const runIds = projectBuildingData.map((p) => p.runId).join("\n");
    navigator.clipboard.writeText(runIds);
    success = `Copied ${projectBuildingData.length} run IDs to clipboard`;
    setTimeout(() => (success = ""), 3000);
  }

  function copySelectedRunIds(selectedProjects: string[]) {
    const runIds = projectBuildingData
      .filter((p) => selectedProjects.includes(p.projectKey))
      .map((p) => p.runId)
      .join("\n");
    navigator.clipboard.writeText(runIds);
    success = `Copied ${selectedProjects.length} run IDs to clipboard`;
    setTimeout(() => (success = ""), 3000);
  }

  function loadRunIdsFromProjects(selectedProjects: string[]) {
    const selectedRunIds = projectBuildingData
      .filter((p) => selectedProjects.includes(p.projectKey))
      .map((p) => p.runId)
      .join("\n");
    runIds = selectedRunIds;
    success = `Loaded ${selectedProjects.length} run IDs to input`;
    setTimeout(() => (success = ""), 3000);
  }

  function processAllProjects() {
    const allRunIds = projectBuildingData.map((p) => p.runId).join("\n");
    runIds = allRunIds;
    processRuns();
  }

  // Search and filter for projects
  let projectSearchTerm = "";
  let selectedProjectKeys: string[] = [];

  $: filteredProjects = projectBuildingData.filter(
    (project) =>
      project.projectKey
        .toLowerCase()
        .includes(projectSearchTerm.toLowerCase()) ||
      project.projectBuildingKey
        .toLowerCase()
        .includes(projectSearchTerm.toLowerCase())
  );

  function toggleProjectSelection(projectKey: string) {
    if (selectedProjectKeys.includes(projectKey)) {
      selectedProjectKeys = selectedProjectKeys.filter(
        (key) => key !== projectKey
      );
    } else {
      selectedProjectKeys = [...selectedProjectKeys, projectKey];
    }
  }

  function selectAllProjects() {
    selectedProjectKeys = filteredProjects.map((p) => p.projectKey);
  }

  function clearProjectSelection() {
    selectedProjectKeys = [];
  }

  // Get project info by run ID
  function getProjectInfoByRunId(runId: string) {
    return (
      projectBuildingData.find((project) => project.runId === runId) || null
    );
  }

  // Get display name for a run ID
  function getRunDisplayName(runId: string) {
    const projectInfo = getProjectInfoByRunId(runId);
    if (projectInfo) {
      return `${projectInfo.projectKey} (${runId.substring(0, 8)}...)`;
    }
    return runId.substring(0, 8) + "...";
  }

  onMount(() => {
    refreshAllConfigurations();
  });
</script>

<div class="wrap-container">
  <div class="header">
    <div class="header-content">
      <h1 class="title">🔗 Assembly Configuration Wrapper</h1>
      <p class="subtitle">
        Process Bob usecase wrap data and detect configuration overlaps across
        multiple runs
      </p>
    </div>
  </div>

  <!-- Run Input Section -->
  <div class="controls-panel">
    <div class="panel-header">
      <h2 class="panel-title">📦 Process Run Data</h2>
      <p class="panel-description">
        Enter one or more run IDs (comma or newline separated) to fetch Bob
        usecase wrap data
      </p>
    </div>

    <div class="control-group">
      <label class="label" for="run-ids-input">Run IDs</label>
      <textarea
        id="run-ids-input"
        bind:value={runIds}
        placeholder="Enter run IDs (e.g. 12345, 67890 or one per line)"
        class="input textarea"
        disabled={loading}
      ></textarea>
    </div>

    <div class="control-row">
      <button
        class="btn btn-primary {loading ? 'loading' : ''}"
        on:click={processRuns}
        disabled={loading || !runIds.trim()}
      >
        {#if loading}
          <div class="spinner"></div>
        {/if}
        Process Runs
      </button>

      <button
        class="btn btn-secondary"
        on:click={refreshAllConfigurations}
        disabled={loading}
      >
        Refresh Configurations
      </button>

      <button
        class="btn btn-secondary"
        on:click={() => (showAllConfigurations = !showAllConfigurations)}
      >
        {showAllConfigurations ? "Hide" : "Show"} All Configurations
      </button>

      <button
        class="btn btn-secondary"
        on:click={() => (showProjectList = !showProjectList)}
      >
        {showProjectList ? "Hide" : "Show"} Project List
      </button>
    </div>

    {#if error}
      <div class="message-box error">
        <span class="message-icon">⚠️</span>
        <span class="message-text">{error}</span>
      </div>
    {/if}

    {#if success}
      <div class="message-box success">
        <span class="message-icon">✅</span>
        <span class="message-text">{success}</span>
      </div>
    {/if}
  </div>

  <!-- Project List -->
  {#if showProjectList}
    <div class="projects-panel">
      <div class="panel-header">
        <h2 class="panel-title">🏗️ Project & Building Catalog</h2>
        <p class="panel-description">
          Predefined list of {projectBuildingData.length} projects with their building
          configurations and run IDs
        </p>
      </div>

      <div class="project-controls">
        <div class="control-group">
          <label class="label" for="project-search">Search Projects</label>
          <input
            id="project-search"
            type="text"
            bind:value={projectSearchTerm}
            placeholder="Search by project or building name..."
            class="input"
          />
        </div>

        <div class="project-actions">
          <div class="selection-info">
            {selectedProjectKeys.length} of {filteredProjects.length} selected
          </div>

          <div class="action-buttons">
            <button class="btn btn-secondary" on:click={selectAllProjects}>
              Select All Visible
            </button>
            <button class="btn btn-secondary" on:click={clearProjectSelection}>
              Clear Selection
            </button>
            <button
              class="btn btn-primary"
              on:click={copyAllRunIds}
              disabled={projectBuildingData.length === 0}
            >
              Copy All Run IDs
            </button>
            {#if selectedProjectKeys.length > 0}
              <button
                class="btn btn-primary"
                on:click={() => copySelectedRunIds(selectedProjectKeys)}
              >
                Copy Selected ({selectedProjectKeys.length})
              </button>
              <button
                class="btn btn-primary"
                on:click={() => loadRunIdsFromProjects(selectedProjectKeys)}
              >
                Load to Input
              </button>
            {/if}
            <button
              class="btn btn-success"
              on:click={processAllProjects}
              disabled={loading}
            >
              Process All Projects
            </button>
          </div>
        </div>
      </div>

      <div class="projects-grid">
        {#each filteredProjects as project}
          <div
            class="project-card {selectedProjectKeys.includes(
              project.projectKey
            )
              ? 'selected'
              : ''}"
          >
            <div class="project-header">
              <input
                type="checkbox"
                class="project-checkbox"
                checked={selectedProjectKeys.includes(project.projectKey)}
                on:change={() => toggleProjectSelection(project.projectKey)}
              />
              <div class="project-info">
                <h3 class="project-title">{project.projectKey}</h3>
                <div class="building-info">
                  <span class="building-label">Building:</span>
                  <span class="building-name">{project.projectBuildingKey}</span
                  >
                  <span class="building-number">#{project.buildingNumber}</span>
                </div>
              </div>
            </div>

            <div class="run-id-section">
              <div class="run-id-label">Run ID:</div>
              <div class="run-id-value">{project.runId}</div>
              <button
                class="copy-run-btn"
                on:click={() => {
                  navigator.clipboard.writeText(project.runId);
                  success = `Copied run ID for ${project.projectKey}`;
                  setTimeout(() => (success = ""), 2000);
                }}
                title="Copy run ID"
              >
                📋
              </button>
            </div>
          </div>
        {/each}

        {#if filteredProjects.length === 0}
          <div class="empty-state">
            {projectSearchTerm
              ? `No projects found matching "${projectSearchTerm}"`
              : "No projects available"}
          </div>
        {/if}
      </div>
    </div>
  {/if}

  <!-- Processing Results -->
  {#if processedRuns.length > 0}
    <div class="results-panel">
      <div class="panel-header">
        <h2 class="panel-title">📊 Processing Results</h2>
        <p class="panel-description">
          Results from processing {processedRuns.length} run(s)
        </p>
      </div>

      <div class="results-grid">
        {#each processedRuns as run}
          <div class="result-card">
            <div class="result-header">
              <div class="run-info">
                <h3 class="result-title">{getRunDisplayName(run.runId)}</h3>
                {#if getProjectInfoByRunId(run.runId)}
                  <div class="project-details">
                    <span class="building-label">Building:</span>
                    <span class="building-name"
                      >{getProjectInfoByRunId(run.runId)
                        .projectBuildingKey}</span
                    >
                  </div>
                {:else}
                  <div class="run-id-fallback">Run: {run.runId}</div>
                {/if}
              </div>
              <div class="status-badges">
                {#if run.error}
                  <span class="badge error">❌ Error</span>
                {:else if run.result}
                  <span class="badge success">✅ Success</span>
                {/if}
              </div>
            </div>

            {#if run.error}
              <div class="error-text">{run.error}</div>
            {:else if run.result}
              <div class="stats-grid">
                <div class="stat">
                  <div class="stat-label">New Configurations:</div>
                  <div class="stat-value">
                    {run.result.data.processedAssemblies.length}
                  </div>
                </div>
                <div class="stat">
                  <div class="stat-label">Existing:</div>
                  <div class="stat-value">
                    {run.result.data.existingAssemblies.length}
                  </div>
                </div>
                <div class="stat">
                  <div class="stat-label">Total Combos:</div>
                  <div class="stat-value">{run.result.data.totalCombos}</div>
                </div>
                <div class="stat">
                  <div class="stat-label">Parts Processed:</div>
                  <div class="stat-value">
                    {run.result.data.totalPartsProcessed}
                  </div>
                </div>
              </div>

              {#if Object.keys(run.result.data.comboStats).length > 0}
                <div class="combo-breakdown">
                  <div class="breakdown-label">Combo Breakdown:</div>
                  <div class="combo-tags">
                    {#each Object.entries(run.result.data.comboStats) as [combo, count]}
                      <span class="combo-tag">{combo}: {count}</span>
                    {/each}
                  </div>
                </div>
              {/if}
            {/if}
          </div>
        {/each}
      </div>
    </div>
  {/if}

  <!-- Overlap Detection -->
  {#if Object.keys(overlapData).length > 0}
    <div class="overlaps-panel">
      <div class="panel-header">
        <h2 class="panel-title">🔗 Configuration Overlaps</h2>
        <p class="panel-description">
          Assembly configurations that appear in multiple runs
        </p>
      </div>

      <div class="overlaps-grid">
        {#each Object.entries(overlapData) as [configHash, runIds]}
          <div class="overlap-card">
            <div class="overlap-info">
              <div class="config-hash">{configHash}</div>
              <div class="overlap-count">Found in {runIds.length} runs</div>
            </div>
            <div class="run-tags">
              {#each runIds as runId}
                <span class="run-tag" title="Run ID: {runId}">
                  {getRunDisplayName(runId)}
                </span>
              {/each}
            </div>
          </div>
        {/each}
      </div>
    </div>
  {/if}

  <!-- All Configurations View -->
  {#if showAllConfigurations}
    <div class="configurations-panel">
      <div class="panel-header">
        <h2 class="panel-title">⏰ All Assembly Configurations</h2>
        <p class="panel-description">
          Complete catalog of assembly configurations ({allConfigurations.length}
          total)
        </p>

        <div class="filter-buttons">
          <button
            class="filter-btn {filterByStatus === 'all' ? 'active' : ''}"
            on:click={() => (filterByStatus = "all")}
          >
            All ({allConfigurations.length})
          </button>
          <button
            class="filter-btn {filterByStatus === 'pending' ? 'active' : ''}"
            on:click={() => (filterByStatus = "pending")}
          >
            Pending ({allConfigurations.filter(
              (c) => c.buildStatus === "pending"
            ).length})
          </button>
          <button
            class="filter-btn {filterByStatus === 'building' ? 'active' : ''}"
            on:click={() => (filterByStatus = "building")}
          >
            Building ({allConfigurations.filter(
              (c) => c.buildStatus === "building"
            ).length})
          </button>
          <button
            class="filter-btn {filterByStatus === 'built' ? 'active' : ''}"
            on:click={() => (filterByStatus = "built")}
          >
            Built ({allConfigurations.filter((c) => c.buildStatus === "built")
              .length})
          </button>
          <button
            class="filter-btn {filterByStatus === 'failed' ? 'active' : ''}"
            on:click={() => (filterByStatus = "failed")}
          >
            Failed ({allConfigurations.filter((c) => c.buildStatus === "failed")
              .length})
          </button>
        </div>
      </div>

      <div class="configurations-list">
        {#each filteredConfigurations as config}
          <div class="config-item">
            <div class="config-main">
              <div class="config-header">
                <span class="config-hash">{config.configHash}</span>
                <span class="status-badge {config.buildStatus}">
                  {config.buildStatus}
                </span>
              </div>
              <div class="config-details">
                <span class="assembly-name">{config.assemblyName}</span> •
                Parent: {config.parentName} ({config.parentItemId})
              </div>
              {#if config.comboSource}
                <div class="combo-source">
                  From combo: {config.comboSource}
                </div>
              {/if}
            </div>
            <div class="config-meta">
              <div>Created: {formatTimestamp(config.createdAt)}</div>
              {#if config.atlantisItemId}
                <div class="atlantis-id">
                  Atlantis: {config.atlantisItemId}
                </div>
              {/if}
            </div>
          </div>
        {/each}

        {#if filteredConfigurations.length === 0}
          <div class="empty-state">
            No configurations found for the selected filter
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .wrap-container {
    padding: 2rem;
    max-width: 1400px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 2rem;
    background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%);
    min-height: 100vh;
  }

  .header {
    text-align: center;
    padding: 2rem 0;
  }

  .header-content {
    max-width: 800px;
    margin: 0 auto;
  }

  .title {
    font-size: 2.5rem;
    font-weight: 800;
    background: linear-gradient(135deg, #3b82f6, #8b5cf6);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    margin-bottom: 1rem;
  }

  .subtitle {
    font-size: 1.1rem;
    color: #64748b;
    line-height: 1.6;
  }

  .controls-panel,
  .results-panel,
  .overlaps-panel,
  .configurations-panel,
  .projects-panel {
    background: white;
    border-radius: 12px;
    padding: 2rem;
    box-shadow:
      0 4px 6px -1px rgba(0, 0, 0, 0.1),
      0 2px 4px -1px rgba(0, 0, 0, 0.06);
    border: 1px solid #e2e8f0;
  }

  .panel-header {
    margin-bottom: 2rem;
  }

  .panel-title {
    font-size: 1.5rem;
    font-weight: 700;
    color: #1e293b;
    margin-bottom: 0.5rem;
  }

  .panel-description {
    color: #64748b;
    font-size: 0.95rem;
    line-height: 1.5;
  }

  .control-group {
    margin-bottom: 1.5rem;
  }

  .label {
    display: block;
    font-weight: 600;
    color: #374151;
    margin-bottom: 0.5rem;
    font-size: 0.9rem;
  }

  .input {
    width: 100%;
    padding: 0.75rem;
    border: 2px solid #e5e7eb;
    border-radius: 8px;
    font-size: 1rem;
    transition: all 0.2s ease;
    background: #fafafa;
  }

  .input:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
    background: white;
  }

  .input:disabled {
    background: #f3f4f6;
    color: #9ca3af;
    cursor: not-allowed;
  }

  .textarea {
    min-height: 100px;
    resize: vertical;
    font-family: "Monaco", "Menlo", "Consolas", monospace;
    font-size: 0.9rem;
    line-height: 1.4;
  }

  .control-row {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .btn {
    padding: 0.75rem 1.5rem;
    border: none;
    border-radius: 8px;
    font-weight: 600;
    font-size: 0.95rem;
    cursor: pointer;
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    text-decoration: none;
    position: relative;
    overflow: hidden;
  }

  .btn-primary {
    background: linear-gradient(135deg, #3b82f6, #1d4ed8);
    color: white;
    box-shadow: 0 4px 14px 0 rgba(59, 130, 246, 0.39);
  }

  .btn-primary:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 7px 21px 0 rgba(59, 130, 246, 0.45);
  }

  .btn-secondary {
    background: white;
    color: #374151;
    border: 2px solid #e5e7eb;
  }

  .btn-secondary:hover:not(:disabled) {
    background: #f9fafb;
    border-color: #d1d5db;
    transform: translateY(-1px);
  }

  .btn-success {
    background: linear-gradient(135deg, #10b981, #047857);
    color: white;
    box-shadow: 0 4px 14px 0 rgba(16, 185, 129, 0.39);
  }

  .btn-success:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 7px 21px 0 rgba(16, 185, 129, 0.45);
  }

  .btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none !important;
  }

  .btn.loading {
    color: transparent;
  }

  .spinner {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 20px;
    height: 20px;
    border: 2px solid transparent;
    border-top: 2px solid currentColor;
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    0% {
      transform: translate(-50%, -50%) rotate(0deg);
    }
    100% {
      transform: translate(-50%, -50%) rotate(360deg);
    }
  }

  .message-box {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 1rem;
    border-radius: 8px;
    margin-top: 1rem;
  }

  .message-box.error {
    background: #fef2f2;
    border: 1px solid #fca5a5;
  }

  .message-box.success {
    background: #f0fdf4;
    border: 1px solid #86efac;
  }

  .message-icon {
    font-size: 1.1rem;
    flex-shrink: 0;
  }

  .message-text {
    color: #374151;
    font-size: 0.9rem;
    line-height: 1.5;
  }

  .message-box.error .message-text {
    color: #b91c1c;
  }

  .message-box.success .message-text {
    color: #166534;
  }

  /* Results Panel Styles */
  .results-grid {
    display: grid;
    gap: 1.5rem;
  }

  .result-card {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 1.5rem;
    background: #fafafa;
  }

  .result-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 1rem;
    gap: 1rem;
  }

  .run-info {
    flex-grow: 1;
  }

  .result-title {
    font-weight: 700;
    color: #1e293b;
    font-size: 1.2rem;
    margin-bottom: 0.5rem;
  }

  .project-details {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.9rem;
  }

  .project-details .building-label {
    color: #64748b;
    font-weight: 600;
  }

  .project-details .building-name {
    color: #374151;
    font-weight: 500;
    background: #f1f5f9;
    padding: 0.2rem 0.6rem;
    border-radius: 4px;
    font-size: 0.85rem;
  }

  .run-id-fallback {
    font-size: 0.85rem;
    color: #6b7280;
    font-family: "Monaco", "Menlo", "Consolas", monospace;
  }

  .status-badges {
    display: flex;
    gap: 0.5rem;
  }

  .badge {
    padding: 0.25rem 0.75rem;
    border-radius: 6px;
    font-size: 0.8rem;
    font-weight: 600;
  }

  .badge.success {
    background: #dcfce7;
    color: #166534;
  }

  .badge.error {
    background: #fef2f2;
    color: #b91c1c;
  }

  .error-text {
    color: #b91c1c;
    font-size: 0.9rem;
    font-style: italic;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 1rem;
    margin-bottom: 1rem;
  }

  .stat {
    text-align: center;
    padding: 1rem;
    background: white;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
  }

  .stat-label {
    font-size: 0.8rem;
    color: #64748b;
    margin-bottom: 0.5rem;
  }

  .stat-value {
    font-size: 1.5rem;
    font-weight: 700;
    color: #1e293b;
  }

  .combo-breakdown {
    margin-top: 1rem;
    padding-top: 1rem;
    border-top: 1px solid #e2e8f0;
  }

  .breakdown-label {
    font-size: 0.9rem;
    font-weight: 600;
    color: #374151;
    margin-bottom: 0.5rem;
  }

  .combo-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .combo-tag {
    background: #f1f5f9;
    color: #475569;
    padding: 0.25rem 0.75rem;
    border-radius: 4px;
    font-size: 0.8rem;
    font-weight: 500;
    border: 1px solid #e2e8f0;
  }

  /* Overlaps Panel Styles */
  .overlaps-grid {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .overlap-card {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem;
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-radius: 8px;
  }

  .overlap-info {
    flex-grow: 1;
  }

  .config-hash {
    font-family: "Monaco", "Menlo", "Consolas", monospace;
    font-size: 0.9rem;
    font-weight: 600;
    color: #92400e;
  }

  .overlap-count {
    font-size: 0.8rem;
    color: #78716c;
    margin-top: 0.25rem;
  }

  .run-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .run-tag {
    background: #fef3c7;
    color: #92400e;
    padding: 0.25rem 0.75rem;
    border-radius: 4px;
    font-size: 0.8rem;
    font-weight: 500;
    border: 1px solid #fde68a;
  }

  /* Configurations Panel Styles */
  .filter-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1rem;
  }

  .filter-btn {
    padding: 0.5rem 1rem;
    border: 2px solid #e2e8f0;
    background: white;
    color: #64748b;
    border-radius: 6px;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .filter-btn.active {
    background: #3b82f6;
    color: white;
    border-color: #3b82f6;
  }

  .filter-btn:hover:not(.active) {
    border-color: #cbd5e1;
    background: #f8fafc;
  }

  .configurations-list {
    max-height: 500px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .config-item {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 1rem;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: white;
    transition: all 0.2s ease;
  }

  .config-item:hover {
    border-color: #cbd5e1;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
  }

  .config-main {
    flex-grow: 1;
  }

  .config-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.5rem;
  }

  .config-hash {
    font-family: "Monaco", "Menlo", "Consolas", monospace;
    font-size: 0.85rem;
    font-weight: 600;
    color: #1e293b;
  }

  .status-badge {
    padding: 0.2rem 0.6rem;
    border-radius: 4px;
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: capitalize;
  }

  .status-badge.built {
    background: #dcfce7;
    color: #166534;
  }

  .status-badge.building {
    background: #fef3c7;
    color: #92400e;
  }

  .status-badge.pending {
    background: #f1f5f9;
    color: #475569;
  }

  .status-badge.failed {
    background: #fef2f2;
    color: #b91c1c;
  }

  .config-details {
    color: #64748b;
    font-size: 0.9rem;
    margin-bottom: 0.25rem;
  }

  .assembly-name {
    font-weight: 600;
    color: #374151;
  }

  .combo-source {
    color: #94a3b8;
    font-size: 0.8rem;
  }

  .config-meta {
    text-align: right;
    font-size: 0.8rem;
    color: #94a3b8;
  }

  .atlantis-id {
    font-weight: 600;
    color: #059669;
    margin-top: 0.25rem;
  }

  .empty-state {
    text-align: center;
    padding: 2rem;
    color: #94a3b8;
    font-style: italic;
  }

  /* Projects Panel Styles */
  .project-controls {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    margin-bottom: 2rem;
  }

  .project-actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 1rem;
  }

  .selection-info {
    font-weight: 600;
    color: #374151;
    font-size: 0.9rem;
  }

  .action-buttons {
    display: flex;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .projects-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 1rem;
    max-height: 600px;
    overflow-y: auto;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 1rem;
    background: #f8fafc;
  }

  .project-card {
    background: white;
    border: 2px solid #e2e8f0;
    border-radius: 8px;
    padding: 1rem;
    transition: all 0.2s ease;
    cursor: pointer;
  }

  .project-card:hover {
    border-color: #cbd5e1;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    transform: translateY(-1px);
  }

  .project-card.selected {
    border-color: #3b82f6;
    background: #eff6ff;
    box-shadow: 0 4px 6px -1px rgba(59, 130, 246, 0.2);
  }

  .project-header {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    margin-bottom: 1rem;
  }

  .project-checkbox {
    margin-top: 0.25rem;
    width: 1.2rem;
    height: 1.2rem;
    cursor: pointer;
  }

  .project-info {
    flex-grow: 1;
  }

  .project-title {
    font-size: 1.1rem;
    font-weight: 700;
    color: #1e293b;
    margin: 0 0 0.5rem 0;
    line-height: 1.3;
  }

  .building-info {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
    font-size: 0.9rem;
  }

  .building-label {
    color: #64748b;
    font-weight: 600;
  }

  .building-name {
    color: #374151;
    font-weight: 500;
  }

  .building-number {
    background: #f1f5f9;
    color: #475569;
    padding: 0.2rem 0.5rem;
    border-radius: 4px;
    font-size: 0.8rem;
    font-weight: 600;
  }

  .run-id-section {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem;
    background: #f8fafc;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
  }

  .run-id-label {
    font-size: 0.8rem;
    color: #64748b;
    font-weight: 600;
    flex-shrink: 0;
  }

  .run-id-value {
    font-family: "Monaco", "Menlo", "Consolas", monospace;
    font-size: 0.8rem;
    color: #475569;
    flex-grow: 1;
    word-break: break-all;
    line-height: 1.3;
  }

  .copy-run-btn {
    background: #3b82f6;
    color: white;
    border: none;
    padding: 0.25rem 0.5rem;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.9rem;
    transition: all 0.2s ease;
    flex-shrink: 0;
  }

  .copy-run-btn:hover {
    background: #2563eb;
    transform: scale(1.05);
  }

  @media (max-width: 768px) {
    .wrap-container {
      padding: 1rem;
      gap: 1.5rem;
    }

    .title {
      font-size: 2rem;
    }

    .control-row {
      flex-direction: column;
    }

    .btn {
      width: 100%;
      justify-content: center;
    }

    .stats-grid {
      grid-template-columns: repeat(2, 1fr);
    }

    .overlap-card,
    .config-item {
      flex-direction: column;
      align-items: stretch;
      gap: 1rem;
    }

    .config-meta {
      text-align: left;
    }

    /* Mobile responsive for projects */
    .projects-grid {
      grid-template-columns: 1fr;
      max-height: 400px;
    }

    .project-actions {
      flex-direction: column;
      align-items: stretch;
    }

    .action-buttons {
      justify-content: center;
    }

    .btn {
      width: auto;
      justify-content: center;
    }
  }
</style>
