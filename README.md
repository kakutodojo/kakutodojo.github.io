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
3. Use **Drill options** for the player side, reps, input delay, the time for each move, the time between attempts, whether only the first try counts, which inputs count, and what the drill page shows. Options are kept in the URL, so a link reproduces the drill. **Settings** holds the defaults for each game.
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

`game.yaml` defines game metadata, display order/state, input schemes, configurable macros, downloadable controller config values, and the input trainer's exercises (`inputExercises`), default notation (`notationProfile`), input delay (`inputDelayFrames`), and how the game reads inputs (`inputReader`: button timing, skipped diagonals). Only games with an `inputReader` have input practice, and only in the input schemes that have the buttons for at least one exercise. `inputMotions` says how the game reads each motion: the directions it accepts (`forms`; `sameButtonsAs` limits a form to the button type of the character's moves with another motion), its frame limits, its `priority`, and the inputs that a drill can ask for (`choices`). `inputMoves` lists the moves that can come out in any drill, so `6236P` gives the dragon punch in a fireball drill. An exercise can override `skippedDiagonals` for its own input. It can have a `description`, the `views` that its drill page shows (`controller`, `history`, `inspector`), `gradeFirstHold` to make the time that the first direction is held count for the grade, and `conditions` that ask for more than the game does: `minGrade` and `earlyInputs: fail`. Its `cancelledMove` names a move that the same buttons start first, such as the parry of a Drive Rush, and the drill is graded by how long that move lasts. Exercise inputs use numpad notation with action IDs or an input scheme's `buttonAliases`, such as `236P`. An input scheme's `buttonPriority` lists groups of buttons, strongest first, and decides which one counts when several are pressed on the same frame. `isShared` marks the `inputMoves` that every character has. Character files provide the selectable character data. They can also have the character's `moves`, with one list for each input scheme ID, such as `classic`. In a scheme with a list, the trainer offers every exercise of the game whose input the character has, with the name and charge time of the move, and reads it with that character's moves. A move has an `id`, a `name`, its `inputs` (`numpad`), and `chargeDurations` if it is a charge move. Each strength is a move of its own; the trainer reads `236LP`, `236MP`, and `236HP` as one `236P`. Leave out moves that the reader cannot tell apart or that depend on the situation, such as follow-ups and air moves.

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

The input trainer stores its settings and bindings under `dojo-input-trainer-settings`, and shares the selected control scheme with the generator.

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
