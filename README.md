# Product Group Editor

A modern SvelteKit application for managing product groups with Firestore, Atlantis, and Hyper API integrations. This replaces legacy Vue components with smaller, more reusable Svelte views.

## Features

- **Firestore Integration**: Real-time storage and synchronization of product group data
- **Atlantis API**: Part family import and coordinate system (CSYS) data fetching
- **Hyper API**: Cover item tree data integration
- **Modern UI**: Built with SvelteKit and Tailwind CSS
- **Real-time Updates**: Live synchronization of changes across sessions
- **Modular Components**: Reusable components for parameters, configurations, and editing

## Architecture

### Data Flow

1. **Page Load**: Fetch product groups from Firestore
2. **Part Family Import**: Import parameters from Atlantis API
3. **Configuration Management**: Create and manage product configurations
4. **CSYS Data**: Fetch coordinate systems via Atlantis API button
5. **Cover Items**: Optional integration with Hyper API for item trees

### Key Components

- `ProductGroupEditor.svelte`: Main editor component
- `ParameterEditor.svelte`: Parameter management
- `ConfigurationEditor.svelte`: Configuration editing with datum display
- Firebase/API services for data management

## Setup

### Prerequisites

- Node.js 18+
- Firebase project with Firestore enabled
- JWT tokens for Atlantis and Hyper APIs

### Installation

1. **Clone and install dependencies**:

```bash
npm install
```

2. **Configure environment variables**:

```bash
cp env.example .env
```

Edit `.env` with your Firebase configuration:

```env
VITE_FIREBASE_API_KEY=your-firebase-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=your-app-id
VITE_ENVIRONMENT=development
```

3. **Start development server**:

```bash
npm run dev
```

4. **Open application**:
   Navigate to `http://localhost:5173`

## Usage

### Creating Product Groups

1. **Add Changespace**: Enter a changespace ID on the home page
2. **Create Product Group**: Click "New Product Group" for any changespace
3. **Basic Setup**: Fill in description, system, and prefix fields
4. **Import Data**: Use part family ID (e.g., "033146/00") to import parameters

### Managing Parameters

- **Auto-import**: Parameters are created automatically from part family data
- **Manual editing**: Add/remove parameter values as needed
- **Descriptions**: Edit parameter descriptions inline

### Configuration Management

- **Auto-creation**: Configurations are generated from imported part family tables
- **Parameter Values**: Select values from dropdowns or enter custom values
- **Naming**: Edit configuration names inline

### API Integration

- **Fetch Cover Items**: Loads item tree data from Hyper API
- **Fetch Atlantis CSYS Data**: Retrieves coordinate systems and validates engineering data
- **Real-time Sync**: All changes are automatically saved to Firestore

## API Configuration

### Environment-based URLs

The application automatically selects API endpoints based on `VITE_ENVIRONMENT`:

**Development**:

- Atlantis: `https://atlantis-dev.cover-api.com`
- Hyper: `https://coveros.buildcover.dev`

**Production**:

- Atlantis: `https://atlantis-prod.cover-api.com`
- Hyper: `https://coveros.buildcover.com`

### Authentication

JWT tokens are required for API access. Set tokens via:

```javascript
import { setJwtToken } from "$lib/services/api.js";
setJwtToken("your-jwt-token");
```

## Data Structure

### Firestore Document Path

```
changespaces/{changespaceid}/datatypes/productGroup/{filename}
```

### Product Group Schema

```typescript
interface ProductGroup {
  description?: string;
  system: string; // Required for CSYS API
  prefix: string; // Required for CSYS API
  importedFrom?: string[]; // Part family references
  parameters: Record<string, Parameter>;
  configurations: Record<string, Configuration>;
}
```

### Parameter Schema

```typescript
interface Parameter {
  values: string[]; // Available parameter values
  description: string; // Human-readable description
  nxParameterName: string; // NX system parameter name
}
```

### Configuration Schema

```typescript
interface Configuration {
  properties: {
    itemId: string; // Part ID
    revision: string; // Part revision
    configName: string; // Configuration name
    name: string; // Display name
  };
  configuration: Record<string, string>; // Parameter values
  derived?: {
    datum?: DatumData; // CSYS coordinate system data
  };
}
```

## API Endpoints

### Atlantis API

**Part Families**:

```http
POST /part-families
{
  "objects": [{ "itemId": "033146", "revision": "00" }]
}
```

**Datum CSYS**:

```http
POST /datum-csys
{
  "objects": [{ "itemId": "033146", "revision": "00" }],
  "system": "ENGINE_SYSTEM",
  "prefix": "ENG"
}
```

### Hyper API

**Cover Item Trees**:

```http
POST /cover-items/trees
[{
  "itemId": "033146",
  "revision": "00",
  "quantity": 1,
  "releaseType": "Locked"
}]
```

## Development

### Building

```bash
npm run build
```

### Type Checking

```bash
npm run check
```

### Database

```bash
npm run db:start  # Start PostgreSQL
npm run db:push   # Push schema changes
```

## Deployment

The application is configured for Node.js deployment with the `@sveltejs/adapter-node` adapter.

1. **Build for production**:

```bash
npm run build
```

2. **Start production server**:

```bash
node build
```

## Security Considerations

- Firebase security rules should restrict document access
- JWT tokens should be securely managed
- Input validation on all user inputs
- API rate limiting should be implemented
- Error messages should not expose sensitive information

## Performance Optimization

- API response caching to avoid duplicate requests
- Real-time Firestore subscriptions for live updates
- Lazy loading of cover item trees
- Optimistic updates for better UX
- Request deduplication with cache keys

## Migration from Vue

This SvelteKit application provides:

- **Smaller bundle size** compared to Vue equivalent
- **Better performance** with Svelte's compile-time optimizations
- **Simpler state management** with Svelte stores and reactivity
- **Improved developer experience** with TypeScript integration
- **Modular components** for better reusability

The component structure mirrors the original Vue implementation while leveraging Svelte's advantages for a more maintainable codebase.
