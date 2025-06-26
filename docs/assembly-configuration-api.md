# Assembly Configuration and Build Pipeline API

**Version 1.1 – 2025-01-29**

> **Purpose**: Comprehensive assembly configuration generation and build pipeline management using exact coordinate processing logic from `combo-assembly-centered.ts`. **ALL HASHING OPERATIONS ARE SERVER-SIDE ONLY**.

---

## Overview

The Assembly Configuration system provides:

1. **Coordinate Normalization**: Transform all components to parent CSYS space using exact `combo-assembly-centered` logic
2. **Configuration Hashing**: Generate deterministic hashes for component placement combinations (**SERVER-SIDE ONLY**)
3. **Dependency Resolution**: Handle recursive recipe dependencies (`includedAsm`)
4. **Build Planning**: Separate "Build Centered" and "Place in World" operations
5. **Hash-based Reuse**: Avoid rebuilding identical configurations

---

## Security Architecture

### Server-Side Only Hashing

All cryptographic operations using Node.js `crypto` are strictly server-side:

- **Server-side service**: `src/lib/server/services/assembly-configuration.server.ts`
- **Client-side types**: `src/lib/types/assembly-configuration.ts` (types only, no crypto)
- **API endpoints**: Handle all hashing operations on the server

This follows SvelteKit best practices by keeping Node.js crypto operations in `.server.ts` files or within `src/lib/server/` directory.

---

## Core Concepts

### Assembly Configuration

A normalized representation of components in parent coordinate space with a unique hash.

```typescript
interface AssemblyConfiguration {
  id: string; // Unique configuration ID
  hash: string; // Hash of normalized configuration (SERVER-GENERATED)
  parentComponent: NormalizedComponent;
  childComponents: NormalizedComponent[];
  centeredPayload: CenteredAssemblyPayload; // From combo-assembly-centered
  worldPlacement: {
    parentWorldTransform: Matrix4;
    parentCentroid: [number, number];
    parentRotation: number;
  };
  dependencies: string[]; // Recipe IDs that need to be built first
  metadata: {
    recipeId?: string;
    recipeName?: string;
    intersectionCount: number;
    createdAt: Date;
  };
}
```

### Build Plan

Topologically sorted build order with dependency management.

```typescript
interface BuildPlan {
  configurations: AssemblyConfiguration[];
  buildOrder: string[]; // Topologically sorted by dependencies
  existingAssemblies: ExistingAssembly[];
  newAssemblies: AssemblyConfiguration[];
  stats: {
    totalConfigurations: number;
    existingCount: number;
    newCount: number;
    dependencyLevels: number;
  };
}
```

---

## API Endpoints

### 1. Assembly Configuration Generation

#### GET `/api/assembly-configuration`

Generate configurations for a specific recipe.

**Parameters:**

- `runId` (required): Run data ID
- `recipeId` (required): Recipe ID to process
- `debug` (optional): Enable debug output
- `buildPlan` (optional): Include build plan generation

**Example:**

```bash
GET /api/assembly-configuration?runId=123&recipeId=pbeam-tiedown&debug=true&buildPlan=true
```

**Response:**

```json
{
  "success": true,
  "configurations": [
    {
      "id": "config_a1b2c3d4e5f6g7h8",
      "hash": "a1b2c3d4e5f6g7h8",
      "parentComponent": {
        "itemId": "123456",
        "revision": "001",
        "filename": "PBeam Assembly",
        "name": "PBeam_Main",
        "normalizedTransform": [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]]
      },
      "childComponents": [...],
      "centeredPayload": {...},
      "worldPlacement": {...},
      "dependencies": [],
      "metadata": {...}
    }
  ],
  "buildPlan": {
    "configurations": [...],
    "buildOrder": ["config_a1b2c3d4e5f6g7h8"],
    "existingAssemblies": [],
    "newAssemblies": [...],
    "stats": {...}
  }
}
```

#### POST `/api/assembly-configuration`

Advanced configuration generation with custom parameters.

**Body:**

