const TEST_FILES = ['^e2e/', '\\.test\\.[cm]?[jt]sx?$']
const SOURCE_PATH = '^src/'
const SHARED_ROOT_AREA = `${SOURCE_PATH}(lib)/`
const ALIASED_DEPENDENCIES = ['aliased']
const TYPE_ONLY_DEPENDENCIES = ['type-only']
const RELATIVE_IMPORT_TARGET_PATH = '^(src|tests)/'
const RELATIVE_IMPORT_OUTSIDE_CAPTURED_DIRECTORY = { dependencyTypes: ['local'], dependencyTypesNot: ALIASED_DEPENDENCIES, path: RELATIVE_IMPORT_TARGET_PATH, pathNot: `${SOURCE_PATH}$1/` }
const ENGINE_PATH = `${SOURCE_PATH}engine/`
const ENGINE_INDEX_PATTERN = 'index\\.ts$'
const ENGINE_INDEX_PATH = `${ENGINE_PATH}${ENGINE_INDEX_PATTERN}`
const ENGINE_NON_PRODUCTION = [...TEST_FILES, '\\.bench\\.[cm]?[jt]sx?$']
const TOP_LEVEL_TYPESCRIPT_FILE_PATTERN = '[^/]+\\.ts$'
const OBSERVERS_DIRECTORY = 'observers'
const IMPLEMENTATIONS_DIRECTORY = 'implementations'
const SYSTEMS_DIRECTORY = 'systems'
const LOADING_DIRECTORY = 'loading'
const GAME_MODES_DIRECTORY = 'game-modes'
const ENGINE_INTERNAL_LAYERS = `${ENGINE_PATH}(${SYSTEMS_DIRECTORY}|${OBSERVERS_DIRECTORY}|integrations|${IMPLEMENTATIONS_DIRECTORY}|${LOADING_DIRECTORY})/`
const SEQUENCE_PATH = `${ENGINE_PATH}${IMPLEMENTATIONS_DIRECTORY}/2d/sequence/`

module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true, viaOnly: { dependencyTypesNot: TYPE_ONLY_DEPENDENCIES } },
    },
    {
      name: 'prod-not-to-test',
      severity: 'error',
      from: { path: SOURCE_PATH, pathNot: TEST_FILES },
      to: { path: TEST_FILES },
    },
    {
      name: 'prod-not-to-dev-dep',
      severity: 'error',
      from: { path: SOURCE_PATH, pathNot: TEST_FILES },
      to: { dependencyTypes: ['npm-dev'], dependencyTypesNot: TYPE_ONLY_DEPENDENCIES },
    },
    {
      name: 'relative-import-within-second-level',
      comment: 'Relative imports may climb no higher than src/<area>/<module>/; use @/ beyond that.',
      severity: 'error',
      from: { path: `${SOURCE_PATH}([^/]+/[^/]+)/`, pathNot: SHARED_ROOT_AREA },
      to: RELATIVE_IMPORT_OUTSIDE_CAPTURED_DIRECTORY,
    },
    {
      name: 'relative-import-within-first-level',
      comment: 'Files directly in src/<area>/ cannot climb with a relative import; use @/.',
      severity: 'error',
      from: { path: `${SOURCE_PATH}([^/]+)/[^/]+$` },
      to: RELATIVE_IMPORT_OUTSIDE_CAPTURED_DIRECTORY,
    },
    {
      name: 'relative-import-within-lib',
      comment: 'Anything under src/lib/ may climb to src/lib/ but not above it.',
      severity: 'error',
      from: { path: SHARED_ROOT_AREA },
      to: RELATIVE_IMPORT_OUTSIDE_CAPTURED_DIRECTORY,
    },
    {
      name: 'node-run-not-to-aliases',
      comment: 'Plain Node cannot resolve tsconfig or Vite aliases.',
      severity: 'error',
      from: { path: ['^scripts/', `${SOURCE_PATH}.+\\.m?js$`] },
      to: { dependencyTypes: ALIASED_DEPENDENCIES },
    },
    {
      name: 'engine-not-to-app',
      severity: 'error',
      from: { path: ENGINE_PATH },
      to: { path: SOURCE_PATH, pathNot: ENGINE_PATH },
    },
    {
      name: 'engine-not-to-ui-framework',
      severity: 'error',
      from: { path: ENGINE_PATH },
      to: { path: ['^node_modules/(@types/)?react(-dom)?/', '\\.tsx$'] },
    },
    {
      name: 'engine-core-only-to-core',
      severity: 'error',
      from: { path: `${ENGINE_PATH}${TOP_LEVEL_TYPESCRIPT_FILE_PATTERN}`, pathNot: [...ENGINE_NON_PRODUCTION, ENGINE_INDEX_PATH] },
      to: { path: SOURCE_PATH, pathNot: `${ENGINE_PATH}(?!${ENGINE_INDEX_PATTERN})${TOP_LEVEL_TYPESCRIPT_FILE_PATTERN}` },
    },
    {
      name: 'engine-barrel-not-to-layers',
      severity: 'error',
      from: { path: ENGINE_INDEX_PATH },
      to: { path: ENGINE_INTERNAL_LAYERS },
    },
    {
      name: 'engine-observers-not-to-implementations',
      severity: 'error',
      from: { path: `${ENGINE_PATH}${OBSERVERS_DIRECTORY}/`, pathNot: ENGINE_NON_PRODUCTION },
      to: { path: `${ENGINE_PATH}${IMPLEMENTATIONS_DIRECTORY}/` },
    },
    {
      name: 'engine-game-modes-not-to-observers',
      comment: 'Game mode analyzers are injected.',
      severity: 'error',
      from: { path: `${ENGINE_PATH}(${SYSTEMS_DIRECTORY}|${IMPLEMENTATIONS_DIRECTORY}/${GAME_MODES_DIRECTORY})/`, pathNot: ENGINE_NON_PRODUCTION },
      to: { path: `${ENGINE_PATH}${OBSERVERS_DIRECTORY}/` },
    },
    {
      name: 'engine-shared-layers-not-to-implementations',
      severity: 'error',
      from: { path: `${ENGINE_PATH}(${SYSTEMS_DIRECTORY}|${LOADING_DIRECTORY})/`, pathNot: ENGINE_NON_PRODUCTION },
      to: { path: `${ENGINE_PATH}${IMPLEMENTATIONS_DIRECTORY}/` },
    },
    {
      name: 'sequence-matching-not-to-feature-modules',
      severity: 'error',
      from: { path: `${SEQUENCE_PATH}(matching|reader|target-analysis|used-inputs)\\.ts$` },
      to: {
        path: `${SEQUENCE_PATH}(patterns|buttons|constraints|features|origins|replacements|resolvers)/`,
      },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.app.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
  },
}
