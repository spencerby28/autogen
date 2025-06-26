# Assembly Hashing System Documentation

## Overview

The assembly hashing system provides a deterministic way to identify identical assembly configurations, regardless of their world-space position. This enables efficient reuse of previously built assemblies and detection of duplicate configurations.

## Core Concepts

### 1. Assembly Identity

An assembly's identity is determined by:

- The relative positions of its parts
- The parts' ItemIDs and revisions
- The spatial relationships between parts
- The coordinate system transformations

The following do NOT affect the assembly's identity:

- Absolute world position
- The order in which parts were added
- Original part names or descriptions
- Original world-space coordinates

### 2. Coordinate Space Transformations

The hashing process involves several coordinate space transformations:

```
World Space
    ↓ [T_item_origin_world]
Item Origin Space
    ↓ [T_main_csys_to_origin]
Assembly Space
```

#### Key Transforms:

1. `T_main_origin_world`: Main object's transform from origin to world
2. `T_main_csys_to_origin`: Transform from main CSYS to origin
3. `T_assembly_origin_world`: Combined transform (1 × 2)
4. `inv_T_assembly_world`: Inverse transform to get into assembly space

### 3. Hashing Process

#### Step 1: Coordinate Normalization

```typescript
// Normalize polygon coordinates to consistent structure
normalizePolygonCoordinates(coordinates: any): number[][] {
  // Handles various input formats (point arrays, nested arrays)
  // Returns consistent [[x,y], [x,y], ...] format
}
```

#### Step 2: Assembly Space Transformation

For each part:

1. Calculate world transform using CSYS
2. Transform into assembly space using inverse main transform
3. Store transformed coordinates and metadata

```typescript
{
  itemId: string;      // Part identifier
  revision: string;    // Part revision
  xform: number[];     // 4×4 transformation matrix in assembly space
}
```

#### Step 3: Hash Generation

```typescript
const hash = await comboTitleAsync(parts);
```

- Input: Array of transformed parts with positions in assembly space
- Output: Deterministic hash string

## Usage Examples

### 1. Detecting Duplicate Assemblies

```typescript
const hash1 = await computeGroupHash(assembly1);
const hash2 = await computeGroupHash(assembly2);
if (hash1 === hash2) {
  // Assemblies are identical in configuration
}
```

### 2. Assembly Reuse

```typescript
const hash = await computeGroupHash(newAssembly);
const existing = getAssembliesByHash(hash);
if (existing.length > 0) {
  // Reuse existing assembly
  return existing[0];
}
```

## Implementation Details

### Key Functions

#### `computeGroupHash`

```typescript
async function computeGroupHash(group: {
  parent: SimplifiedOutput;
  children: SimplifiedOutput[];
}): Promise<string | null> {
  // 1. Normalize parent coordinates
  // 2. Combine with children
  // 3. Create centered payload
  // 4. Generate hash from transformed parts
}
```

#### `createCenteredAssemblyPayload`

```typescript
function createCenteredAssemblyPayload(
  items: SimplifiedOutput[],
  options: CenteredAssemblyOptions
): CenteredAssemblyPayload {
  // 1. Identify main object
  // 2. Calculate transforms
  // 3. Transform all parts to assembly space
  // 4. Return payload with transformed parts
}
```

### Storage and Caching

The system maintains three levels of assembly storage:

1. Session Cache (`buildCenteredResponses`)

   - Temporary storage for current session
   - Cleared on page reload

2. Local Cache (`builtAssemblyCache`)

   - Persists across page reloads
   - Stores recently built assemblies

3. Database Storage
   - Permanent storage
   - Accessed via `getAssembliesByHash`

## Error Handling

The system includes several safeguards:

1. Coordinate Validation

```typescript
if (!Array.isArray(coords) || coords.length === 0) return [];
```

2. Transform Validation

```typescript
if (!T_main_origin_world) {
  throw new Error("Could not compute main object world transform");
}
```

3. Matrix Inversion Safety

```typescript
if (Math.abs(det) < EPS) return null;
```

## Performance Considerations

1. Hash Computation

   - Performed asynchronously
   - Results cached for reuse

2. Transform Calculations

   - Uses optimized matrix operations
   - Includes numerical stability checks

3. Caching Strategy
   - Multi-level caching reduces redundant calculations
   - Shared hashes prevent duplicate assembly creation

## Best Practices

1. Always check for existing assemblies before building new ones
2. Use the hash to detect duplicates early in the process
3. Maintain consistent coordinate system conventions
4. Handle edge cases (degenerate geometries, invalid transforms)
5. Log hash computations for debugging purposes

## Debugging Tips

1. Log transformed coordinates before hashing:

```typescript
console.log("Parts being hashed:", JSON.stringify(payload.parts, null, 2));
```

2. Compare hashes for similar assemblies:

```typescript
console.log(`Hash for ${group.parent.properties.name}: ${hash}`);
```

3. Monitor transform calculations:

```typescript
console.log("Assembly transform:", T_assembly_origin_world);
```
