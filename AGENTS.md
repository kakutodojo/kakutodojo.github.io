# Dojo Agent Guide

## Commands

- Generate game data: `npm run generate:data`
- Type check: `npm run check`
- Lint: `npm run lint`
- Code quality checks: `npm run check:quality`
- Unused exports, wrappers, and duplication: `npm run slop-police`
- Unused files and dependencies: `npm run knip`
- Runtime import cycles and dependency rules: `npm run depcruise`
- Unit and schema tests: `npm test`
- Coverage: `npm run test:coverage`
- Browser tests: `npm run test:e2e`
- Production build: `npm run build`

## Data

- Treat `data/games/**/*.yaml` as the source of truth.
- Do not edit generated files in `public/data/` or `public/configs/`.
- Run `npm run generate:data` after changing game YAML.

## Code Conventions

- Keep generic training code game-agnostic; define game-specific actions, macros, notation, and styles in game data.
- Centralize Eddienput syntax in `src/lib/`.
- Prefer typed constants and keyed mappings over repeated literals or condition chains.
- Keep feature components focused; extract pure transformations and add focused tests.
- Relative imports may climb no higher than `src/<area>/<module>/` (e.g. `src/features/training/`), except that anything under `src/lib/` may climb to `src/lib/`; use `@/` for anything further. The plain `.js` files in `src/lib/` are run by Node scripts and must use relative imports.

## Responsive UI

- Use named semantic groups for mobile control layouts instead of relying on desktop grid placement to wrap.
- Keep grid and flex children shrinkable with `min-width: 0`; use `max-width: 100%` for controls that may otherwise exceed their container.
- Extend the viewport-matrix E2E tests when adding a route or controller layout.
- Keep mobile layouts usable at widths of `320px` and `360px`, and retain desktop coverage at the screen sizes `1920×1080` and `2560×1440`.

## Validation

- Run the most focused relevant test first.
- Before handing off changes, run `npm run check`, `npm run check:quality`, `npm test`, and `npm run build`.
- Run `npm run test:e2e` for UI or routing changes.
