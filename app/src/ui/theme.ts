// Dense observability theme on Mantine: 4 px grid, compact controls, tables first.
// Own palette: slate navigation, blue accent. No third-party brand colors.
import { createTheme, type MantineColorsTuple } from '@mantine/core';

const accent: MantineColorsTuple = [
  '#e8f1ff',
  '#d0e0ff',
  '#a0bfff',
  '#6d9cfe',
  '#437efd',
  '#296bfd',
  '#1961fe',
  '#0751e3',
  '#0047cc',
  '#003cb4',
];

// Cool slate for dark surfaces (Mantine uses dark[7] for the body).
const dark: MantineColorsTuple = [
  '#d5d9e0',
  '#aeb4bf',
  '#868e9c',
  '#646c7a',
  '#3d434e',
  '#2c313a',
  '#22262e',
  '#1a1d23',
  '#14161b',
  '#0e1014',
];

export const theme = createTheme({
  primaryColor: 'accent',
  colors: { accent, dark },
  // Noto Sans for UI text and Roboto Mono for code and tabular data.
  // Both OFL and self-hosted through Fontsource (no third-party hosts).
  fontFamily: "'Noto Sans Variable', system-ui, -apple-system, 'Segoe UI', sans-serif",
  fontFamilyMonospace: "'Roboto Mono', ui-monospace, Menlo, Consolas, monospace",
  fontSizes: { xs: '11px', sm: '12px', md: '13px', lg: '15px', xl: '18px' },
  spacing: { xs: '4px', sm: '8px', md: '12px', lg: '16px', xl: '24px' },
  radius: { xs: '2px', sm: '3px', md: '4px', lg: '6px', xl: '8px' },
  defaultRadius: 'sm',
  headings: {
    fontWeight: '600',
    sizes: { h1: { fontSize: '18px' }, h2: { fontSize: '15px' }, h3: { fontSize: '13px' } },
  },
  components: {
    Button: { defaultProps: { size: 'xs' } },
    TextInput: { defaultProps: { size: 'xs' } },
    Select: { defaultProps: { size: 'xs' } },
    SegmentedControl: { defaultProps: { size: 'xs' } },
    Badge: { defaultProps: { size: 'sm', radius: 'sm' } },
    Table: { defaultProps: { fz: 'sm', verticalSpacing: 6, horizontalSpacing: 'sm' } },
  },
});
