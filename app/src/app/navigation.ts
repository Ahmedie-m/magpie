// What the sidebar offers. An entry without an address is not built yet: the sidebar shows it disabled,
// marked "Soon". navigation.test.ts fails when an address has no page behind it.
import {
  IconActivity,
  IconChartLine,
  IconFileText,
  IconPlugConnected,
  IconRocket,
  IconServer,
  IconSettings,
  IconShieldLock,
  IconWorld,
  type Icon,
} from '@tabler/icons-react';

export interface NavEntry {
  label: string;
  /** Address of the page. Leave it out until the page exists. */
  to?: string;
}

export interface NavItem extends NavEntry {
  icon: Icon;
}

export interface ProductArea extends NavItem {
  highlights: NavEntry[];
  configure: NavEntry[];
}

export const PRODUCT_AREAS: ProductArea[] = [
  {
    label: 'APM',
    icon: IconActivity,
    to: '/apm/catalog',
    highlights: [{ label: 'Software Catalog', to: '/apm/catalog' }, { label: 'Service Map' }, { label: 'Traces' }],
    configure: [{ label: 'Span metrics setup' }],
  },
  { label: 'Infrastructure', icon: IconServer, highlights: [], configure: [] },
  { label: 'Digital Experience', icon: IconWorld, highlights: [], configure: [] },
  { label: 'Software Delivery', icon: IconRocket, highlights: [], configure: [] },
  { label: 'Security', icon: IconShieldLock, highlights: [], configure: [] },
];

export const DATA_ITEMS: NavItem[] = [
  { label: 'Metrics', icon: IconChartLine },
  { label: 'Logs', icon: IconFileText },
];

export const ADMIN_ITEMS: NavItem[] = [
  { label: 'Integrations', icon: IconPlugConnected },
  { label: 'Settings', icon: IconSettings },
];
