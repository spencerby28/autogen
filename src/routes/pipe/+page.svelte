<script lang="ts">
  import { onMount } from "svelte";

  // Endpoint definitions
  interface EndpointParam {
    name: string;
    type: "string" | "number" | "boolean" | "array" | "object" | "json";
    required: boolean;
    description: string;
    placeholder?: string;
    default?: any;
  }

  interface Endpoint {
    id: string;
    name: string;
    method: string;
    path: string;
    description: string;
    params: EndpointParam[];
    icon: string;
  }

  const endpoints: Endpoint[] = [
    {
      id: "assemble-project",
      name: "Create Template Project",
      method: "POST",
      path: "/assemble/project",
      icon: "🏗️",
      description:
        "Queue template project assembly using job system. Create or update a template project and enqueue build jobs for all assemblies.",
      params: [
        {
          name: "projectId",
          type: "string",
          required: true,
          description: "Project identifier",
          placeholder: "CS486",
        },
        {
          name: "gridTemplateId",
          type: "string",
          required: true,
          description: "Grid template identifier",
          placeholder: "GRID_TEMPLATE_001",
        },
        {
          name: "comboAssembly",
          type: "json",
          required: true,
          description: "Combo assembly definitions (JSON)",
          placeholder: `{
  "overall": {
    "content": {"name": "OVERALL COMBO ASM"},
    "properties": {"createdBy": "user"}
  },
  "unit": {
    "content": {"name": "UNIT COMBO ASM", "parent": "overall"},
    "properties": {"createdBy": "user"}
  }
}`,
        },
        {
          name: "projectPlanId",
          type: "string",
          required: false,
          description: "Project plan identifier",
          placeholder: "PROJECT_PLAN_001",
        },
        {
          name: "buildingId",
          type: "number",
          required: true,
          description: "Building identifier (integer)",
          placeholder: "123",
        },
        {
          name: "runId",
          type: "string",
          required: false,
          description: "Bob run ID",
          placeholder: "RUN123456",
        },
      ],
    },
    {
      id: "assemble-tree",
      name: "Fetch Assembly Tree",
      method: "POST",
      path: "/assemble",
      icon: "🌲",
      description:
        "Fetch Bob run data and transform to tree structure. Organizes overall/unit combos, product groups, and wrapped assemblies hierarchically.",
      params: [
        {
          name: "runId",
          type: "string",
          required: true,
          description: "Bob run ID to fetch",
          placeholder: "RUN123456",
        },
        {
          name: "comboAssembly",
          type: "json",
          required: true,
          description: "Combo assembly definitions (JSON)",
          placeholder: `{
  "overall": {
    "content": {"name": "OVERALL COMBO ASM"}
  },
  "unit": {
    "content": {"name": "UNIT COMBO ASM", "parent": "overall"}
  }
}`,
        },
        {
          name: "includeHash",
          type: "boolean",
          required: true,
          description: "Whether to include hash processing and CSYS data",
          default: false,
        },
        {
          name: "name",
          type: "string",
          required: true,
          description: "Assembly name identifier",
          placeholder: "PROJ-001",
        },
        {
          name: "projectPlanId",
          type: "string",
          required: false,
          description: "Project plan ID",
          placeholder: "PLAN-2024-001",
        },
        {
          name: "buildingId",
          type: "string",
          required: false,
          description: "Building identifier",
          placeholder: "BLDG-001",
        },
        {
          name: "gridTemplateId",
          type: "string",
          required: false,
          description: "Grid template identifier",
          placeholder: "GRID-TEMPLATE-001",
        },
      ],
    },
    {
      id: "assemble-combo",
      name: "Generate Combo Assemblies",
      method: "POST",
      path: "/assemble/combo",
      icon: "🎯",
      description:
        "Generate combo assemblies and queue build/placement jobs with proper CSYS bulk fetching and dependency management.",
      params: [
        {
          name: "runId",
          type: "string",
          required: true,
          description: "Bob run ID",
          placeholder: "RUN123",
        },
        {
          name: "itemId",
          type: "string",
          required: false,
          description: "Existing Atlantis item ID to PATCH (omit for POST)",
          placeholder: "TC000001",
        },
        {
          name: "comboAssemblies",
          type: "array",
          required: true,
          description: "Combo assembly keys to process (comma-separated)",
          placeholder: "facadeCombo,roofCombo",
        },
      ],
    },
    {
      id: "assemble-update",
      name: "Update Assembly Placement",
      method: "POST",
      path: "/assemble/update",
      icon: "🔄",
      description:
        "Queue placement jobs for product groups and wrapped assemblies. At least one of productGroups or configHashes is required.",
      params: [
        {
          name: "runId",
          type: "string",
          required: true,
          description: "Bob run ID",
          placeholder: "RUN123",
        },
        {
          name: "itemId",
          type: "string",
          required: false,
          description: "Required when productGroups are provided",
          placeholder: "TC000001",
        },
        {
          name: "productGroups",
          type: "array",
          required: false,
          description: "Product group filenames to place (comma-separated)",
          placeholder: "Awning,Wood Facade Panel Assembly",
        },
        {
          name: "configHashes",
          type: "array",
          required: false,
          description:
            "Wrapped assembly config hashes to queue (comma-separated)",
          placeholder: "HASH123,HASH456",
        },
      ],
    },
    {
      id: "assemble-recipe",
      name: "Queue Assembly Builds",
      method: "POST",
      path: "/assemble/recipe",
      icon: "⚙️",
      description:
        "Enqueue one or more configuration hashes for asynchronous processing. Checks for already-built assemblies unless force=true.",
      params: [
        {
          name: "configHashes",
          type: "array",
          required: true,
          description: "Configuration hashes to build (comma-separated)",
          placeholder: "hash1abc,hash2def",
        },
        {
          name: "force",
          type: "boolean",
          required: false,
          description: "Force rebuild even if already built",
          default: false,
        },
      ],
    },
  ];

  // State
  let selectedEndpoint: Endpoint | null = null;
  let formValues: Record<string, any> = {};
  let loading = false;
  let error = "";
  let response: any = null;
  let responseTime = 0;

  // Select endpoint
  function selectEndpoint(endpoint: Endpoint) {
    selectedEndpoint = endpoint;
    formValues = {};
    response = null;
    error = "";
    responseTime = 0;

    // Initialize form values with defaults
    endpoint.params.forEach((param) => {
      if (param.default !== undefined) {
        formValues[param.name] = param.default;
      } else if (param.type === "boolean") {
        formValues[param.name] = false;
      } else {
        formValues[param.name] = "";
      }
    });
  }

  // Build request payload
  function buildPayload(): any {
    if (!selectedEndpoint) return {};

    const payload: any = {};

    selectedEndpoint.params.forEach((param) => {
      const value = formValues[param.name];

      // Skip empty optional fields
      if (
        !param.required &&
        (value === "" || value === null || value === undefined)
      ) {
        return;
      }

      // Convert types
      if (param.type === "number") {
        payload[param.name] = Number(value);
      } else if (param.type === "boolean") {
        payload[param.name] = Boolean(value);
      } else if (param.type === "array") {
        payload[param.name] = value
          .split(",")
          .map((v: string) => v.trim())
          .filter(Boolean);
      } else if (param.type === "json") {
        try {
          payload[param.name] = JSON.parse(value);
        } catch (e) {
          throw new Error(`Invalid JSON for ${param.name}`);
        }
      } else {
        payload[param.name] = value;
      }
    });

    return payload;
  }

  // Execute request
  async function executeRequest() {
    if (!selectedEndpoint) return;

    loading = true;
    error = "";
    response = null;
    responseTime = 0;

    try {
      const payload = buildPayload();
      const startTime = performance.now();

      // Build query params for GET-like params
      const queryParams = new URLSearchParams();
      if (selectedEndpoint.id === "assemble-recipe" && formValues.force) {
        queryParams.append("force", "true");
      }

      const queryString = queryParams.toString();
      const url = `/api${selectedEndpoint.path}${queryString ? `?${queryString}` : ""}`;

      const res = await fetch(url, {
        method: selectedEndpoint.method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const endTime = performance.now();
      responseTime = Math.round(endTime - startTime);

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.error || data.data || `HTTP ${res.status}: ${res.statusText}`
        );
      }

      response = data;
    } catch (err) {
      error = err instanceof Error ? err.message : "Unknown error occurred";
    } finally {
      loading = false;
    }
  }

  // Format JSON
  function formatJson(obj: any): string {
    return JSON.stringify(obj, null, 2);
  }

  // Copy to clipboard
  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
  }

  // Auto-select first endpoint on mount
  onMount(() => {
    if (endpoints.length > 0) {
      selectEndpoint(endpoints[0]);
    }
  });
