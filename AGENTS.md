# Dojo Agent Guide

## Commands

- Generate game data: `npm run generate:data`
- Type check: `npm run check`
- Lint: `npm run lint`
- Collect interface text for translation: `npm run extract`
- Generate the types of the text keys and their values: `npm run generate:message-types`
- Check that every text is extracted and translated: `npm run check:translations`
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
- Relative imports may climb no higher than `src/<area>/<module>/` (e.g. `src/features/training/`), except that anything under `src/lib/` may climb to `src/lib/`; use `@/` for anything further, and `@tests/` for the helpers in `tests/`. The plain `.js` files in `src/lib/` are run by Node scripts and must use relative imports.

## Translations

- Never write text that users see in code, English included: it lives in `src/i18n/locales/*.po`, and code has only its key. Use `<Trans id="…" />` or `i18n.t('…')` with `useLingui()` from `@lingui/react` in components, and `i18n.t` in plain functions, which take `i18n` as a parameter. For a text chosen before it is shown, use `msg({ id: '…' })` from `@lingui/core/macro`.
- Pass values only with `i18n.t('…', { value })`, which is type-checked against `en.po`; for a text chosen before it is shown, use a function `(i18n) => i18n.t('…', { value })`.
- Name keys `<feature>.<topic>.<meaning>` (e.g. `controller.binding.pressKey`) by what the text is for, not by its wording; `common.*` is for texts that several features share.
- When the meaning of an English text changes, update its translations too; no check finds outdated ones.
- After adding or removing a key, run `npm run extract`, then write the text of each new key in every `src/i18n/locales/*.po`, `en.po` too.
- After changing a `.po` file, run `npm run generate:message-types`. Until then, a new key that takes values is a type error. Do not edit `src/i18n/messages.generated.d.ts`, but commit it.
- Put every game text, English too, in `data/games/<game>/translations/<locale>/`, never in `game.yaml` or the character files.
- Keep names, input notation, and Eddienput syntax in English.

## Responsive UI

- Use named semantic groups for mobile control layouts instead of relying on desktop grid placement to wrap.
- Keep grid and flex children shrinkable with `min-width: 0`; use `max-width: 100%` for controls that may otherwise exceed their container.
- Extend the viewport-matrix E2E tests when adding a route or controller layout.
- Keep mobile layouts usable at widths of `320px` and `360px`, and retain desktop coverage at the screen sizes `1920×1080` and `2560×1440`.

## Validation

- Run the most focused relevant test first.
- Before handing off changes, run `npm run check`, `npm run check:quality`, `npm run check:translations`, `npm test`, and `npm run build`.
- Run `npm run test:e2e` for UI or routing changes.
