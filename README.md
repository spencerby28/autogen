# Product Group – Assembly Workflow Platform

A **SvelteKit + TypeScript** application for orchestrating "combo" / product-group assemblies, analysing intersections, and running automated build workflows.

---

## Features

- ⚡ **Modern Front-End** – Svelte 5 runes, Tailwind CSS, Lucide icons.
- 🗄️ **Typed Data Layer** – Drizzle ORM on PostgreSQL (via `docker-compose`).
- 🔐 **Auth & Storage** – Firebase client SDK (email / OAuth), Firestore, Storage.
- ☁️ **API Gateway** – File-based endpoints under `src/routes/api/*` for external
  services (Atlantis, Hyper, Postgres, Bob, etc.).
- 📈 **Observability** – Sentry error & performance monitoring baked in.
- 🧪 **Testing** – Vitest + Testing-Library for unit & component tests.

---

## Quick Start

```bash
# 1. Clone & install
npm install

# 2. Spin up local Postgres & Drizzle Studio
npm run db:start     # docker-compose up

# 3. Generate / apply DB migrations (optional)
npm run db:push       # or: npm run db:migrate
npm run db:studio     # browse schema locally

# 4. Seed example projects (optional)
npm run db:seed-projects

# 5. Launch the dev server
npm run dev           # http://localhost:5173
```

> **Tip** : The first launch may ask for Firebase credentials; see the next
> section on environment variables.

---

## Environment Variables

Create a `.env` (or `.env.local`) in the project root:

```dotenv
# PostgreSQL
DATABASE_URL=postgres://postgres:postgres@localhost:5432/product_group

# Firebase (copied from your Firebase console)
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=

# Sentry (optional)
SENTRY_DSN=
```

---

## npm Scripts

| Script             | Purpose                                 |
| ------------------ | --------------------------------------- |
| `dev`              | Start Vite dev server                   |
| `build`            | Production build                        |
| `preview`          | Preview production build locally        |
| `check`            | Type-check + Svelte-check               |
| `check:watch`      | Same as `check` but in watch mode       |
| `test`             | Run Vitest suite                        |
| `db:start`         | Launch Postgres via Docker Compose      |
| `db:push`          | Sync Drizzle migrations to the database |
| `db:migrate`       | Apply pending migrations                |
| `db:studio`        | Open Drizzle Studio UI                  |
| `db:seed-projects` | Seed sample data                        |

---

## Directory Structure (partial)

```text
src/
├─ app.html              # SvelteKit entry
├─ hooks.{client,server}.ts
├─ lib/
│  ├─ components/        # Re-usable UI pieces
│  ├─ server/db/         # Drizzle schema & seed scripts
│  ├─ services/          # External API wrappers
│  └─ stores/            # Svelte stores (auth, env, projects…)
├─ routes/
│  ├─ +layout.svelte     # Root layout
│  ├─ +page.svelte       # Landing page
│  └─ api/               # REST-style endpoints
└─ static/               # Public assets
```

---

## API Endpoints

SvelteKit file-based routing automatically exposes endpoints. Examples:

| Method | Route Pattern             | Description                 |
| ------ | ------------------------- | --------------------------- |
| `GET`  | `/api/projects`           | List projects               |
| `POST` | `/api/projects`           | Create project              |
| `ALL`  | `/api/atlantis/[...path]` | Proxy to Atlantis service   |
| `ALL`  | `/api/hyper/[...path]`    | Proxy to Hyper service      |
| `ALL`  | `/api/postgres/[...path]` | Raw SQL access (restricted) |

_(See `src/routes/api/_` for full details.)\*

---

## Testing

```bash
npm run test           # Vitest (headless)
```

Component tests live in `src/lib/**/__tests__/` and follow Testing-Library
conventions.

---

## Deployment

This repo ships with:

- `docker-compose.yml` – spins up Postgres locally.
- SvelteKit **adapter-node** for server-side rendering on any Node-compatible
  host (Railway, Fly.io, Render, etc.).

Produce a production build and start the standalone server:

```bash
npm run build
node build
```

---

## Contributing

1. Fork & clone the repo.
2. Create a new branch (`feat/my-feature`).
3. Follow the coding standards enforced by **Prettier**/**ESLint** (implicit in
   the Vite plugin chain).
4. Submit a PR ‑ GitHub Actions will run checks automatically.

---

## License

MIT © 2025 — Your Name Here
