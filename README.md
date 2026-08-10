# Dojo

Dojo is a static web app for creating [Eddienput](https://github.com/eddienput/eddienput) training playbacks for fighting games. It provides input-history previews, weighted mixup sections, configurable controller bindings, and downloadable game configs.

Built with TypeScript, React, Vite, Zustand, and TanStack Router.

## License

Copyright © 2026 Igor Khodyrev.

Dojo is licensed under the [GNU Affero General Public License v3.0 or later](LICENSE) (`AGPL-3.0-or-later`).

## Using Dojo

1. Choose a game from **Training setup**.
2. Open **Settings** to select a control scheme, configure macros, and map controller buttons.
3. Create sections and sequences, then enter inputs directly or add them through the virtual controller.
4. Use the playback controls to save, load, or clear a playback.

Input notation uses numpad directions (`1`–`9`), `+` for simultaneous inputs, `Wn` to wait, `[x]` to hold, and `]x[` to release. Games may also define macros; SF6 provides `CLEAR` to return to neutral while releasing its configured actions.

## Local development

```bash
npm install
npm run dev
```

Useful checks:

```bash
npm run lint
npm test
npm run test:coverage
npm run test:e2e
npm run build
```

`npm run test:e2e` builds and tests the app in Chromium through a local preview server. To smoke-test a deployed site instead, provide its base URL:

```bash
PLAYWRIGHT_BASE_URL=https://<account>.github.io/<repository>/ npm run test:e2e
```

## Game data

Game definitions are authored in YAML:

```text
data/games/<game-id>/game.yaml
data/games/<game-id>/characters/<character-id>.yaml
```

`game.yaml` defines game metadata, display order/state, input schemes, configurable macros, and downloadable controller config values. Character files provide the selectable character data.

Run conversion manually with:

```bash
npm run generate:data
```

Generation also runs automatically before development and production builds. It produces:

```text
public/data/<version>/games/
public/configs/
```

The version is the deployment commit SHA (or `local` outside CI). These directories are generated outputs, served as static files, and intentionally ignored by Git. YAML files under `data/games/` are the source of truth.

Game `state` values are:

- `enabled` (or omitted): available in the selector.
- `disabled`: shown but unavailable.
- `hidden`: omitted from the selector.

## Browser persistence

Dojo stores the current playback, selected character and control scheme, player side, input-history order, press length, controller layout and notation, bindings, and macro preferences in browser `localStorage` under `dojo-generator-settings`.

To reset these values, remove that key with your browser’s site-data/devtools controls.

## Project structure

```text
.github/     GitHub Pages deployment workflow
data/        YAML game and character source data
e2e/         Playwright browser tests
public/      Generated static JSON data and game configs
schemas/     Eddienput JSON schema and generated TypeScript types
scripts/     Data generation and GitHub Pages fallback scripts
src/
  features/   Domain functionality and feature-local UI
  lib/        Framework-independent parsers
  pages/      Route page content
  routes/     TanStack Router route definitions and layouts
  store/      Persisted Zustand state
  styles/     Global and game-wide styles
tests/       Shared parser and playback fixtures
```

Generated files under `public/data/` and `public/configs/` are ignored by Git.

## GitHub Pages deployment

Pushing to `main` deploys through `.github/workflows/deploy-pages.yml`.

In **Settings → Pages**, set the source to **GitHub Actions** once. Project repositories publish under `/<repository-name>/`; an `<account>.github.io` repository publishes at the domain root. The build includes a Pages fallback so client-side training routes work after direct navigation or refresh.
