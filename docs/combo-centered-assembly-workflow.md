# Combo-Centered Assembly Workflow

> This document reverse-engineers the current implementation spread across `src/routes/combo/+page.svelte` and `src/lib/combo-assembly-centered.ts`. It boils the moving parts down into a linear recipe you can follow (or re-implement) without reading 2 800+ lines of Svelte.  
> All code snippets are extracted from the live codebase and trimmed for clarity.

---

## 1. High-level Flow

```
┌─────────────┐      fetch      ┌──────────────┐
│  Cover API  │ ──────────────▶│   runData     │
└─────────────┘                 └──────────────┘
          ▲                           │  derive
          │                           ▼
┌─────────────┐   fetch   ┌─────────────────────┐
│   /api/db   │──────────▶│   csysData store    │
└─────────────┘           └─────────────────────┘
          ▲                           │
          │  fetch                    │ group + hash
┌─────────────┐           ┌─────────────────────┐
│/api/db/asm. │──────────▶│  assemblyGroups     │
└─────────────┘           └─────────────────────┘
                                      │  build
                                      ▼
                               Atlantis REST API
```

1. **Data acquisition** – `onMount` fires three async requests:
   - `runRevisions` → **Cover API** → BOM/geometry (`runData`)
   - `/api/db` → previously-saved CSYS frames (`csysData`)
   - `/api/db/assemblies` → built assemblies (`assembliesData`)
