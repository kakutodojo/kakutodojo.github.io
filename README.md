# Dojo

Dojo is a static web app for creating [Eddienput](https://github.com/nirgoren/Eddienput) training playbacks for fighting games. It provides input-history previews, weighted mixup sections, configurable controller bindings, and downloadable game configs. It also has an input trainer that drills motions and buttons live with a keyboard or gamepad.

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

### Input practice

1. Choose a game from **Input practice**, then pick an exercise.
2. Start the drill and enter the input after “Go!”. Each attempt shows what came out, and the attempt inspector shows why, in frames and milliseconds.
3. Use **Drill options** for the player side, reps, input delay, the time for each move, the time between attempts, the minimum score to pass, which inputs count, and what the drill page shows. Options are kept in the URL, so a link reproduces the drill. **Settings** holds the defaults for each game.
4. Change bindings in **Settings**: a list of keys for the keyboard, or a drawn leverless, WASD, stick, or gamepad controller. By default, `Enter` starts or restarts a drill (so does Start on a gamepad), WASD moves, and `T Y U G H J I K O L` press the game's buttons in order.

Trainer settings can display prompts as numpad notation (`236P`), arrows (`↓↘→ + P`), motion icons, or letters (`d, df, f + P`).

## Local development

```bash
npm install
npm run dev
```

Useful checks:

```bash
npm run lint
npm run check:translations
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
data/games/<game-id>/translations/<locale>/game.yaml
data/games/<game-id>/translations/<locale>/characters/<character-id>.yaml
```

`game.yaml` defines game metadata, display order/state, input schemes, configurable macros, downloadable controller config values, and the input trainer's exercises (`inputExercises`), default notation (`notationProfile`), input delay (`inputDelayFrames`), and how the game reads inputs (`inputReader`: button and direction timing). Only games with an `inputReader` have input practice, and only in the input schemes that have the buttons for at least one exercise. `inputMotions` says how the game reads each motion: the directions it accepts (`forms`; `sameButtonsAs` limits a form to the button type of the character's moves with another motion), its frame limits, its `priority`, the inputs that a drill can ask for (`choices`), and how the trainer grades the directions of those inputs (`grading`, only for motions with `rotation.directionSets`). Each rule names its input (`choice`), and its `length` maps a direction between the first and the last one to the number of frames to hold it (`perfect`, 1 by default) and to a `grader`. `grader: none` means that the length does not matter. `motion` grades the whole turn after its first direction, by the frames that its `none` direction could still use. `graders` lists the game's own graders (`count: frames`): `near-perfect`, `good`, and `fair` are the most frames off that still give that grade, either for both sides or separately for `short` and `long`, and a side that is not listed does not count. `default` (1, 4, and 7 frames) is built in. The grader turns the frames into a score, the weakest part decides the score of the attempt, and the score decides the grade. A failed attempt scores from -1 to -100, by how much was wrong: timing costs the least, then a wrong direction, then a wrong button. An attempt without input scores 0. A move below the minimum score fails the attempt but keeps its score. `inputMoves` lists the moves that can come out in any drill, so `6236P` gives the dragon punch in a fireball drill. An exercise can have its own `length` and `motion`, which come before the `grading` of its motion, `choices` when only some of the inputs count, the `views` that its drill page shows (`controller`, `history`, `inspector`) and `conditions` that ask for more than the game does: `minScore` (0 to 100, which the player can change) and `earlyInputs: fail`. Its `cancelledMove` names a move that the same buttons start first, such as the parry of a Drive Rush, and the drill is graded by how long that move lasts. Exercise inputs use numpad notation with action IDs or an input scheme's `buttonAliases`, such as `236P`. An input scheme's `buttonPriority` lists groups of buttons, strongest first, and decides which one counts when several are pressed on the same frame. `isShared` marks the `inputMoves` that every character has. Character files provide the selectable character data. They can also have the character's `moves`, with one list for each input scheme ID, such as `classic`. In a scheme with a list, the trainer offers every exercise of the game whose input the character has, with the name and charge time of the move, and reads it with that character's moves. A move has an `id`, its `inputs` (`numpad`), and `chargeDurations` if it is a charge move. Each strength is a move of its own; the trainer reads `236LP`, `236MP`, and `236HP` as one `236P`. Leave out moves that the reader cannot tell apart or that depend on the situation, such as follow-ups and air moves.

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

## Translations

Dojo is in English and Russian. It starts in the first language of the browser that it has, and **Language** in **Settings**, which every page links to, changes it for the whole app.

- Interface text, English too, is in `src/i18n/locales/<locale>.po`. The code refers to it with [Lingui](https://lingui.dev) by a key such as `controller.binding.pressKey`. `npm run extract` adds new keys to these files and removes unused ones. `npm run check` and `npm run build` generate the types of the keys from `en.po` and of the values from the texts in every language, so a wrong key or a missing value is a type error. After you edit a `.po` file, `npm run generate:message-types` updates them for the editor. `npm run build` fails when a key is not extracted or not translated, and `npm test` fails when it has no English text. A changed English text keeps its key, so nothing reports that its translations are outdated: update them too.
- Every text of a game, English too, is in `translations/<locale>/` of the game, by ID: move names in `characters/<character-id>.yaml`, and the rest in `game.yaml`. `game.yaml` and the character files outside `translations/` have none. English must be complete; another language shows the English text for what it leaves out.
- Names of games, characters, and moves, and labels of plain buttons such as `LP` stay in English for now, but a translation can add them. The label of a combined button (`labelActions`) is built from the labels of its buttons. Input notation and Eddienput syntax are never translated.
- Generated data has the texts of a character's moves in the file of that character, so the list of games does not grow with them.

The browser loads a language other than English only when it is used. If that fails, the app keeps the current language and shows an error.

To add a language, add its code to `src/lib/locales.js` and `src/lib/locales.d.ts`, its name to `LOCALE_NAMES` in `src/i18n/locale.ts`, and its loader to `LOADERS` in `src/i18n/messages.ts`. Then run `npm run extract` and translate the new catalog. Add a `translations/<locale>/game.yaml` to each game; `npm test` lists the game texts that it misses.

## Browser persistence

Dojo stores the current playback, selected character and control scheme, player side, input-history order, press length, controller layout and notation, bindings, and macro preferences in browser `localStorage` under `dojo-generator-settings`.

The input trainer stores its settings and bindings under `dojo-input-trainer-settings`, and shares the selected control scheme with the generator.

The chosen language is stored under `dojo-locale`.

To reset these values, remove those keys with your browser’s site-data/devtools controls.

## Project structure

```text
.github/     GitHub Pages deployment workflow
data/        YAML game and character source data
e2e/         Playwright browser tests
public/      Generated static JSON data and game configs
schemas/     Eddienput JSON schema and generated TypeScript types
scripts/     Data generation and GitHub Pages fallback scripts
src/
  engine/     Frame-based input engine, input readers, and game modes
  features/   Domain functionality and feature-local UI
  i18n/       Languages and interface text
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

In **Settings → Pages**, set the source to **GitHub Actions** once. Project repositories publish under `/<repository-name>/`; an `<account>.github.io` repository publishes at the domain root. The build includes a Pages fallback so client-side routes work after direct navigation or refresh.