```json
{
  "runId": "your-run-id",           // OR provide runOutputs directly
  "runOutputs": [...],              // Raw run outputs
  "recipeId": "recipe-id",          // OR provide parent/children
  "parent": "PBeam Assembly",
  "children": ["Tiedown Assembly"],
  "intersectionAnalysis": {...},    // OR let system generate it
  "buildPlan": true,
  "debug": true
}
```

### 2. Assembly Building

#### POST `/api/assembly-build`

Build centered assemblies from configurations.

**Body:**

```json
{
  "configurations": [...],         // Array of AssemblyConfiguration
  "buildOrder": [...],             // Optional: custom build order
  "productGroup": "your-product-group",
  "debug": true
}
```

**Response:**

```json
{
  "success": true,
  "results": [
    {
      "configurationId": "config_a1b2c3d4e5f6g7h8",
      "success": true,
      "teamcenterID": "123456",
      "revision": "001",
      "centeredPayload": {...}
    }
  ],
  "stats": {
    "total": 1,
    "successful": 1,
    "failed": 0,
    "errors": 0
  }
}
```

#### GET `/api/assembly-build`

Check build status for configurations.

**Parameters:**

- `hashes`: Comma-separated list of configuration hashes
- `configurationIds`: Comma-separated list of configuration IDs

---

## Service Usage

### Server-Side Service Usage

```typescript
// SERVER-SIDE ONLY
import {
  generateConfigurationsFromRecipe,
  createBuildPlan,
  type AssemblyConfiguration,
} from "$lib/server/services/assembly-configuration.server";

// Generate configurations from a recipe (SERVER-SIDE)
const configurations = await generateConfigurationsFromRecipe(
  "pbeam-tiedown",
  runOutputs,
  allRecipes,
  csysEntries,
  true // debug
);

// Create build plan
const buildPlan = await createBuildPlan(configurations, existingAssemblies);

// Process in dependency order
for (const configId of buildPlan.buildOrder) {
  const config = configurations.find((c) => c.id === configId);
  // Build the configuration...
}
```

### Client-Side Types Usage

```typescript
// CLIENT-SIDE TYPES ONLY
import type {
  AssemblyConfiguration,
  BuildResult,
  BuildPlan,
} from "$lib/types/assembly-configuration";

// Use types for UI components, but call APIs for actual operations
let configurations: AssemblyConfiguration[] = [];

// Call server API to generate configurations
const response = await fetch("/api/assembly-configuration", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ runId, recipeId }),
});

const data = await response.json();
if (data.success) {
  configurations = data.configurations; // Server-generated hashes
}
```

### Integration with Intersection Analysis

```typescript
import { analyzeFromRecipe } from "$lib/services/intersection-analysis";

// Run intersection analysis first
const intersectionResult = await analyzeFromRecipe(
  runOutputs,
  { parent: "PBeam Assembly", children: ["Tiedown Assembly"] },
  csysEntries
);

// Use API to generate configurations (server-side hashing)
const response = await fetch("/api/assembly-configuration", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    intersectionAnalysis: intersectionResult,
    debug: false,
  }),
});

const configData = await response.json();
const configurations = configData.configurations;
```

---

## Coordinate Processing

### Normalization Logic

Uses exact logic from `combo-assembly-centered.ts`:

1. **Convert to SimplifiedOutput format** for compatibility
2. **Attach CSYS data** from database entries
3. **Create centered payload** using `createCenteredAssemblyPayload`
4. **Calculate transforms** using `calculateStandalonePartTransform`
5. **Generate deterministic hash** from normalized transforms (**SERVER-SIDE ONLY**)

### Hash Generation (SERVER-SIDE ONLY)

```typescript
// SERVER-SIDE ONLY - in assembly-configuration.server.ts
import { createHash } from "crypto"; // Node.js crypto - SERVER ONLY

function generateConfigurationHash(
  normalizedParent: NormalizedComponent,
  normalizedChildren: NormalizedComponent[]
): string {
  const hashInput = {
    parent: {
      itemId: parent.itemId,
      revision: parent.revision,
      transform: parent.normalizedTransform,
    },
    children: children
      .map((child) => ({
        itemId: child.itemId,
        revision: child.revision,
        transform: child.normalizedTransform,
      }))
      .sort((a, b) =>
        `${a.itemId}:${a.revision}`.localeCompare(`${b.itemId}:${b.revision}`)
      ),
  };

  const hashString = JSON.stringify(hashInput);
  // SERVER-SIDE ONLY: Node.js crypto
  return createHash("sha256").update(hashString).digest("hex").substring(0, 16);
}
```

