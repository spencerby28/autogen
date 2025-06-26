



# Outbound Request Inventory & Overlap Analysis

## 1. Run-related data (Instabom / Bob service)

| Endpoint               | HTTP | Callsite & Trigger                                                                 | Notes / Duplication |
|------------------------|------|------------------------------------------------------------------------------------|---------------------|
| `CoverApi.Bob.run`     | GET  | • Kitchen → `loadRun()` (triggers on `runId` change)<br/>• +page → `fetchRunContent()` (triggers on `selectedRunIdStore` change) | **Duplicate #1**—both pull full run outputs |

---

## 2. CSYS status records (`/api/db`)

| Endpoint   | HTTP | Callsite & Trigger                                                                 | Notes / Duplication |
|-----------|------|------------------------------------------------------------------------------------|---------------------|
| `/api/db` | GET  | • Kitchen → `loadRun()`<br/>• +page → `fetchCsysData()` (mount/param changes)<br/>• +page → refreshes after CSYS modals | **Duplicate #2**—Kitchen redundantly re-fetches cached `csysData` |

---

## 3. Assembly records (`/api/db/assemblies`)

| Endpoint & Variant                          | HTTP | Callsite & Trigger                                                                 | Notes / Duplication |
|--------------------------------------------|------|------------------------------------------------------------------------------------|---------------------|
| `/api/db/assemblies?projectId={pid}`        | GET  | Kitchen → `loadRun()` (project-filtered)                                           |                     |
| `/api/db/assemblies`                       | GET  | • Kitchen → manual refresh + 3 post-interaction calls<br/>• +page → mount/param changes | **Duplicate #3**—both pages hit unfiltered lists repeatedly |
| `/api/db/assemblies?hash={hash}`           | GET  | Kitchen → `getAssembliesByHash()` (per wrapper config)                             | Kitchen-specific    |
| `/api/db/assemblies`                       | POST | Kitchen → save assemblies<br/>+page → `buildAndSendAssembly` (indirect)             | Shared endpoint, diff payloads |
| `/api/db/assemblies`                       | DELETE | +page → `deleteAssembly()` (user action)                                         | +page only          |

---

## 4. Product-group metadata (Postgres service)

| Endpoint                                  | HTTP | Callsite & Trigger                              | Notes         |
|------------------------------------------|------|-------------------------------------------------|---------------|
| `CoverApi.Postgres.$revs_file_content`   | GET  | +page → `fetchProductGroups()` on mount        | +page only    |
| `CoverApi.Postgres.revs_file_revisions`  | GET  | +page → `fetchRunRevisions()` on mount         | +page only    |

---

## 5. CSYS property pulls (Atlantis `getPartProperties`)

| Endpoint                          | HTTP | Callsite & Trigger                          | Notes         |
|----------------------------------|------|---------------------------------------------|---------------|
| `CoverApi.Atlantis.getPartProperties` | GET  | +page → `fetchProductGroupCsys()` and modals | +page only    |

---

## 6. Assembly creation/placement (Atlantis)

| Endpoint               | HTTP | Callsite & Trigger                                  | Notes         |
|-----------------------|------|-----------------------------------------------------|---------------|
| `/api/atlantis/assembly` | POST | Kitchen → `handleBuildCombo`/`handlePlacePartial`  | Kitchen only  |
| `CoverApi.Atlantis.assembly` | POST | +page → `pushAssembly()`                        | +page only    |

---

## 7. Miscellaneous project mutations

| Endpoint     | HTTP | Callsite & Trigger                          | Notes         |
|-------------|------|---------------------------------------------|---------------|
| `/api/projects` | PATCH | +page → `syncProjectMissingCsys()` and TC-ID edits | +page only    |

---

### Duplicate Request Summary
- **Duplicate #1 – Run data (`CoverApi.Bob.run`)**  
  Centralize into a shared store/prop instead of dual fetching.  
- **Duplicate #2 – CSYS snapshot (`/api/db`)**  
  Kitchen should consume +page's `csysData` store.  
- **Duplicate #3 – Assembly list (`/api/db/assemblies`)**  
  Merge fetches into a single source of truth.

---

### Lifecycle Timeline (High-Level)
1. **Initial Load**  
   a. +page loads product groups, run revisions, CSYS snapshot, and assemblies.  
   b. Kitchen re-fetches run outputs, CSYS, and assemblies redundantly.  
2. **User Interaction**  
   Kitchen’s repeated `/api/db/assemblies` calls during builds/placements.

---

### Key Refactoring Opportunities
- **Centralize shared data**: Run outputs, CSYS, and assembly lists into a single source (store/server).  
- **Debounce assembly hash lookups** during wrapper transforms to reduce API churn.  
- **Propagate pre-fetched data** to Kitchen from +page’s stores to eliminate redundant calls.
