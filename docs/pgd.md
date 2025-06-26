

Ran tool


Read file: src/lib/services/cover-api.js


Ran tool


Read file: src/lib/services/cover-api.ts


Read file: src/lib/assembly.ts


Read file: src/lib/atlantis.ts


Read file: src/lib/types/api.types.ts

Below is a self-contained technical “map” of `src/routes/pgd/+page.svelte` and every first-class artefact it touches in the current workspace.  Follow the numbered sections to trace data flow from the browser UI all the way to downstream database/API calls.

────────────────────────────────────────────────────────────────────────────
1. High-level responsibility
────────────────────────────────────────────────────────────────────────────
• UI dashboard for “Product-Group Dashboard (PGD)”.  
• Reads Instabom run outputs, product-group definitions, coordinate-system
  (CSYS) records and historic assembly builds, then lets the user:  
    – Inspect usage counts, CSYS status & raw content.  
    – Fetch missing CSYS data from Teamcenter.  
    – Build one-off or batch assemblies.  
    – Finalise or delete artefacts.  
• Heavily store-driven: all business logic happens in Svelte stores and
  helper modules; the template mainly renders reactive data and dispatches
  modal actions.

────────────────────────────────────────────────────────────────────────────
2. Imports & external modules
────────────────────────────────────────────────────────────────────────────
• `$lib/services/cover-api.ts`
  – Thin proxy wrapper around multiple Cover backend services  
  – Namespaces used here:  
        · Postgres          (for productGroup `revs_*` endpoints)  
        · Bob               (for `run` API)  
• `$lib/atlantis.ts`  
  – `getPartProperties()` → fetch CSYS for a single item from Atlantis proxy
    and writes results to `/api/db`.

• `$lib/assembly.ts`  
  – `buildAndSendAssembly()` and `buildBatchAssembly()` create 4×4 matrices
    and POST assembled payloads to Atlantis `/assembly`.

• UI components  
  – `RunSelector.svelte`, `OperationModal.svelte`, `BatchBuildModal.svelte`.

• Utility libs  
  – `svelte-sonner` for toast notifications.  
  – `$app/stores` (`page`) for reading URL params.  
  – Browser `localStorage` for persisting last selected run.

────────────────────────────────────────────────────────────────────────────
3. Primary writable stores
────────────────────────────────────────────────────────────────────────────
• `baseProductGroupsData`   – canonical PGD JSON from Postgres.  
• `productGroupsData`       – working copy merged with latest run data.  
• `runData`                 – single Instabom run payload (`CoverApi.Bob.run`).  
• `csysData`                – local DB records for item-level CSYS matrices.  
• `assembliesData`          – array of historic assemblies for hover preview.  
• Several UI state flags (`loading`, `error`, `expandedGroups`, …).  

────────────────────────────────────────────────────────────────────────────
4. Derived / computed stores
────────────────────────────────────────────────────────────────────────────
• `usageCounts`             Map ‹productGroupFilename› → {total, Set items}.  
• `configUsageCounts`       Exact per-config usage counts (“itemId\rev”).  
• `filteredProductGroups`   Master filter reacting to search box, “CS448-only”
  toggle, “missing-CSYS only” toggle and usageCounts.  
• `missingCsysCount`        Aggregate counter feeding the red badge.  
• Many small helpers: `filteredCount`, `totalCount`, URL param derivations…

────────────────────────────────────────────────────────────────────────────
5. Lifecycle chronology
────────────────────────────────────────────────────────────────────────────
1. `onMount()` kicks off four parallel fetches:  
      a. `fetchProductGroups()`      → CoverApi.Postgres.$revs_file_content  
      b. `fetchRunRevisions()`       → CoverApi.Postgres.revs_file_revisions  
      c. `fetchCsysData()`           → GET `/api/db`  
      d. `fetchAssemblies()`         → GET `/api/db/assemblies` (+optional
                                      ?projectId filter)

2. `selectedRunIdStore` watcher loads full run content on every selection.  
   • Response is merged into `productGroupsData` by
     `integrateRunProductGroups()` ensuring run-newer configs override PGD.

3. `$effect()` syncs any newly detected “missing CSYS list” back to the
   project-metadata PATCH `/api/projects`.

────────────────────────────────────────────────────────────────────────────
6. Event handlers & user actions
────────────────────────────────────────────────────────────────────────────
① “Fetch CSYS” at product-group level  
   • Opens `OperationModal` with filter-sanitised list of configs  
   • On confirm ⇒ `getPartProperties()` per item, then refreshes `/api/db`.

