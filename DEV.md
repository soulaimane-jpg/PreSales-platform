# Local development with Docker (hot reload)

A dev stack that bind-mounts the project into the containers so the **frontend and
backend pick up file changes in real time** — no rebuild per edit.

> There is no native `docker compose dev` subcommand, so the dev stack is a compose
> *override* (`docker-compose.dev.yml`) layered on the production `docker-compose.yml`.
> The wrapper scripts make it a one-liner.

## Start it

```powershell
# Windows (PowerShell)
./dev.ps1 up --build        # first time / after dependency changes
./dev.ps1 up                # subsequent starts
```
```bash
# bash / git-bash
./dev.sh up --build
```
```bash
# or the raw command
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

| Service | URL |
|---------|-----|
| Frontend (Next.js dev, HMR) | http://localhost:3000 |
| Backend (FastAPI, `--reload`) | http://localhost:8000 (`/health`, `/docs`) |
| Qdrant | http://localhost:6333 |

## Log in

The frontend seeds an admin from `.env` on first boot. Open http://localhost:3000/login:

- **email:** `admin@pisales.local`  ·  **password:** `admin12345`

(Change these in `.env` → `ADMIN_BOOTSTRAP_*`.)

## Before AI features work

Set your key in `.env`, then restart:

```
ANTHROPIC_API_KEY=sk-ant-...
```

This is required for Diana and the proposal template-fill agent (section
summaries + per-placeholder fills). `JINA_API_KEY` is needed for RAG ingestion.

## How hot reload works

- **Backend** — the whole `./claude_chatbot` is mounted at `/app`; the entrypoint
  already runs `uvicorn --reload`. Python deps stay in the image at `/opt/venv`.
- **Frontend** — `./PiSales` is mounted at `/app`; `npm run dev` provides HMR.
  `node_modules` and `.next` are kept inside the container (anonymous volumes) so
  the host's Windows-built modules don't shadow the Linux ones.
- File watching uses **polling** (`WATCHFILES_FORCE_POLLING`, `WATCHPACK_POLLING`)
  because inotify is unreliable over Docker Desktop / Windows bind mounts.

## Run a production frontend build instead of HMR

By default the frontend runs `next dev` (HMR). To build the production bundle first
and then serve it with `next start` — handy for catching build-time errors or testing
production behaviour — set **`FRONTEND_BUILD=1`**:

```powershell
# Windows (PowerShell)
$env:FRONTEND_BUILD=1; ./dev.ps1 up
```
```bash
# bash / git-bash
FRONTEND_BUILD=1 ./dev.sh up
```

The `pisales` container then runs `npm run build && npm run start` (with
`NODE_ENV=production`). HMR is off in this mode, so the build re-runs on container
start — unset `FRONTEND_BUILD` to return to the fast dev server.

## When you change dependencies (not just code)

- **npm** (`PiSales/package.json`): `./dev.ps1 up --build pisales` (rebuilds the
  `deps` stage so the new packages land in the container's `node_modules`).
- **pip** (`claude_chatbot/requirements.txt`): `./dev.ps1 up --build backend`.

## Stop / reset

```
./dev.ps1 down              # stop containers
./dev.ps1 down -v           # stop and wipe volumes (postgres, qdrant, uploads, …)
```

## Notes

- Data services (Postgres, Redis, Qdrant) and their named volumes are shared with
  the production compose definitions — only `pisales` and `backend` are overridden
  for dev. The dev frontend image is tagged `pisales-platform:dev` so it never
  clobbers the prod `:latest`.
- Prefer http://localhost:3000 directly for the best HMR experience (nginx at
  `:8088` still works but adds a websocket hop).
