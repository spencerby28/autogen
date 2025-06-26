# Intersection Analysis API

The Intersection Analysis API provides clean, simplified intersection analysis independent of the UI. It can analyze geometric intersections between parent assemblies (like PBeams) and child components (like Tiedowns) from run data.

## API Endpoints

### GET `/api/intersection-analysis`

Analyze intersections using URL parameters.

#### Parameters

- `runId` (required): The run ID to analyze
- `parent` (optional): Parent assembly filename
- `children` (optional): Comma-separated list of child component filenames
- `preset` (optional): Use predefined analysis preset
- `debug` (optional): Enable debug output (`true`/`false`)

#### Examples

```bash
# Using preset for PBeam/Tiedown analysis
GET /api/intersection-analysis?runId=123&preset=pbeam-tiedown&debug=true

# Custom parent/children analysis
GET /api/intersection-analysis?runId=123&parent=PBeam%20Assembly&children=Tiedown%20Assembly,Bolt%20Assembly&debug=true
```

### POST `/api/intersection-analysis`

Analyze intersections using JSON payload (more flexible).

#### Request Body

```json
{
  "runId": "your-run-id",           // Optional if runOutputs provided
  "runOutputs": [...],              // Optional if runId provided
  "parent": "PBeam Assembly",       // Required unless using preset
  "children": ["Tiedown Assembly"], // Required unless using preset
  "preset": "pbeam-tiedown",        // Optional preset
  "debug": true,                    // Optional debug mode
  "csysEntries": [...]              // Optional CSYS data
}
```

#### Examples

```javascript
// Using run ID
const response = await fetch("/api/intersection-analysis", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    runId: "your-run-id",
    parent: "PBeam Assembly",
    children: ["Tiedown Assembly", "Bolt Assembly"],
    debug: true,
  }),
});

// Using preset
const response = await fetch("/api/intersection-analysis", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    runId: "your-run-id",
    preset: "pbeam-tiedown",
    debug: true,
  }),
});

// Using raw run outputs (no API call needed)
const response = await fetch("/api/intersection-analysis", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    runOutputs: rawOutputsArray,
    parent: "Custom Assembly",
    children: ["Component A", "Component B"],
    debug: false,
  }),
});
```

## Response Format

```json
{
  "success": true,
  "runId": "your-run-id",
  "parentFilename": "PBeam Assembly",
  "childFilenames": ["Tiedown Assembly"],
  "groups": [
    {
      "parent": {
        "id": "PBeam-001",
        "name": "PBeam-001",
        "filename": "PBeam Assembly",
        "itemId": "123456",
        "revision": "02",
        "geometry": {
          "type": "Polygon",
          "coordinates": [[x, y], [x, y], ...],
          "bounds": {
            "minX": 1000, "maxX": 2000,
            "minY": 500, "maxY": 1500
          }
        },
        "properties": { "rotation": 0 }
      },
      "children": [
        {
          "id": "Tiedown-001",
          "name": "Tiedown-001",
          "filename": "Tiedown Assembly",
          "itemId": "789012",
          "revision": "01",
          "geometry": {
            "type": "Point",
            "coordinates": [1500, 1000],
            "bounds": {
              "minX": 1500, "maxX": 1500,
              "minY": 1000, "maxY": 1000
            }
          },
          "properties": { "rotation": 0 }
        }
      ],
      "intersectionCount": 1
    }
  ],
  "stats": {
    "totalParents": 5,
    "totalChildren": 15,
    "totalIntersections": 12,
    "unmatchedChildren": 3,
    "intersectionRate": 80.0
  },
  "components": {
    "parents": [...],     // All parent components
    "children": [...],    // All child components
    "unmatched": [...]    // Child components with no intersections
  },
  "debug": {
    "filteredOutputsCount": 20,
    "processingTime": 45,
    "errors": []
  }
}
```

## Using the Service Directly

You can also use the intersection analysis service directly in your code:

```typescript
import {
  analyzeIntersections,
  analyzePBeamTiedowns,
  analyzeFromRecipe,
} from "$lib/services/intersection-analysis";

// Basic analysis
const result = await analyzeIntersections(
  runOutputs,
  "PBeam Assembly",
  ["Tiedown Assembly"],
  csysEntries,
  { debug: true, runId: "123" }
);

// Convenience function for PBeam/Tiedown
const result = await analyzePBeamTiedowns(runOutputs, csysEntries, true);

// Using recipe configuration
const result = await analyzeFromRecipe(
  runOutputs,
  { parent: "PBeam Assembly", children: ["Tiedown Assembly"] },
  csysEntries,
  true
);
```

## Key Features

### 🔍 **Comprehensive Intersection Detection**

- Point-in-polygon detection
- Line segment intersections
- Polygon-to-polygon overlaps
- Edge intersection detection

### 📊 **Clean Data Structure**

- Normalized geometry coordinates
- Calculated bounding boxes
- Simplified component metadata
- Performance metrics

### 🚀 **Flexible Usage**

- API endpoints for external integration
- Direct service functions for internal use
- Preset configurations for common cases
- Debug mode for troubleshooting

### ⚡ **Performance Optimized**

- Efficient geometric algorithms
- Bounding box pre-filtering
- Processing time tracking
- Error handling and reporting

## Error Handling

The API returns structured error responses:

```json
{
  "success": false,
  "error": "Failed to fetch run data or no outputs found",
  "details": "Run ID not found: invalid-id"
}
```

Common error scenarios:

- Invalid or missing run ID
- Missing required parameters
- Malformed geometry data
- Network/API failures
- Processing timeouts
