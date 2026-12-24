// ESLint flat config.
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const enums = [
  { selector: 'TSEnumDeclaration', message: 'Use a const object with a union type (erasableSyntaxOnly).' },
  // No boolean types anywhere. Model states as enums (const object + union type).
  { selector: 'TSBooleanKeyword', message: 'No booleans: use an enum-style const object.' },
  {
    selector: 'TSLiteralType > Literal[raw=/^(true|false)$/]',
    message: 'No boolean literal types: use an enum-style const object.',
  },
];
// Colours and pixel sizes live only in src/ui/theme.ts and src/ui/theme.css.
const styleMessage = 'Colours and px sizes live in the theme: use a theme token or class.';
const noStyleLiterals = [
  { selector: String.raw`Literal[value=/\d(px)\b/]`, message: styleMessage },
  { selector: String.raw`TemplateElement[value.raw=/\d(px)\b/]`, message: styleMessage },
  { selector: String.raw`Literal[value=/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]`, message: styleMessage },
  { selector: String.raw`Literal[value=/^(rgba?|hsla?)\(/]`, message: styleMessage },
  {
    // React adds px to bare numbers on size properties (padding: 16 is 16px); unitless ones such as flex are fine.
    selector: String.raw`JSXAttribute[name.name='style'] Property[key.name=/^(padding|margin|width|height|min|max|gap|top|right|bottom|left|inset|fontSize|borderRadius|borderWidth)/] > Literal[raw=/^[1-9]\d*$/]`,
    message: styleMessage,
  },
];
// Query text is built only in its language module (src/core/promql.ts, src/core/traceql.ts). Markers are
// syntax only queries use: grouping (by/without), regex matchers and range selectors.
const queryMessage = 'Build query text only in its language module, core/promql.ts or core/traceql.ts.';
const queryMarkers = String.raw`/\b(by|without) ?\(|=~"|\[\d+[smhdwy]\]|\} \| /`;
const noQueryText = [
  { selector: `Literal[value=${queryMarkers}]`, message: queryMessage },
  { selector: `TemplateElement[value.raw=${queryMarkers}]`, message: queryMessage },
];
// Code reads the clock only in src/core/time.ts; everything else gets the time passed in.
const clockMessage = 'Read the clock only in core/time.ts and pass the time in.';
const noClock = [
  { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: clockMessage },
  { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: clockMessage },
];
// From the Grafana client, pages may import only GrafanaClient. An allow-list, so anything added to
// the client later is blocked for pages by default.
const rawGrafana = {
  group: ['**/core/grafanaClient'],
  allowImportNames: ['GrafanaClient'],
  message: 'Pages get domain results from core functions, not raw frames.',
};
// Only src/ui/useUrlState.ts reads and writes URL state.
// Charts come from ui/charts.tsx, which fixes linear curves and no animation.
const chartsOwner = {
  name: '@mantine/charts',
  message: 'Use the charts in ui/charts.tsx (linear, not animated).',
};
const urlStateOwner = {
  name: 'react-router-dom',
  importNames: ['useSearchParams'],
  message: 'Use useUrlState() from ui/useUrlState.',
};

export default defineConfig(
  { ignores: ['.dependency-cruiser.cjs', 'dist', 'dist-demo', 'src/core/schemas', 'coverage'] },
  js.configs.recommended,
  reactHooks.configs.flat.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/consistent-type-imports': 'error',
      // Only src/core/net.ts calls the network.
      'no-restricted-globals': ['error', { name: 'fetch', message: 'Use request() from core/net.' }],
      'no-restricted-syntax': ['error', ...enums, ...noStyleLiterals, ...noClock, ...noQueryText],
      '@typescript-eslint/no-restricted-imports': ['error', { paths: [urlStateOwner, chartsOwner] }],
    },
  },
  { files: ['src/core/net.ts'], rules: { 'no-restricted-globals': 'off' } },
  {
    files: ['src/core/time.ts'],
    rules: { 'no-restricted-syntax': ['error', ...enums, ...noStyleLiterals, ...noQueryText] },
  },
  { files: ['src/ui/theme.ts'], rules: { 'no-restricted-syntax': ['error', ...enums, ...noClock, ...noQueryText] } },
  {
    files: ['src/core/promql.ts'],
    rules: { 'no-restricted-syntax': ['error', ...enums, ...noStyleLiterals, ...noClock] },
  },
  {
    // Pages and shared UI get domain results from core, never Grafana's raw data frames or queries.
    files: ['src/features/**', 'src/app/**', 'src/ui/**'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        { paths: [urlStateOwner, chartsOwner], patterns: [rawGrafana] },
      ],
    },
  },
  {
    // The shell loads pages only with React.lazy (dynamic import), never a static import.
    files: ['src/app/**'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [urlStateOwner, chartsOwner],
          patterns: [rawGrafana, { group: ['**/features/**'], message: 'Load pages with React.lazy.' }],
        },
      ],
    },
  },
  {
    files: ['src/ui/useUrlState.ts'],
    rules: { '@typescript-eslint/no-restricted-imports': ['error', { paths: [chartsOwner], patterns: [rawGrafana] }] },
  },
  {
    files: ['src/ui/charts.tsx'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { paths: [urlStateOwner], patterns: [rawGrafana] }],
    },
  },
  {
    files: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    rules: { 'no-restricted-globals': 'off', 'no-restricted-syntax': ['error', ...enums] },
  },
  {
    files: ['eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
    // The config's own rule text names the query markers it looks for.
    rules: { 'no-restricted-syntax': 'off' },
    languageOptions: { globals: globals.node },
  },
  prettier,
);
