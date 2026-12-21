const TEST_FILES = ['^e2e/', '\\.test\\.[cm]?[jt]sx?$']
const SHARED_ROOT_AREA = '^src/(lib)/'
const RELATIVE_IMPORT_OUTSIDE_CAPTURED_DIRECTORY = { dependencyTypes: ['local'], dependencyTypesNot: ['aliased'], path: '^src/', pathNot: '^src/$1/' }

module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true, viaOnly: { dependencyTypesNot: ['type-only'] } },
    },
    {
      name: 'prod-not-to-test',
      severity: 'error',
      from: { path: '^src/', pathNot: TEST_FILES },
      to: { path: TEST_FILES },
    },
    {
      name: 'prod-not-to-dev-dep',
      severity: 'error',
      from: { path: '^src/', pathNot: TEST_FILES },
      to: { dependencyTypes: ['npm-dev'], dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'relative-import-within-second-level',
      comment: 'Relative imports may climb no higher than src/<area>/<module>/; use @/ beyond that.',
      severity: 'error',
      from: { path: '^src/([^/]+/[^/]+)/', pathNot: SHARED_ROOT_AREA },
      to: RELATIVE_IMPORT_OUTSIDE_CAPTURED_DIRECTORY,
    },
    {
      name: 'relative-import-within-first-level',
      comment: 'Files directly in src/<area>/ cannot climb with a relative import; use @/.',
      severity: 'error',
      from: { path: '^src/([^/]+)/[^/]+$' },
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
      comment: 'Plain Node runs these files (scripts/generate-data.mjs) and cannot resolve tsconfig or Vite aliases.',
      severity: 'error',
      from: { path: ['^scripts/', '^src/.+\\.m?js$'] },
      to: { dependencyTypes: ['aliased'] },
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
