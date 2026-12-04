# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Medley is a work-in-progress Electron desktop client for the Revolt chat platform (TypeScript, Electron 37, React 18, Redux Toolkit + redux-saga, Slate, Stitches + SCSS). It is a pnpm workspace monorepo (`packages/*`, pnpm 9.15.2). A Nix flake (`flake.nix`, loaded via direnv `.envrc`) provides node 24, pnpm, rpm and `act`.

## Setup & commands

```bash
git submodule update --init      # packages/ts-utils and packages/react-generics are git submodules
pnpm install && pnpm approve-builds   # approve electron's postinstall
cp packages/api/.env.default packages/api/.env   # VITE_BONFIRE_API / VITE_DELTA_API / VITE_AUTUMN_API

pnpm build-deps   # build ts-utils (tsc -> dist/) then api (vite -> lib/); REQUIRED before running the app
pnpm dev-app      # Vite dev server on 127.0.0.1:3344 + watch-built Electron main/preload, launches Electron
pnpm start        # build-deps + dev-app
pnpm watch-api    # rebuild packages/api on change (the app consumes its built lib/, not its source)
pnpm storybook    # Storybook on :5000 (only indexes packages/components stories)
pnpm release-app  # build-deps + app build + electron-builder for mac/win/linux, publishes to GitHub
```

There is no test suite and no lint script. Type-check a package with `pnpm -C packages/<pkg> exec tsc --noEmit`.

App-level scripts live in `packages/app/package.json` (`build`, `builder:macos|linux|win`, `prepare:icons` to regenerate React icon components from `src/frontend/components/Icon/svg` via svgr).

CI (`.github/workflows/release.yaml`) runs on push to `master`: writes `packages/api/.env` from repo vars, `pnpm build-deps`, then `pnpm run release-app`.

## Packages

- `packages/app` (`medley`) — the Electron app.
- `packages/api` (`@packages/api`) — Revolt API client library, built with Vite to `lib/revolt.{mjs,umd.js,d.ts}`. Reads `VITE_*` env vars at build time, so changing `.env` requires rebuilding it.
- `packages/ts-utils` (submodule, `@ierik/ts-utils`, aliased as `@packages/ts-utils`) — generic helpers (`get`, `isType`, `mkUuid`, `secondsToMs`, ...). Consumed from built `dist/`.
- `packages/components` (`@packages/components`) — shared Stitches UI primitives, consumed as raw TS source (no build). Exposes `mkStitches(config)`, which the app calls in `src/frontend/stitched/`.
- `packages/react-generics` (submodule) — used by components.

## Architecture

### Electron process layout (`packages/app`)
- `src/backend/index.ts` — main process. Frameless, transparent `BrowserWindow`; on macOS uses hidden title bar with custom traffic-light position. In dev loads `http://HOST:PORT` from `package.json`'s `env` field; in prod loads `dist/index.html`. External `https:` links open in the system browser.
- `src/backend/preload.ts` — exposes `window.ElectronIPC` via `contextBridge` (currently just `platform()`).
- `scripts/dev-server.mjs` — starts the frontend Vite server (`src/frontend/vite.config.ts`), and Vite-builds main (`dist/main.cjs`) and preload (`dist/preload.cjs`) in watch mode using `scripts/vite.config.mjs`; rebuilding main restarts Electron, rebuilding preload triggers a renderer full-reload.
- `scripts/build.mjs` — production build (note: it references `src/frontend/vite.config.js` while the file is `.ts`, and does not build the preload separately).

### API client (`packages/api`)
`createClient({ cache, autoConnect })` returns `{ bonfire, delta }` sharing one Proxy-wrapped `ClientContext` (auth token + socket). With `cache`, the context is persisted to `localStorage['revoltClientCtx']`; with `autoConnect`, setting a token opens the websocket.
- `delta/*` — REST modules (`auth`, `channels`, `servers`, `sync`, `users`). Each is a factory `(clientContext, setContext) => methods`; methods return `[err, data]` tuples.
- `bonfire/` — websocket (events) client with ping keepalive; consumers subscribe via `bonfire.onEvent(eventName, listener)`.
- `types/` — Revolt types, re-exported as namespaces (`Chat`, `User`, `Bonfire`, `Events`, `Delta`, `Sync`, ...).

The app instantiates the singleton client in `src/frontend/revolt.ts`.

### Frontend state (`packages/app/src/frontend/store`)
- Slices (`auth`, `chat`, `global`) are built with a **custom `createSlice` in `utils/redux.ts`, not RTK's**. Reducers are Immer recipes `(state, argA, argB)`; action creators are generated with the same positional args, and the arg *names* are parsed from the function source (`fn.toString()`) to build `action.args` by name. Consequences: reducer parameter names are significant, and destructured/default parameters break the mapping. Action types are `slice/SNAKE_CASE_NAME`. Extra non-reducer actions (saga triggers) go in the slice's `actions` map.
- Each slice module exports `actions`, `types`, a saga (`authSaga`, `chatSaga`, `global/saga.ts`) combined in `rootSaga.ts`, and `bonfireListeners` — a map of Bonfire event name → `(store, payload)` handler, wired up in `store/connectBonfire.ts`.
- Sagas use `typed-redux-saga` and call `delta.*` methods directly.
- `middlewares/serializer.ts` persists selected state paths (`auth.self`, `auth.authStage`) to localStorage; `utils/redux.ts` rehydrates them as `preloadedState`.
- Use the typed `useDispatch`/`useSelector` exported from `@store`.

### UI
- Routing uses **wouter** (`routes.tsx`): `/auth/*` and `/` (messaging) nested routes. Navigate via `useNavigator('server' | 'direct' | 'home' | 'login' | 'mfa')` rather than hardcoded paths.
- Styling mixes Stitches (`styled` from `@stitched`) with global SCSS in `src/frontend/styles/`.
- `parser/` renders Revolt message markup (incl. emoji map) to React elements; `components/MessageInput` uses Slate.
- Path aliases (`@components`, `@store`, `@utils`, `@pages`, `@layouts`, `@stitched`, `@middlewares`, ...) are defined in both `src/frontend/vite.config.ts` and `paths.json`/`tsconfig.json` — keep them in sync when adding one. The api package has its own aliases (`@delta`, `@bonfire`, `@utils`, `@/`) in its `vite.config.ts`.

## Conventions

- 2-space indent, LF, no semicolons, single quotes; section headers use the `/*----/ -> Name /----*/` or `// -> Name` comment style.

## Agent skills

### Issue tracker

Issues are tracked in Linear, team Medley (`MED`), via the Linear MCP. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, with `closed` for the `wontfix` role. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `CONTEXT.md` + `docs/adr/`. See `docs/agents/domain.md`.