2. **Transformation** – `processedOutputs` normalises raw run data into a _flat_, type-safe [`SimplifiedOutput`](#simplifiedoutput) array per filename.
3. **Grouping** – geometrical helpers determine which children intersect which parents; results live in `assemblyGroups`.
4. **Hashing** – every group is deterministically hashed (`computeGroupHash`) so duplicates can be detected client-side _before_ hitting the server.
5. **Build options**
   - **Build** → send parts _as-is_ (legacy)
   - **Build Centered** → re-bases everything around the parent CSYS (`createCenteredAssemblyPayload`).
6. **Hierarchical Build-All** walks the assembly-tree top-down, building unique hashes once and caching responses.
7. **Placement** – once centred combos exist, `handlePlaceWorld` creates a _placement_ assembly that inserts either
   - the centred combo **itemId / revision**, or
   - a single part with a world transform calculated via CSYS math.

---

## 2. Key Data Structures

### `SimplifiedOutput` (UI-friendly run item)

```ts
export type SimplifiedOutput = {
  geometry: {
    type: "point" | "polygon";
    coordinates: number[] | number[][] | number[][][];
  };
  properties: {
    name: string; // CONFIG-level name
    filename: string; // CSV filename
    rotation: number; // Z-rotation deg
    itemId: string;
    revision: string;
    csys?: PGDEntry | null; // pulled from /api/db
  };
};
```

### `CenteredAssemblyPayload` (server contract)

Defined in `combo-assembly-centered.ts` and POST-ed to `/api/atlantis/assembly`:

```ts
interface CenteredAssemblyPayload {
  assemblyName: string;           // e.g. "Combo IGU SLAB, CMB_DEADBEEF"
  assemblyDescription: string;
  parts: Array<{                // local coordinates
    itemId: string;
    revision: string;
    xform: number[];            // 4×4 row-major matrix
  }>;
  documentType: "C" | "A" | ...;
}
```

---

## 3. Geometry → Grouping Logic

`+page.svelte` owns all spatial reasoning. The distilled algorithm:

```ts
// 1. For every parent polygon...
for (const parent of parentItems) {
  const parentPolys = extractPolygons(parent.geometry.coordinates);

  // 2. collect children whose geometry intersects any parent polygon
  const matches = childItems.filter((child) =>
    geometryIntersectsPolygons(child.geometry, parentPolys)
  );

  // 3. de-duplicate by (itemId, position)
  const unique = deduplicateByPosition(matches);

  groups.push({ parent, children: unique });
}
```

Intersection tests rely on:

- `pointInPolygon` + `pointOnEdge` for point-in-ring tests.
- `segmentsIntersect` + `polygonsIntersect` for polygon overlap.

---

## 4. Deterministic Hashing (`computeGroupHash`)

Why hash? Re-use identical combos and skip server calls.

1. **Normalise** parent polygon (`normalizePolygonCoordinates`).
2. **Increment** every revision via `inc` helper (Atlantis interprets "next Rev").
3. **createCenteredAssemblyPayload** → `parts` list (still client-side).
4. **SHA-256** over the _canonicalised_, sorted JSON string of `parts`.

```ts
const canon = sortParts(canonicalise(parts));
const str = stableStringify(canon);
const hash = crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
return first8Bytes(hash).toUpperCase(); // e.g. DEADBEEF
```

The same input geometry will therefore always yield the same hash.

---

## 5. Centre-around-Parent Maths (`combo-assembly-centered.ts`)

```ts
function createCenteredAssemblyPayload(items, { mainItemId }) {
  // 1. pick main (explicit via opt, else first polygon)
  const main = mainItemId
    ? items.find((i) => i.properties.itemId === mainItemId)
    : items.find((i) => i.geometry.type === "polygon") || items[0];

  // 2. world matrix for main origin (placement ← CSYS^{-1})
  const T_main_origin_world = calculateItemOriginToWorld(main);

  // 3. world matrix for assembly origin (main.CSYS)
  const T_assembly_world = T_main_origin_world * matrixFromCSYS(main.csys);

  // 4. invert so every part can be expressed _relative_ to assembly origin
  const T_world_to_assembly = invertMatrix4(T_assembly_world);

  // 5. produce local part xforms
  const parts = items.map((item) => ({
    itemId: item.properties.itemId,
    revision: item.properties.revision,
    xform: T_world_to_assembly * calculateItemOriginToWorld(item),
  }));

  return { assemblyName: main.properties.name, parts, documentType: "C" };
}
```

Helper math:

- Generic 4×4 inverse (`invertMatrix4`)
- `placementMatrixFromItem` aligns the drawing rotation (+ − 90 ° offset) & centroid.
- `matrixFromCSYS` builds a 4×4 from Teamcenter's XYZ axes.

---

## 6. Building & Caching

### **Single Build Buttons**

`handleBuild` (legacy) vs `handleBuildCentered` (new). Both share the pattern:

1. **Busy flag** → `building[hash] = true`.
2. Prepare payload (raw or centred).
3. `POST /api/atlantis/assembly`.
4. Persist success to `/api/db/assemblies`, update local caches.

### **Build All** (`handleBuildAllCentered`)

1. Sort `assemblySets` by `buildOrder` so sub-assemblies finish first.
2. Deduplicate groups by hash → parallel `Promise.all`.
3. Progress is streamed into a tiny `buildProgress` store (`stage`, `log`).

---

## 7. Place-in-World

```ts
const parts = groups.flatMap((g) => {
  if (g.children.length) {
    return {
      itemId: lookupComboItemId(hash),
      revision: lookupComboRev(hash),
      xform: placementMatrix(g.parent),
    };
  }
  // standalone parent (no children)
  return {
    itemId: g.parent.properties.itemId,
    revision: inc(g.parent.properties.revision),
    xform: calculateStandalonePartTransform(g.parent),
  };
});

await fetch("/api/atlantis/assembly", { body: JSON.stringify({ parts }) });
```

Special rules:

- If a **sub-assembly** already represents the parent, the parent part is _not_ placed (avoids duplicates).

---

## 8. Re-implementing in Steps

| #   | Step                            | Minimal Code                                              | Notes                         |
| --- | ------------------------------- | --------------------------------------------------------- | ----------------------------- |
| 1   | Fetch geometry + CSYS           | `Promise.all([CoverApi.Bob.run(), fetch('/api/db')])`     | batch into stores             |
| 2   | Normalise to `SimplifiedOutput` | `map(run.outputs, toSimplified)`                          | keep geometry small           |
| 3   | Spatial grouping                | `assemblyGroups = groupByIntersection(parents, children)` | reuse helpers                 |
| 4   | Hash combos                     | `hash = computeGroupHash(group)`                          | detect duplicates before POST |
| 5   | Build centred combo             | `payload = createCenteredAssemblyPayload(items)`          | POST to Atlantis              |
| 6   | Cache result                    | store itemId, revision keyed by hash                      | DB or `localStorage`          |
| 7   | Place world assembly            | compute transforms → POST list of parts                   | done                          |

A stripped-down POC therefore needs **only**:

- `extractPolygons`, `geometryIntersectsPolygons`
- `computeGroupHash`
- `createCenteredAssemblyPayload`
- A minimal Svelte page with two buttons: _Build_ and _Place_.

---

## 9. Gotchas & Tips

- Always **increment revisions** for parts before sending to Atlantis – the server rejects duplicates.
- `rotation` in run data is **relative to drawing view**; we offset by −90 ° to align with math axes.
- Matrix math is plain JS – no external deps. Keep floats clamped (`clampFloat`) to avoid rounding artefacts.
- SHA-256 via **WebCrypto** when available; Node fallback hashes via a tiny XOR loop (good enough for an 8-char ID).

---

## 10. Next Steps / Refactor Ideas

- **Extract** geometry helpers into `$lib/geometry.ts` so both page & lib share a single implementation.
- Replace the long-winded Svelte page with a headless store module & a <WorkflowWizard/> component.
- Introduce **unit tests** for `computeGroupHash` to guarantee stability across refactors.

---

### Appendix: Helper Conversion Table

| Old Function (page)          | New Location Suggestion      | Comment          |
| ---------------------------- | ---------------------------- | ---------------- |
| `extractPolygons`            | `$lib/geometry.ts`           | pure utility     |
| `geometryIntersectsPolygons` | same                         | pure utility     |
| `placementMatrix`            | `combo-assembly-centered.ts` | already exported |

Feel free to slice & dice this guide into smaller docs (e.g. _Geometry_, _Hashing_, _Build-All_) once the big picture makes sense.
