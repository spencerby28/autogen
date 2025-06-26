# Combo Assembly Page – UI Walk-through

This document complements `combo_page_data_model.ts` by describing **what the user sees** and **how each interactive element maps to the underlying data-flow model**.

---

## 1. High-level layout

```
┌─────────────────────────────────────────────────────────────────────┐
│                Top Navigation (outside scope)                      │
├─────────────────────────────────────────────────────────────────────┤
│ Left Sidebar (320 px) │    Main Canvas / Results (flex-grow)       │
│                       │                                            │
│                       │                                            │
└───────────────────────┴────────────────────────────────────────────┘
```

- **Left Sidebar** – Hosts all user controls and summary statistics.
- **Main Canvas** – Scrollable list of _assembly groups_ (parent + children) rendered through `<IntersectionDetails>` plus an action bar.

---

## 2. Sidebar Sections (top → bottom)

| Order | Component / UI block                                                 | Purpose                                                                           | Primary stores mutated                                              |
| ----- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 1     | Static header "Combo Assembly"                                       | Branding / context                                                                | —                                                                   |
| 2     | `<RunSelector>`                                                      | Pick a _Run_ revision whose geometry will be visualised.                          | `selectedRunIdStore` (→ triggers `runData` fetch)                   |
| 3     | `<AssemblySetSelector>`                                              | Choose a preset grouping of parent/child files (e.g. **PBeam & Tiedowns**).       | `selectedSet`, `selectedFilenames`                                  |
| 4     | "Build All Centered" button                                          | Batch-generates centred assemblies for every parent group.                        | `buildingAllCentered`, `buildingCentered`, `buildCenteredResponses` |
| 5     | "Place in World" button (visible _after_ at least one centred build) | Composes all generated assemblies and standalone parts into a **world** assembly. | `buildingPlaceWorld`, `placeWorldResponse`                          |
| 6     | _Summary card_                                                       | Live counts of matched/missed parents & children.                                 | `summary`                                                           |

---

## 3. Main Canvas – per-group anatomy

Each entry in `assemblyGroups` becomes a **card** with:

1. **Geometry preview** – `<IntersectionDetails>` renders the parent polygon and overlays icons/numbers for intersecting children.
2. **Action Bar** (3 buttons):
   - **Build** → calls `handleBuild` (non-centred).
   - **Build Centered / Reuse Existing** → calls `handleBuildCentered` (centred). Label toggles if an exact `CMB_{hash}` exists.
   - **Copy JSON** → copies the fully-centred payload for this combo.
3. **Status Banner** – Displays one of:
   - _Exact Hash Match_ (green) → assembly already exists in DB.
   - _n Hash Matches Found_ (yellow, collapsible) → multiple revisions exist.
   - _No existing assemblies found_ (blue).

---

## 4. Page lifecycle & user flow

| Step | Trigger                         | Visual cue                           | Behind-the-scenes actions                                                                                                 |
| ---- | ------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| A    | Page load (`onMount`)           | Spinner while fetching               | • `fetchRunRevisions`, `fetchCsys`, `fetchAssemblies` <br>• `loading` → false when all settled                            |
| B    | User picks **Run**              | Canvas resets                        | • `selectedRunIdStore` updates → new `CoverApi.Bob.run` fetch → `runData`, `processedOutputs`, `assemblyGroups` recompute |
| C    | User changes **Assembly Set**   | Canvas filters/regroups              | • `selectedSet`, `selectedFilenames` update → derived stores recompute                                                    |
| D    | _Individual_ **Build**          | Button shows _Building…_             | • `handleBuild` posts to `buildAndSendComboAssembly` <br>• Response stored in `buildResponses`                            |
| E    | _Individual_ **Build Centered** | Button shows _Centering…_            | • Hash computed → reuse existing or POST `/api/atlantis/assembly` <br>• DB persistence + `buildCenteredResponses`         |
| F    | **Build All Centered**          | Sidebar button shows _Building All…_ | • Iterates over `assemblyGroups` <br>• De-dupes by hash, builds uniques, reuses duplicates                                |
| G    | **Place in World**              | Sidebar button shows _Placing…_      | • Collates part transforms (centred combos + standalone) <br>• POST world assembly, response in `placeWorldResponse`      |

---

## 5. Empty / loading states

- **Loading** – Center spinner whilst `loading` is true.
- **No items found** – Shown when `assemblyGroups` is empty (e.g. before selecting a Run).

---

## 6. Error & toast notifications

All long-running handlers (`handleBuild*`, `handlePlaceWorld`) surface success or failure through **`svelte-sonner`** toasts, providing immediate feedback without blocking the UI.

---

## 7. Relationship with data model

Every UI element listed here maps one-to-one with an entry in the _data-flow_ representation (`combo_page_data_model.ts`). This alignment ensures maintainers can trace **visual affordances → event handler → store mutation → side-effect** deterministically.
