/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'no-circular',
      comment: 'Import cycles, including type-only ones, make modules impossible to separate.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-app-to-app',
      comment: 'Apps deploy independently. Move shared code to packages/*.',
      severity: 'error',
      from: { path: '^apps/([^/]+)/' },
      to: { path: '^apps/', pathNot: '^apps/$1/' },
    },
    {
      name: 'no-package-to-app',
      comment: 'Packages are shared libraries and must not depend on their consumers.',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: '^apps/' },
    },
    {
      name: 'no-folder-cycles',
      comment:
        'Sibling folders that import each other are one module. Merge them or extract the shared part.',
      severity: 'error',
      scope: 'folder',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-dev-dependency-at-runtime',
      comment:
        'Production installs skip devDependencies, and root packages are not declared by the workspace.',
      severity: 'error',
      from: {
        path: '^(apps|packages)/[^/]+/src/',
        pathNot: ['[.]test[.]ts$', '/src/(scripts|tests)/', '^packages/lint-rules/'],
      },
      to: {
        dependencyTypes: ['npm-dev', 'npm-no-pkg', 'npm-unknown'],
        dependencyTypesNot: ['type-only'],
      },
    },
    {
      name: 'no-test-code-at-runtime',
      comment: 'Move code that both need out of the test file.',
      severity: 'error',
      from: { pathNot: ['[.]test[.]ts$', '/src/tests/'] },
      to: { path: ['[.]test[.]ts$', '/src/tests/'] },
    },
    {
      name: 'no-unresolvable',
      comment: 'The path-based rules above cannot see an import that fails to resolve.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    // Excluding dist instead would also hide imports into another app's build output.
    doNotFollow: { path: '(^|/)(node_modules|dist)/' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      // Workspace packages expose src through "types" and dist through "import". Preferring "types"
      // follows imports into source, so the check works without a build and sees cross-package cycles.
      conditionNames: ['types', 'import', 'node', 'default'],
    },
  },
}
