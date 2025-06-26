export interface Store<T = any> {
  /** Svelte store identifier */
  name: string;
  /** Reactive value type */
  valueType: string;
  /** Brief description of what it represents */
  description: string;
}

export interface DerivedStore {
  name: string;
  /** Names of source stores the derived value depends on */
  sources: string[];
  description: string;
}

export interface SideEffect {
  name: string;
  /** Trigger conditions (usually store subscriptions or lifecycle hooks) */
  triggers: string[];
  /** Network or imperative calls executed */
  action: string;
}

export interface UiEventHandler {
  name: string;
  /** UI component that emits the event */
  sourceComponent: string;
  /** Stores/functions mutated or invoked */
  effects: string[];
  description: string;
}

export interface DataFlowModel {
  stores: Store[];
  derivedStores: DerivedStore[];
  sideEffects: SideEffect[];
  uiEventHandlers: UiEventHandler[];
}

// -------------------------------------------------------------
// Concrete model for src/routes/combo/+page.svelte
// -------------------------------------------------------------
export const comboPageModel: DataFlowModel = {
  stores: [
    {
      name: "runData",
      valueType: "RunApiResponse | null",
      description:
        "Active run meta-data and geometry outputs returned by CoverApi",
    },
    {
      name: "csysData",
      valueType: "CsysEntry[] | null",
      description:
        "Cached coordinate-system (CSYS) transforms for each itemId/revision",
    },
    {
      name: "assembliesData",
      valueType: "any[] | null",
      description: "List of pre-existing combo assemblies persisted in DB",
    },
    {
      name: "loading",
      valueType: "boolean",
      description: "Spinner for initial data fetch",
    },
    {
      name: "building",
      valueType: "Record<string, boolean>",
      description: "Per-hash build flag for non-centred assemblies",
    },
    {
      name: "buildingCentered",
      valueType: "Record<string, boolean>",
      description: "Per-hash build flag for centred assemblies",
    },
    {
      name: "buildingAllCentered",
      valueType: "boolean",
      description:
        "Global flag while 'Build All Centered' batch job is running",
    },
    {
      name: "buildResponses",
      valueType: "Record<string, any>",
      description: "HTTP responses for non-centred builds keyed by hash",
    },
    {
      name: "buildCenteredResponses",
      valueType: "Record<string, any>",
      description: "HTTP responses for centred builds keyed by hash",
    },
    {
      name: "buildingPlaceWorld",
      valueType: "boolean",
      description: "Flag while world-placement assembly is being generated",
    },
    {
      name: "placeWorldResponse",
      valueType: "any | null",
      description: "Latest API payload returned from place-in-world assembly",
    },
    {
      name: "expandedGroups",
      valueType: "Record<string, boolean>",
      description: "Accordion open/close state per parent-hash",
    },
    {
      name: "assembliesBeingBuilt",
      valueType: "Record<string, Promise<any>>",
      description:
        "Promises for in-flight centre-builds to dedupe concurrent calls",
    },
    {
      name: "builtAssemblyCache",
      valueType: "Record<string, any>",
      description:
        "Local session cache of centred assemblies (itemId/revision) by hash",
    },
    {
      name: "runRevisions",
      valueType: "any[]",
      description: "Avail­able run revisions for dropdown",
    },
    {
      name: "selectedRunIdStore",
      valueType: "string | null",
      description: "Currently selected runId",
    },
    {
      name: "selectedFilenames",
      valueType: "string[]",
      description:
        "Whitelist of productGroup filenames to include in processedOutputs",
    },
    {
      name: "selectedSet",
      valueType: "string",
      description: "Chosen assembly-set preset (e.g. pbeam-tiedown)",
    },
    {
      name: "groupHashTitles",
      valueType: "Record<string,string>",
      description:
        "Map parent-hash → deterministic title (currently same as hash)",
    },
  ],

  derivedStores: [
    {
      name: "processedOutputs",
      sources: ["runData", "csysData", "selectedFilenames", "selectedSet"],
      description:
        "Normalises raw CoverApi outputs into SimplifiedOutput groups partitioned by filename (parent/child)",
    },
    {
      name: "assemblyGroups",
      sources: ["processedOutputs", "selectedSet"],
      description:
        "Produces parent→children intersection groupings with geometry tests",
    },
    {
      name: "summary",
      sources: ["processedOutputs", "assemblyGroups", "selectedSet"],
      description: "Aggregated counts used for sidebar stats",
    },
  ],

  sideEffects: [
    {
      name: "onMount initial fetch",
      triggers: ["onMount"],
      action: "fetchRunRevisions → fetchRunContent, fetchCsys, fetchAssemblies",
    },
    {
      name: "run selection",
      triggers: ["selectedRunIdStore.subscribe"],
      action: "CoverApi.Bob.run API call populating runData",
    },
    {
      name: "assembly build",
      triggers: ["handleBuild", "handleBuildCentered"],
      action: "/api/atlantis/assembly POST then DB persistence",
    },
    {
      name: "placeWorld",
      triggers: ["handlePlaceWorld"],
      action: "/api/atlantis/assembly POST with aggregated part transforms",
    },
  ],

  uiEventHandlers: [
    {
      name: "RunSelector.change",
      sourceComponent: "RunSelector",
      effects: ["selectedRunIdStore.set"],
      description: "Updates current run and triggers downstream fetch",
    },
    {
      name: "AssemblySetSelector.change",
      sourceComponent: "AssemblySetSelector",
      effects: ["selectedSet.set", "selectedFilenames.set"],
      description: "Switches active assembly-set and filters filenames",
    },
    {
      name: "Build button",
      sourceComponent: "IntersectionDetails action-bar",
      effects: ["handleBuild"],
      description: "Builds non-centred assembly for the current parent",
    },
    {
      name: "Build Centered button",
      sourceComponent: "IntersectionDetails action-bar",
      effects: ["handleBuildCentered"],
      description: "Creates or reuses centred assembly based on hash",
    },
    {
      name: "Build All Centered",
      sourceComponent: "Sidebar",
      effects: ["handleBuildAllCentered"],
      description: "Batch processes all parent groups, deduping by hash",
    },
    {
      name: "Place in World",
      sourceComponent: "Sidebar",
      effects: ["handlePlaceWorld"],
      description:
        "Drops generated assemblies + standalone parts into a master ASM",
    },
    {
      name: "Copy JSON",
      sourceComponent: "IntersectionDetails action-bar",
      effects: ["handleCopyJson"],
      description: "Copies centred payload for external inspection",
    },
  ],
};
