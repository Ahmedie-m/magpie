// Architecture rules from docs/architecture.md. Run: npm run arch
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-cycles',
      severity: 'error',
      comment: 'No import cycles.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'contracts-import-nothing',
      severity: 'error',
      comment: 'Contracts are the bottom layer.',
      from: { path: '^src/contracts/' },
      to: { path: '^src/(core|ui|features|app|mocks)/' },
    },
    {
      name: 'core-only-contracts',
      severity: 'error',
      comment: 'Core may import contracts only.',
      from: { path: '^src/core/' },
      to: { path: '^src/(ui|features|app|mocks)/' },
    },
    {
      name: 'core-no-react',
      severity: 'error',
      comment: 'Core is UI-independent.',
      from: { path: '^src/core/' },
      to: { path: '^node_modules/(react|react-dom|react-router-dom)/' },
    },
    {
      name: 'ui-only-contracts',
      severity: 'error',
      comment: 'UI kit has no data access.',
      from: { path: '^src/ui/' },
      to: { path: '^src/(core|features|app|mocks)/' },
    },
    {
      name: 'features-not-app-or-mocks',
      severity: 'error',
      comment: 'Features compose contracts, core and ui only.',
      from: { path: '^src/features/' },
      to: { path: '^src/(app|mocks)/' },
    },
    {
      name: 'features-independent',
      severity: 'error',
      comment: 'A feature must not import another feature.',
      from: { path: '^src/features/([^/]+)/' },
      to: { path: '^src/features/([^/]+)/', pathNot: '^src/features/$1/' },
    },
    {
      name: 'mocks-only-from-main',
      severity: 'error',
      comment: 'Only src/main.tsx may load mocks.',
      from: { path: '^src/', pathNot: '^src/(main\\.tsx|mocks/)' },
      to: { path: '^src/mocks/' },
    },
    {
      name: 'mocks-lower-layers-only',
      severity: 'error',
      from: { path: '^src/mocks/' },
      to: { path: '^src/(ui|features|app)/' },
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      from: { orphan: true, pathNot: ['\\.d\\.ts$', '\\.test\\.tsx?$', '(^|/)setupTests\\.ts$'] },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.app.json' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'require', 'node', 'default'] },
  },
};