② “Fetch CSYS” at single-config level  
   • Same flow but supplies `singleConfigId` to reuse modal plumbing.

③ “Build Assembly” (per PG)  
   • Pre-filters configs actually used in current run.  
   • `OperationModal` allows revision overrides / auto-increment toggle.  
   • Confirm ⇒ `buildAndSendAssembly()` → POST `/api/db/assemblies` backend.

④ “Batch Build” (multi-PG)  
   • `BatchBuildModal` collects PG filenames + optional manual parts.  
   • Confirm ⇒ `buildBatchAssembly()`.

⑤ Misc  
   • Row hover lazy-loads assemblies for that PG.  
   • Finalise CSYS, Delete assembly, Copy TC-ID, diff viewer etc.

────────────────────────────────────────────────────────────────────────────
7. Networking surface
────────────────────────────────────────────────────────────────────────────
• Proxy routes (`src/routes/api/**`)  ⟵ All external/DB traffic passes
  through these for CORS/auth reasons.

  GET/POST endpoints hit by this page:
  ├─ `/api/postgres/*`            (proxy for Cover-Postgres)  
  ├─ `/api/bob/run`               (proxy for Blackbird run)  
  ├─ `/api/db`                    CRUD for CSYS records  
  ├─ `/api/db/assemblies`         CRUD for assembly history  
  ├─ `/api/atlantis/part-properties` (single-item CSYS fetch)  
  └─ `/api/projects`              PATCH project-level metadata

────────────────────────────────────────────────────────────────────────────
8. Modal component contracts
────────────────────────────────────────────────────────────────────────────
• `<OperationModal>` expects props  
      {show, title, description, items, confirmText, cancelText, loading}  
  Emits `confirm` (detail: {items[], notes}) and `cancel`.

• `<BatchBuildModal>` expects  
      {show, productGroups, usageCounts, csysData, loading, projectNumber}  
  Emits `confirm` (detail: {productGroups[], manualParts[], notes, assemblyName})
  and `cancel`.

Page wires these events to `handleBuildConfirm`, `handleFetchConfirm`,
`handleBatchBuildConfirm` respectively.

────────────────────────────────────────────────────────────────────────────
9. Local-storage / URL side-effects
────────────────────────────────────────────────────────────────────────────
• Persists last run-id under `pgd_selected_run_id`.  
• Reads/writes URL params:  
      ?project=…, ?file=…, ?onlyMissingCsys=true  
  so state can round-trip via bookmarks/share links.

────────────────────────────────────────────────────────────────────────────
10. Error & toast strategy
────────────────────────────────────────────────────────────────────────────
• All network helpers report `{data,error,pending}` and the page surfaces
  `.error` via red banner.  
• Fine-grained operations emit optimistic toasts (`toast.success|error`) with
  explicit HTTP status where available.

────────────────────────────────────────────────────────────────────────────
11. Test hooks / downstream usage
────────────────────────────────────────────────────────────────────────────
• Assemblies and CSYS endpoints are covered by unit tests in
  `src/routes/api/build/__tests__/…` (mocking `CoverApi`).  
• Separate pages (`batch-assembly-combo`, `visualize`, etc.) reuse the same
  `CoverApi`, `assembly.ts` and `atlantis.ts` helpers.

────────────────────────────────────────────────────────────────────────────
12. Call-graph cheat-sheet
────────────────────────────────────────────────────────────────────────────
UI click → handler → helper → network layer  
```
Fetch CSYS (PG)          → fetchProductGroupCsys()
                         → OperationModal.confirm
                         → handleFetchConfirm()
                         → getPartProperties() POST /api/atlantis/*
                         → POST /api/db                       (save CSYS)

Build Assembly (PG)      → handleBuildAssembly()
                         → OperationModal.confirm
                         → handleBuildConfirm()
                         → buildAndSendAssembly() POST /api/build/base/

Batch Build              → BatchBuildModal.confirm
                         → handleBatchBuildConfirm()
                         → buildBatchAssembly()  POST /api/build/combo/
```

────────────────────────────────────────────────────────────────────────────
This breakdown should give future maintainers a 360-degree view of how
`+page.svelte` orchestrates stores, derived data, modal flows, helper
libraries and proxy APIs to present the PGD dashboard.
