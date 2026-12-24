// Navigation: search and recents on top, product areas in the middle (each opens a
// two-column flyout: highlights left, configuration right), metrics and logs at the bottom, then admin.
import { Box, Group, HoverCard, ScrollArea, SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { spotlight } from '@mantine/spotlight';
import { IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand, IconSearch } from '@tabler/icons-react';
import { Link, useLocation } from 'react-router-dom';
import type { Branding } from '../contracts';
import { ThemeSwitch } from '../ui/ThemeSwitch';
import { ADMIN_ITEMS, DATA_ITEMS, PRODUCT_AREAS, type NavEntry, type NavItem, type ProductArea } from './navigation';

const ActiveState = { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' } as const;

/** Desktop navigation width state (collapsed, it shows icons only). */
export const NavMode = { EXPANDED: 'EXPANDED', RAIL: 'RAIL' } as const;
export type NavMode = (typeof NavMode)[keyof typeof NavMode];

const SOON = 'Soon';

function Item({ item, path }: { item: NavItem; path: string }) {
  const { icon: IconCmp, label, to } = item;
  if (to === undefined) {
    return (
      <div className="nav-item nav-soon" aria-disabled="true" title={`${label}: coming soon`}>
        <IconCmp size={18} stroke={1.6} className="nav-icon" />
        <span className="nav-label nav-grow">{label}</span>
        <span className="soon-tag nav-label">{SOON}</span>
      </div>
    );
  }
  const prefix = '/' + (to.split('/')[1] ?? '');
  return (
    <Link
      to={to}
      className="nav-item"
      data-active={path.startsWith(prefix) ? ActiveState.ACTIVE : ActiveState.INACTIVE}
    >
      <IconCmp size={18} stroke={1.6} className="nav-icon" />
      <span className="nav-label">{label}</span>
    </Link>
  );
}

function FlyoutEntry({ entry }: { entry: NavEntry }) {
  return entry.to === undefined ? (
    <div className="flyout-soon" aria-disabled="true">
      {entry.label}
      <span className="soon-tag">{SOON}</span>
    </div>
  ) : (
    <Link to={entry.to} className="flyout-link">
      {entry.label}
    </Link>
  );
}

function Flyout({ area }: { area: ProductArea }) {
  return (
    <SimpleGrid cols={area.configure.length > 0 ? 2 : 1} spacing="lg" miw={area.configure.length > 0 ? 340 : 180}>
      <Box>
        <div className="flyout-title">{area.label}</div>
        {area.highlights.map((entry) => (
          <FlyoutEntry key={entry.label} entry={entry} />
        ))}
      </Box>
      {area.configure.length > 0 && (
        <Box>
          <div className="flyout-title">Configure</div>
          {area.configure.map((entry) => (
            <FlyoutEntry key={entry.label} entry={entry} />
          ))}
        </Box>
      )}
    </SimpleGrid>
  );
}

export function Sidebar({
  branding,
  mode,
  onToggleMode,
}: {
  branding: Branding;
  mode: NavMode;
  onToggleMode: () => void;
}) {
  const { pathname } = useLocation();
  const ToggleIcon = mode === NavMode.RAIL ? IconLayoutSidebarLeftExpand : IconLayoutSidebarLeftCollapse;
  return (
    <Stack gap={0} h="100%" className="nav-root" data-mode={mode}>
      <Group px={17} py={14} gap={8} wrap="nowrap">
        <img
          src={branding.logoUrl ?? `${import.meta.env.BASE_URL}magpie.svg`}
          alt=""
          width={24}
          height={24}
          style={{ objectFit: 'contain', flexShrink: 0 }}
        />
        <Text fw={700} c="white" size="md" truncate className="nav-label">
          {branding.productName}
        </Text>
      </Group>
      <UnstyledButton
        className="nav-item"
        onClick={() => {
          spotlight.open();
        }}
      >
        <IconSearch size={18} stroke={1.6} className="nav-icon" />
        <span className="nav-label" style={{ flex: 1 }}>
          Search
        </span>
        <span className="kbd-hint nav-label">Ctrl K</span>
      </UnstyledButton>
      <div className="nav-section nav-label">Products</div>
      <ScrollArea style={{ flex: 1 }} scrollbars="y">
        {PRODUCT_AREAS.map((area) =>
          area.to === undefined ? (
            <Item key={area.label} item={area} path={pathname} />
          ) : (
            <HoverCard key={area.label} position="right-start" offset={4} shadow="md" openDelay={80} closeDelay={120}>
              <HoverCard.Target>
                <div>
                  <Item item={area} path={pathname} />
                </div>
              </HoverCard.Target>
              <HoverCard.Dropdown>
                <Flyout area={area} />
              </HoverCard.Dropdown>
            </HoverCard>
          ),
        )}
      </ScrollArea>
      <div className="nav-section nav-label">Data</div>
      {DATA_ITEMS.map((item) => (
        <Item key={item.label} item={item} path={pathname} />
      ))}
      <Box my={8} />
      {ADMIN_ITEMS.map((item) => (
        <Item key={item.label} item={item} path={pathname} />
      ))}
      <ThemeSwitch className="nav-item" />
      <UnstyledButton className="nav-item" onClick={onToggleMode} visibleFrom="sm" aria-label="Collapse sidebar">
        <ToggleIcon size={18} stroke={1.6} className="nav-icon" />
        <span className="nav-label">{mode === NavMode.RAIL ? 'Expand' : 'Collapse'}</span>
      </UnstyledButton>
      <Box mb={10} />
    </Stack>
  );
}
