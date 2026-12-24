import { Alert, AppShell, Burger, Group, MantineProvider, Text } from '@mantine/core';
import { useDisclosure, useHotkeys, useLocalStorage } from '@mantine/hooks';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { AppConfig } from '../contracts';
import { BackendMode } from '../contracts';
import { detectProfile } from '../core/capabilities';
import { GrafanaClient } from '../core/grafanaClient';
import { windowEndingNow } from '../core/time';
import { Placeholder } from '../ui/Placeholder';
import { theme } from '../ui/theme';
import { CommandPalette } from './CommandPalette';
import { NavMode, Sidebar } from './Sidebar';

// Pages load on demand, so the first screen downloads only the shell.
const CatalogPage = lazy(() => import('../features/catalog/CatalogPage').then((m) => ({ default: m.CatalogPage })));
const ServicePage = lazy(() => import('../features/service/ServicePage').then((m) => ({ default: m.ServicePage })));
const TracePage = lazy(() => import('../features/trace/TracePage').then((m) => ({ default: m.TracePage })));
const SearchPage = lazy(() => import('../features/search/SearchPage').then((m) => ({ default: m.SearchPage })));

// Demo builds use hash routing so they work on static hosts (GitHub Pages) and previews without rewrites.
function Router({ children }: { children: ReactNode }) {
  return import.meta.env.MODE === 'demo' ? (
    <HashRouter>{children}</HashRouter>
  ) : (
    <BrowserRouter basename={import.meta.env.BASE_URL}>{children}</BrowserRouter>
  );
}

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

const NAV_WIDTH: Record<NavMode, number> = { EXPANDED: 216, RAIL: 56 };

function Shell({ config }: { config: AppConfig }) {
  const client = new GrafanaClient(config.grafanaBaseUrl);
  // Detect span metric names once per session; pages wait for it.
  const profile = useQuery({
    queryKey: ['profile', config.dataSources.metrics],
    queryFn: () => detectProfile(client, config.dataSources.metrics, windowEndingNow('1h')),
    staleTime: Number.POSITIVE_INFINITY,
  }).data;
  // Desktop: expanded or icon rail, remembered per browser. Mobile: closed overlay until the menu button opens it.
  const [mode, setMode] = useLocalStorage<NavMode>({ key: 'magpie:nav', defaultValue: NavMode.EXPANDED });
  // toggle and close are stable functions; the object holding them is new on every render, so effects must not use it.
  const [mobileOpen, { toggle: toggleMobile, close: closeMobile }] = useDisclosure(false);
  const toggleMode = () => {
    setMode(mode === NavMode.RAIL ? NavMode.EXPANDED : NavMode.RAIL);
  };
  useHotkeys([['[', toggleMode]]);

  const { pathname } = useLocation();
  useEffect(() => {
    closeMobile();
  }, [pathname, closeMobile]);

  return (
    <AppShell
      header={{ height: { base: 44, sm: 0 } }}
      navbar={{ width: NAV_WIDTH[mode], breakpoint: 'sm', collapsed: { mobile: !mobileOpen } }}
      padding={0}
      transitionDuration={180}
      transitionTimingFunction="ease"
      className="shell"
    >
      <AppShell.Header hiddenFrom="sm" className="mobile-header">
        <Group h="100%" px="md" gap="sm">
          <Burger opened={mobileOpen} onClick={toggleMobile} size="sm" color="white" aria-label="Open navigation" />
          <Text fw={700} c="white">
            {config.branding.productName}
          </Text>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar className="nav">
        <Sidebar branding={config.branding} mode={mode} onToggleMode={toggleMode} />
      </AppShell.Navbar>
      <AppShell.Main>
        {config.backendMode === BackendMode.DEMO && (
          <Alert color="accent" variant="light" radius={0} py={4} px="lg" fz="xs">
            {import.meta.env.VITE_FIXTURE_SOURCE === 'grafana'
              ? 'Demo replaying responses recorded from a real Grafana with sample services. No live Grafana is connected.'
              : 'Demo with synthetic data. No real Grafana is connected.'}
          </Alert>
        )}
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Navigate to="/apm/catalog" replace />} />
            <Route path="/apm/catalog" element={<CatalogPage client={client} config={config} profile={profile} />} />
            <Route
              path="/apm/services/:service"
              element={<ServicePage client={client} config={config} profile={profile} />}
            />
            <Route path="/apm/traces/:traceId" element={<TracePage client={client} config={config} />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="*" element={<Placeholder title="Page not found" detail="Nothing lives at this address." />} />
          </Routes>
        </Suspense>
      </AppShell.Main>
    </AppShell>
  );
}

export function App({ config }: { config: AppConfig }) {
  return (
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme} defaultColorScheme="dark">
        <Router>
          <CommandPalette />
          <Shell config={config} />
        </Router>
      </MantineProvider>
    </QueryClientProvider>
  );
}