---

## Database Integration

### Assembly Storage

Assemblies are saved with embedded configuration hash:

```sql
INSERT INTO assemblies (
  product_group,
  teamcenter_id,
  revision,
  configuration_hash,  -- New field for hash-based reuse
  notes,
  data
) VALUES (
  'product-group',
  '123456',
  '001',
  'a1b2c3d4e5f6g7h8',
  'Centered assembly built from recipe...',
  {
    "hash": "a1b2c3d4e5f6g7h8",
    "configuration": {...},
    "centeredPayload": {...},
    "buildMetadata": {...}
  }
);
```

### Hash-based Reuse

Before building, check for existing assemblies:

```typescript
// SERVER-SIDE
const existingAssemblies = await getAssemblies();
const existingHashes = new Set(existingAssemblies.map((asm) => asm.data?.hash));
const newConfigurations = configurations.filter(
  (config) => !existingHashes.has(config.hash)
);
```

---

## File Structure

### Server-Side Files (Crypto Operations)

```
src/lib/server/services/
  └── assembly-configuration.server.ts  # ALL hashing operations

src/routes/api/
  ├── assembly-configuration/+server.ts # API endpoints
  └── assembly-build/+server.ts         # Build endpoints
```

### Client-Side Files (Types Only)

```
src/lib/types/
  └── assembly-configuration.ts         # Types only, no crypto

src/routes/combo-parts/[recipeId]/
  ├── +page.ts                         # Uses API calls
  └── +page.svelte                     # UI components
```

---

## Workflow Examples

### 1. Recipe-based Build

```bash
# Generate configurations (server-side hashing)
GET /api/assembly-configuration?runId=123&recipeId=pbeam-tiedown&buildPlan=true

# Build centered assemblies
POST /api/assembly-build
{
  "configurations": [...],
  "buildOrder": [...],
  "productGroup": "product-group"
}

# Place in world (future)
POST /api/assembly-place
{
  "assemblyIds": [...],
  "worldPlacements": [...]
}
```

### 2. Custom Analysis Build

```bash
# Custom intersection analysis + configuration (server-side hashing)
POST /api/assembly-configuration
{
  "runId": "123",
  "parent": "Custom Parent",
  "children": ["Child1", "Child2"],
  "buildPlan": true
}

# Build results
POST /api/assembly-build
{...}
```

---

## Error Handling

### Common Errors

- **Missing CSYS data**: Components without coordinate system information
- **Circular dependencies**: Recipe dependency loops
- **Transform calculation failures**: Invalid geometry or CSYS data
- **Hash collisions**: Extremely rare but handled gracefully
- **Client-side crypto attempts**: Prevented by proper file structure

### Error Response Format

```json
{
  "success": false,
  "error": "Primary error message",
  "errors": ["Detailed error 1", "Detailed error 2"],
  "debug": {
    "processingTime": 1234,
    "failedConfigurations": [...],
    "stackTrace": "..."
  }
}
```

---

## Performance Considerations

### Optimization Strategies

1. **Parallel processing**: Generate configurations concurrently
2. **Hash caching**: Cache configuration hashes for reuse (**SERVER-SIDE**)
3. **Dependency batching**: Build dependencies in parallel where possible
4. **CSYS preloading**: Load all CSYS data upfront
5. **API efficiency**: Minimize client-server round trips

### Monitoring

- Configuration generation time
- Hash collision rates
- Build success/failure rates
- Dependency resolution depth
- API response times

---

## Future Enhancements

### Planned Features

1. **World Placement API**: Transform centered assemblies back to world coordinates
2. **Build Queue Management**: Async build processing with status tracking
3. **Configuration Caching**: Persistent configuration cache (**SERVER-SIDE**)
4. **Visual Build Pipeline**: UI for build progress and dependency visualization
5. **Assembly Versioning**: Track assembly evolution over time

---

_End of Documentation_