</script>

<div class="pipe-container">
  <!-- Header -->
  <div class="header">
    <div class="header-content">
      <h1 class="title">🚀 Pipe - Assembly API Explorer</h1>
      <p class="subtitle">
        Professional API testing interface for all Pipe assembly endpoints
      </p>
    </div>
  </div>

  <div class="main-layout">
    <!-- Sidebar: Endpoint List -->
    <aside class="sidebar">
      <div class="sidebar-header">
        <h2>Endpoints</h2>
        <span class="endpoint-count">{endpoints.length} available</span>
      </div>

      <nav class="endpoint-list">
        {#each endpoints as endpoint (endpoint.id)}
          <button
            class="endpoint-item {selectedEndpoint?.id === endpoint.id
              ? 'active'
              : ''}"
            on:click={() => selectEndpoint(endpoint)}
          >
            <div class="endpoint-icon">{endpoint.icon}</div>
            <div class="endpoint-info">
              <div class="endpoint-name">{endpoint.name}</div>
              <div class="endpoint-meta">
                <span class="method method-{endpoint.method.toLowerCase()}"
                  >{endpoint.method}</span
                >
                <span class="path">{endpoint.path}</span>
              </div>
            </div>
          </button>
        {/each}
      </nav>
    </aside>

    <!-- Main Content -->
    <main class="content">
      {#if selectedEndpoint}
        <!-- Endpoint Details -->
        <div class="endpoint-details">
          <div class="endpoint-header">
            <div class="endpoint-title-row">
              <span class="endpoint-icon-large">{selectedEndpoint.icon}</span>
              <div>
                <h2 class="endpoint-title">{selectedEndpoint.name}</h2>
                <p class="endpoint-description">
                  {selectedEndpoint.description}
                </p>
              </div>
            </div>
            <div class="endpoint-badge">
              <span
                class="method method-{selectedEndpoint.method.toLowerCase()}"
                >{selectedEndpoint.method}</span
              >
              <span class="path-badge">{selectedEndpoint.path}</span>
            </div>
          </div>

          <!-- Request Form -->
          <div class="request-section">
            <h3 class="section-title">Request Parameters</h3>

            <form
              class="request-form"
              on:submit|preventDefault={executeRequest}
            >
              {#each selectedEndpoint.params as param (param.name)}
                <div class="form-group">
                  <label class="form-label" for={param.name}>
                    {param.name}
                    {#if param.required}
                      <span class="required-badge">required</span>
                    {:else}
                      <span class="optional-badge">optional</span>
                    {/if}
                  </label>

                  <div class="form-description">{param.description}</div>

                  {#if param.type === "boolean"}
                    <label class="checkbox-wrapper">
                      <input
                        type="checkbox"
                        id={param.name}
                        bind:checked={formValues[param.name]}
                      />
                      <span>Enable {param.name}</span>
                    </label>
                  {:else if param.type === "json"}
                    <textarea
                      id={param.name}
                      class="form-input form-textarea"
                      bind:value={formValues[param.name]}
                      placeholder={param.placeholder}
                      rows="8"
                      required={param.required}
                    />
                  {:else if param.type === "number"}
                    <input
                      id={param.name}
                      type="number"
                      class="form-input"
                      bind:value={formValues[param.name]}
                      placeholder={param.placeholder}
                      required={param.required}
                    />
                  {:else if param.type === "array"}
                    <input
                      id={param.name}
                      type="text"
                      class="form-input"
                      bind:value={formValues[param.name]}
                      placeholder={param.placeholder}
                      required={param.required}
                    />
                    <div class="input-hint">Comma-separated values</div>
                  {:else}
                    <input
                      id={param.name}
                      type="text"
                      class="form-input"
                      bind:value={formValues[param.name]}
                      placeholder={param.placeholder}
                      required={param.required}
                    />
                  {/if}
                </div>
              {/each}

              <button
                type="submit"
                class="btn btn-execute {loading ? 'loading' : ''}"
                disabled={loading}
              >
                {#if loading}
                  <div class="spinner"></div>
                  Processing...
                {:else}
                  ▶ Execute Request
                {/if}
              </button>
            </form>
          </div>

          <!-- Error Display -->
          {#if error}
            <div class="alert alert-error">
              <div class="alert-icon">❌</div>
              <div class="alert-content">
                <div class="alert-title">Request Failed</div>
                <div class="alert-message">{error}</div>
              </div>
            </div>
          {/if}

          <!-- Response Display -->
          {#if response}
            <div class="response-section">
              <div class="response-header">
                <div class="response-title-row">
                  <h3 class="section-title">Response</h3>
                  <div class="response-meta">
                    <span class="status-badge status-success">200 OK</span>
                    <span class="response-time">{responseTime}ms</span>
                  </div>
                </div>
                <button
                  class="btn-copy"
                  on:click={() => copyToClipboard(formatJson(response))}
                >
                  📋 Copy
                </button>
              </div>

              <div class="response-body">
                <pre class="json-viewer">{formatJson(response)}</pre>
              </div>
            </div>
          {/if}
        </div>
      {:else}
        <div class="empty-state">
          <div class="empty-icon">🔍</div>
          <h3>Select an endpoint to get started</h3>
          <p>
            Choose an endpoint from the sidebar to view its parameters and test
            it.
          </p>
        </div>
      {/if}
    </main>
  </div>
</div>

<style>
  @import url("https://fonts.googleapis.com/css2?family=Berkeley+Mono:wght@400;500;600&display=swap");

  :global(body) {
    margin: 0;
    padding: 0;
  }

  .pipe-container {
    min-height: 100vh;
    background: #0a0a0a;
    color: #e5e5e5;
    font-family: "Berkeley Mono", "SF Mono", Monaco, "Cascadia Code",
      "Roboto Mono", Consolas, "Courier New", monospace;
  }

  /* Header */
  .header {
    padding: 2rem;
    border-bottom: 1px solid #333;
    background: linear-gradient(135deg, #1a1a1a 0%, #2a2a2a 100%);
  }

  .header-content {
    max-width: 1600px;
    margin: 0 auto;
    text-align: center;
  }

  .title {
    font-size: 2.5rem;
    font-weight: 600;
    margin: 0 0 0.5rem 0;
    background: linear-gradient(135deg, #00d4ff, #5b63d3);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }

  .subtitle {
    font-size: 1rem;
    color: #888;
    margin: 0;
    font-weight: 400;
  }

  /* Main Layout */
  .main-layout {
    display: grid;
    grid-template-columns: 350px 1fr;
    max-width: 1600px;
    margin: 0 auto;
    min-height: calc(100vh - 130px);
  }

  /* Sidebar */
  .sidebar {
    background: #111;
    border-right: 1px solid #333;
    overflow-y: auto;
    position: sticky;
    top: 0;
    height: calc(100vh - 130px);
  }

  .sidebar-header {
    padding: 1.5rem;
    border-bottom: 1px solid #333;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .sidebar-header h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 600;
    color: #e5e5e5;
  }

  .endpoint-count {
    font-size: 0.75rem;
    color: #888;
    background: #222;
    padding: 0.25rem 0.5rem;
    border-radius: 0.25rem;
  }

  .endpoint-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 1rem;
  }

  .endpoint-item {
    display: flex;
    gap: 1rem;
    padding: 1rem;
    background: #1a1a1a;
    border: 1px solid #333;
    border-radius: 0.5rem;
    cursor: pointer;
    transition: all 0.2s ease;
    text-align: left;
    font-family: inherit;
    color: inherit;
  }

  .endpoint-item:hover {
    background: #222;
    border-color: #00d4ff;
    transform: translateX(4px);
  }

  .endpoint-item.active {
    background: linear-gradient(
      135deg,
      rgba(0, 212, 255, 0.1),
      rgba(91, 99, 211, 0.1)
    );
    border-color: #00d4ff;
    box-shadow: 0 0 20px rgba(0, 212, 255, 0.2);
  }

  .endpoint-icon {
    font-size: 1.5rem;
    flex-shrink: 0;
  }

  .endpoint-info {
    flex: 1;
    min-width: 0;
  }

  .endpoint-name {
    font-size: 0.875rem;
    font-weight: 600;
    color: #e5e5e5;
    margin-bottom: 0.5rem;
  }

  .endpoint-meta {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }

  .method {
    font-size: 0.65rem;
    font-weight: 600;
    padding: 0.25rem 0.5rem;
    border-radius: 0.25rem;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .method-post {
    background: #22c55e;
    color: #000;
  }

  .method-get {
    background: #3b82f6;
    color: #fff;
  }

  .path {
    font-size: 0.7rem;
    color: #888;
    font-family: monospace;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Content Area */
  .content {
    background: #0a0a0a;
    overflow-y: auto;
  }

  .endpoint-details {
    padding: 2rem;
    max-width: 1000px;
  }

  .endpoint-header {
    margin-bottom: 2rem;
    padding-bottom: 1.5rem;
    border-bottom: 1px solid #333;
  }

  .endpoint-title-row {
    display: flex;
    gap: 1rem;
    align-items: start;
    margin-bottom: 1rem;
  }

  .endpoint-icon-large {
    font-size: 3rem;
    flex-shrink: 0;
  }

  .endpoint-title {
    font-size: 1.75rem;
    font-weight: 600;
    margin: 0 0 0.5rem 0;
    color: #e5e5e5;
  }

  .endpoint-description {
    font-size: 0.95rem;
    color: #aaa;
    line-height: 1.6;
    margin: 0;
  }

  .endpoint-badge {
    display: flex;
    gap: 0.75rem;
    align-items: center;
  }

  .path-badge {
    font-size: 0.875rem;
    color: #00d4ff;
    font-family: monospace;
    background: rgba(0, 212, 255, 0.1);
    padding: 0.5rem 1rem;
    border-radius: 0.375rem;
    border: 1px solid #00d4ff;
  }

  /* Request Section */
  .request-section {
    background: #111;
    border: 1px solid #333;
    border-radius: 0.5rem;
    padding: 1.5rem;
    margin-bottom: 1.5rem;
  }

  .section-title {
    font-size: 1.25rem;
    font-weight: 600;
    margin: 0 0 1.5rem 0;
    color: #e5e5e5;
  }

  .request-form {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .form-label {
    font-size: 0.875rem;
    font-weight: 600;
    color: #e5e5e5;
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  .required-badge {
    font-size: 0.65rem;
    background: #ef4444;
    color: #fff;
    padding: 0.125rem 0.375rem;
    border-radius: 0.25rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .optional-badge {
    font-size: 0.65rem;
    background: #444;
    color: #aaa;
    padding: 0.125rem 0.375rem;
    border-radius: 0.25rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .form-description {
    font-size: 0.8rem;
    color: #888;
    line-height: 1.4;
  }

  .form-input {
    padding: 0.75rem;
    background: #1a1a1a;
    border: 1px solid #444;
    border-radius: 0.375rem;
    color: #e5e5e5;
    font-family: "Berkeley Mono", monospace;
    font-size: 0.875rem;
    transition: all 0.2s ease;
  }

  .form-input:focus {
    outline: none;
    border-color: #00d4ff;
    box-shadow: 0 0 0 3px rgba(0, 212, 255, 0.1);
  }

  .form-textarea {
    resize: vertical;
    min-height: 120px;
    font-family: "Berkeley Mono", monospace;
  }

  .checkbox-wrapper {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem;
    background: #1a1a1a;
    border: 1px solid #444;
    border-radius: 0.375rem;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .checkbox-wrapper:hover {
    border-color: #00d4ff;
    background: #222;
  }

  .checkbox-wrapper input[type="checkbox"] {
    width: 18px;
    height: 18px;
    accent-color: #00d4ff;
    cursor: pointer;
  }

  .checkbox-wrapper span {
    font-size: 0.875rem;
    color: #e5e5e5;
  }

  .input-hint {
    font-size: 0.75rem;
    color: #666;
    font-style: italic;
  }

  /* Buttons */
  .btn {
    padding: 0.875rem 1.5rem;
    border: none;
    border-radius: 0.375rem;
    font-family: inherit;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
  }

  .btn-execute {
    background: linear-gradient(135deg, #00ff88, #00d4ff);
    color: #000;
    margin-top: 0.5rem;
  }

  .btn-execute:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 8px 24px rgba(0, 255, 136, 0.3);
  }

  .btn-execute:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
  }

  .btn-copy {
    padding: 0.5rem 1rem;
    background: #333;
    border: 1px solid #555;
    border-radius: 0.375rem;
    color: #e5e5e5;
    font-family: inherit;
    font-size: 0.8rem;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .btn-copy:hover {
    background: #444;
    border-color: #00d4ff;
    color: #00d4ff;
  }

  .spinner {
    width: 1rem;
    height: 1rem;
    border: 2px solid rgba(0, 0, 0, 0.3);
    border-top: 2px solid currentColor;
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  /* Alerts */
  .alert {
    padding: 1rem;
    border-radius: 0.5rem;
    margin-bottom: 1.5rem;
    display: flex;
    gap: 1rem;
    align-items: start;
  }

  .alert-error {
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid #ef4444;
  }

  .alert-icon {
    font-size: 1.5rem;
    flex-shrink: 0;
  }

  .alert-content {
    flex: 1;
  }

  .alert-title {
    font-size: 0.875rem;
    font-weight: 600;
    color: #fca5a5;
    margin-bottom: 0.25rem;
  }

  .alert-message {
    font-size: 0.875rem;
    color: #fca5a5;
    line-height: 1.5;
  }

  /* Response Section */
  .response-section {
    background: #111;
    border: 1px solid #333;
    border-radius: 0.5rem;
    overflow: hidden;
  }

  .response-header {
    padding: 1rem 1.5rem;
    background: #1a1a1a;
    border-bottom: 1px solid #333;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .response-title-row {
    display: flex;
    gap: 1rem;
    align-items: center;
  }

  .response-meta {
    display: flex;
    gap: 0.75rem;
    align-items: center;
  }

  .status-badge {
    font-size: 0.75rem;
    font-weight: 600;
    padding: 0.25rem 0.5rem;
    border-radius: 0.25rem;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .status-success {
    background: #22c55e;
    color: #000;
  }

  .response-time {
    font-size: 0.8rem;
    color: #00d4ff;
    font-weight: 600;
  }

  .response-body {
    padding: 1.5rem;
    overflow-x: auto;
  }

  .json-viewer {
    margin: 0;
    padding: 1rem;
    background: #0a0a0a;
    border: 1px solid #333;
    border-radius: 0.375rem;
    color: #00ff88;
    font-family: "Berkeley Mono", monospace;
    font-size: 0.8rem;
    line-height: 1.6;
    overflow-x: auto;
  }

  /* Empty State */
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 4rem 2rem;
    text-align: center;
    min-height: 400px;
  }

  .empty-icon {
    font-size: 4rem;
    margin-bottom: 1rem;
    opacity: 0.5;
  }

  .empty-state h3 {
    font-size: 1.5rem;
    font-weight: 600;
    color: #e5e5e5;
    margin: 0 0 0.5rem 0;
  }

  .empty-state p {
    font-size: 1rem;
    color: #888;
    margin: 0;
  }

  /* Responsive */
  @media (max-width: 1024px) {
    .main-layout {
      grid-template-columns: 1fr;
    }

    .sidebar {
      position: static;
      height: auto;
      border-right: none;
      border-bottom: 1px solid #333;
    }

    .endpoint-item:hover {
      transform: none;
    }
  }
</style>
