// Software Catalog. View state lives in the URL.
import {
  Alert,
  Anchor,
  Badge,
  Checkbox,
  Group,
  Loader,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { IconChevronDown, IconChevronUp, IconSearch } from '@tabler/icons-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  SortDirection,
  type AppConfig,
  type EntityDefinition,
  type HealthState,
  type MetricsProfile,
  type ServiceSummary,
  MetricsSource,
} from '../../contracts';
import { NoSpanMetrics } from '../../ui/SetupNotice';
import { loadCatalog } from '../../core/catalog';
import { loadEntities } from '../../core/entities';
import type { GrafanaClient } from '../../core/grafanaClient';
import { DEFAULT_RANGE, TIME_PRESETS, describeRange, parseRelative, windowEndingNow } from '../../core/time';
import { HEALTH_LABEL, HealthDot } from '../../ui/HealthDot';
import { PageHeader } from '../../ui/PageHeader';
import { ServiceTypeIcon } from '../../ui/ServiceTypeIcon';
import { Sparkline } from '../../ui/charts';
import { StatTile } from '../../ui/StatTile';
import { TimePicker } from '../../ui/TimePicker';
import { useUrlState } from '../../ui/useUrlState';

const SortKey = {
  SERVICE: 'SERVICE',
  HEALTH: 'HEALTH',
  REQUESTS: 'REQUESTS',
  ERRORS: 'ERRORS',
  LATENCY: 'LATENCY',
  TEAM: 'TEAM',
} as const;
type SortKey = (typeof SortKey)[keyof typeof SortKey];

const View = { PERFORMANCE: 'PERFORMANCE', RELIABILITY: 'RELIABILITY', OWNERSHIP: 'OWNERSHIP' } as const;
type View = (typeof View)[keyof typeof View];

interface Row extends ServiceSummary {
  entity: EntityDefinition | undefined;
}

const HEALTH_ORDER: Record<HealthState, number> = { CRITICAL: 0, WARNING: 1, OK: 2, NO_DATA: 3 };

const SORTERS: Record<SortKey, (a: Row, b: Row) => number> = {
  SERVICE: (a, b) => a.identity.service.localeCompare(b.identity.service),
  HEALTH: (a, b) => HEALTH_ORDER[a.health] - HEALTH_ORDER[b.health],
  REQUESTS: (a, b) => a.requestsPerSecond - b.requestsPerSecond,
  ERRORS: (a, b) => a.errorRatePercent - b.errorRatePercent,
  LATENCY: (a, b) => (a.p95LatencyMs || 0) - (b.p95LatencyMs || 0),
  TEAM: (a, b) => (a.entity?.team ?? '~').localeCompare(b.entity?.team ?? '~'),
};

const fmtRate = (v: number) => (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + ' req/s';
const fmtPct = (v: number) => (v === 0 ? '0%' : v < 0.01 ? '<0.01%' : v.toFixed(2) + '%');
const fmtMs = (v: number) =>
  Number.isFinite(v) ? (v >= 1000 ? (v / 1000).toFixed(2) + ' s' : v.toFixed(0) + ' ms') : 'n/a';
const errorColor = (v: number) => (v >= 5 ? 'red' : v >= 1 ? 'orange' : 'dimmed');
const TIER_COLOR = { TIER_1: 'red', TIER_2: 'yellow', TIER_3: 'gray' } as const;

function SortHeader({
  label,
  sortKey,
  current,
  direction,
  onSort,
  align = 'left',
}: {
  label: string;
  sortKey: SortKey;
  current: SortKey;
  direction: SortDirection;
  onSort: (key: SortKey) => void;
  align?: 'left' | 'right';
}) {
  const Icon = direction === SortDirection.ASC ? IconChevronUp : IconChevronDown;
  return (
    <Table.Th style={{ textAlign: align }}>
      <UnstyledButton
        onClick={() => {
          onSort(sortKey);
        }}
      >
        <Group gap={2} justify={align === 'right' ? 'flex-end' : 'flex-start'} wrap="nowrap">
          <Text size="xs" fw={600} c="dimmed" tt="uppercase">
            {label}
          </Text>
          {current === sortKey && <Icon size={12} />}
        </Group>
      </UnstyledButton>
    </Table.Th>
  );
}

function PlainHeader({ label, align = 'left' }: { label: string; align?: 'left' | 'right' }) {
  return (
    <Table.Th style={{ textAlign: align }}>
      <Text size="xs" fw={600} c="dimmed" tt="uppercase">
        {label}
      </Text>
    </Table.Th>
  );
}

function sumTrends(rows: ServiceSummary[]): number[] {
  const length = Math.max(0, ...rows.map((r) => r.requestsTrend.length));
  return Array.from({ length }, (_, i) => rows.reduce((sum, r) => sum + (r.requestsTrend[i] ?? 0), 0));
}

export function CatalogPage({
  client,
  config,
  profile,
}: {
  client: GrafanaClient;
  config: AppConfig;
  profile: MetricsProfile | undefined;
}) {
  const url = useUrlState();
  const navigate = useNavigate();
  const range = url.get('range', DEFAULT_RANGE);
  const filter = url.get('q', '');
  const view = url.getOneOf('view', View, View.PERFORMANCE);
  const sortKey = url.getOneOf('sort', SortKey, SortKey.REQUESTS);
  const direction = url.getOneOf('dir', SortDirection, SortDirection.DESC);
  const healthFilter = url.getList('health').filter((h): h is HealthState => h in HEALTH_LABEL);
  const teamFilter = url.getList('team');

  const catalog = useQuery({
    queryKey: ['catalog', config.dataSources.metrics, config.environment, range, profile],
    queryFn: () =>
      profile === undefined
        ? Promise.resolve([])
        : loadCatalog(client, config.dataSources.metrics, windowEndingNow(range), config.environment, profile),
    // TanStack's option takes a JSON boolean (an external API value).
    enabled: profile !== undefined && profile.source !== MetricsSource.NONE,
  });
  const entityFile = useQuery({
    queryKey: ['entities'],
    queryFn: () => loadEntities(`${import.meta.env.BASE_URL}catalog.json`),
    staleTime: Infinity,
  });

  const rows: Row[] = useMemo(() => {
    const byService = new Map((entityFile.data?.entities ?? []).map((e) => [e.service, e]));
    return (catalog.data ?? []).map((r) => ({ ...r, entity: byService.get(r.identity.service) }));
  }, [catalog.data, entityFile.data]);

  const update = url.set;

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const sorted = rows
      .filter(
        (r) =>
          needle === '' ||
          r.identity.service.toLowerCase().includes(needle) ||
          (r.entity?.team ?? '').toLowerCase().includes(needle),
      )
      .filter((r) => healthFilter.length === 0 || healthFilter.includes(r.health))
      .filter((r) => teamFilter.length === 0 || teamFilter.includes(r.entity?.team ?? 'unowned'))
      .sort(SORTERS[sortKey]);
    return direction === SortDirection.DESC ? sorted.reverse() : sorted;
  }, [rows, filter, healthFilter, teamFilter, sortKey, direction]);

  const healthCounts = useMemo(() => {
    const c: Record<HealthState, number> = { OK: 0, WARNING: 0, CRITICAL: 0, NO_DATA: 0 };
    for (const r of rows) c[r.health] += 1;
    return c;
  }, [rows]);

  const teamCounts = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of rows) c.set(r.entity?.team ?? 'unowned', (c.get(r.entity?.team ?? 'unowned') ?? 0) + 1);
    return [...c].sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows]);

  const totals = useMemo(() => {
    // Counts, not a traffic-weighted percentage: a weighted rate hides a failing small service.
    const rps = rows.reduce((s, r) => s + r.requestsPerSecond, 0);
    const withErrors = rows.filter((r) => r.errorRatePercent >= 1).length;
    const slowest = [...rows].sort((a, b) => (b.p95LatencyMs || 0) - (a.p95LatencyMs || 0))[0];
    return { rps, withErrors, slowest, trend: sumTrends(rows) };
  }, [rows]);

  const onSort = (key: SortKey) => {
    const nextDir = key === sortKey && direction === SortDirection.DESC ? SortDirection.ASC : SortDirection.DESC;
    update({ sort: key, dir: nextDir });
  };

  const toggle = (param: string, current: string[], value: string) => {
    const next = current.includes(value) ? current.filter((x) => x !== value) : [...current, value];
    update({ [param]: next.join(',') });
  };

  const header = { current: sortKey, direction, onSort };
  // The version column shows only when the metrics carry a version for at least one service.
  const versioned = rows.filter((r) => r.version !== undefined);
  const attention = healthCounts.CRITICAL + healthCounts.WARNING;

  return (
    <>
      <PageHeader
        title="Software Catalog"
        crumbs={[{ label: 'APM', to: '/apm/catalog' }]}
        meta={
          <Badge variant="light" color="gray">
            {rows.length} services
          </Badge>
        }
        controls={
          <>
            <Badge variant="outline" color="gray" size="lg" radius="sm" tt="none" fw={500}>
              env: {config.environment}
            </Badge>
            <TimePicker
              value={range}
              label={describeRange(range)}
              presets={TIME_PRESETS}
              describe={describeRange}
              isValid={parseRelative}
              onChange={(r) => {
                update({ range: r });
              }}
            />
          </>
        }
      />
      <div className="page-body">
        {(entityFile.data?.problems.length ?? 0) > 0 && (
          <Alert color="yellow" variant="light" mb="sm" title="Some catalog.json entries were ignored">
            {entityFile.data?.problems.join(' · ')}
          </Alert>
        )}

        <SimpleGrid cols={{ base: 2, lg: 4 }} spacing="sm" mb="md">
          <StatTile
            label="Services needing attention"
            value={String(attention)}
            color={attention > 0 ? 'orange' : 'green'}
            detail={`${healthCounts.CRITICAL} critical · ${healthCounts.WARNING} warning · ${healthCounts.OK} ok`}
          />
          <StatTile label="Total throughput" value={fmtRate(totals.rps)} detail="server spans" trend={totals.trend} />
          <StatTile
            label="Services with errors"
            value={`${totals.withErrors} of ${rows.length}`}
            color={totals.withErrors > 0 ? 'orange' : 'green'}
            detail="error rate 1% or higher"
          />
          <StatTile
            label="Slowest service (p95)"
            value={totals.slowest ? fmtMs(totals.slowest.p95LatencyMs) : 'n/a'}
            detail={totals.slowest?.identity.service ?? ''}
          />
        </SimpleGrid>

        <Group justify="space-between" mb="sm">
          <SegmentedControl
            value={view}
            onChange={(v) => {
              update({ view: v });
            }}
            data={[
              { label: 'Performance', value: View.PERFORMANCE },
              { label: 'Reliability', value: View.RELIABILITY },
              { label: 'Ownership', value: View.OWNERSHIP },
            ]}
          />
          <TextInput
            w={{ base: '100%', sm: 320 }}
            leftSection={<IconSearch size={14} />}
            placeholder="Filter by service or team"
            value={filter}
            onChange={(e) => {
              update({ q: e.currentTarget.value });
            }}
          />
        </Group>

        <Group align="flex-start" gap="md" wrap="nowrap">
          <div className="panel facets">
            <div className="panel-title">Facets</div>
            <Stack gap={6} p="sm" className="facet-group">
              <Text size="xs" fw={600} c="dimmed" tt="uppercase">
                Health
              </Text>
              {(Object.keys(HEALTH_LABEL) as HealthState[]).map((h) => (
                <Group key={h} justify="space-between" wrap="nowrap">
                  <Checkbox
                    size="xs"
                    label={<HealthDot state={h} />}
                    checked={healthFilter.includes(h)}
                    onChange={() => {
                      toggle('health', healthFilter, h);
                    }}
                  />
                  <Text size="xs" c="dimmed" className="mono">
                    {healthCounts[h]}
                  </Text>
                </Group>
              ))}
            </Stack>
            <Stack gap={6} p="sm" className="facet-group">
              <Text size="xs" fw={600} c="dimmed" tt="uppercase">
                Team
              </Text>
              {teamCounts.map(([team, count]) => (
                <Group key={team} justify="space-between" wrap="nowrap">
                  <Checkbox
                    size="xs"
                    label={team}
                    checked={teamFilter.includes(team)}
                    onChange={() => {
                      toggle('team', teamFilter, team);
                    }}
                  />
                  <Text size="xs" c="dimmed" className="mono">
                    {count}
                  </Text>
                </Group>
              ))}
            </Stack>
            <Stack gap={6} p="sm" className="facet-group">
              <Text size="xs" fw={600} c="dimmed" tt="uppercase">
                Environment
              </Text>
              <Checkbox size="xs" label={config.environment} checked readOnly />
            </Stack>
          </div>

          <div className="panel" style={{ flex: 1, minWidth: 0, overflowX: 'auto' }}>
            {profile?.source === MetricsSource.NONE && <NoSpanMetrics />}
            {profile?.source !== MetricsSource.NONE && catalog.isPending && (
              <Group p="lg" gap="sm">
                <Loader size="xs" />
                <Text size="sm" c="dimmed">
                  Loading services
                </Text>
              </Group>
            )}
            {catalog.isError && (
              <Text p="lg" size="sm" c="red">
                Could not load services: {catalog.error.message}
              </Text>
            )}
            {catalog.isSuccess && (
              <Table highlightOnHover stickyHeader miw={720} className="dense-table">
                <Table.Thead>
                  <Table.Tr>
                    <PlainHeader label="" />
                    <SortHeader label="Service" sortKey={SortKey.SERVICE} {...header} />
                    {view !== View.OWNERSHIP && <SortHeader label="Health" sortKey={SortKey.HEALTH} {...header} />}
                    <SortHeader label="Team" sortKey={SortKey.TEAM} {...header} />
                    {view === View.OWNERSHIP ? (
                      <>
                        <PlainHeader label="Tier" />
                        <PlainHeader label="On call" />
                        <PlainHeader label="Links" />
                        <PlainHeader label="Description" />
                      </>
                    ) : (
                      <>
                        {versioned.length > 0 && <PlainHeader label="Version" />}
                        <SortHeader label="Requests" sortKey={SortKey.REQUESTS} align="right" {...header} />
                        <PlainHeader label="Traffic" />
                        <SortHeader label="Error rate" sortKey={SortKey.ERRORS} align="right" {...header} />
                        {view === View.PERFORMANCE && (
                          <SortHeader label="p95 latency" sortKey={SortKey.LATENCY} align="right" {...header} />
                        )}
                      </>
                    )}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {visible.map((row) => (
                    <Table.Tr
                      key={row.identity.service}
                      className="row-link"
                      onClick={() => {
                        void navigate(
                          `/apm/services/${encodeURIComponent(row.identity.service)}?range=${encodeURIComponent(range)}`,
                        );
                      }}
                    >
                      <Table.Td w={28}>
                        <ServiceTypeIcon type={row.entity?.type} />
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm" fw={600} c="accent.5">
                          {row.identity.service}
                        </Text>
                      </Table.Td>
                      {view !== View.OWNERSHIP && (
                        <Table.Td>
                          <HealthDot state={row.health} />
                        </Table.Td>
                      )}
                      <Table.Td>
                        {row.entity?.team !== undefined ? (
                          <Badge variant="light" color="gray" tt="none">
                            {row.entity.team}
                          </Badge>
                        ) : (
                          <Text size="xs" c="dimmed">
                            unowned
                          </Text>
                        )}
                      </Table.Td>
                      {view === View.OWNERSHIP ? (
                        <>
                          <Table.Td>
                            {row.entity?.tier !== undefined && (
                              <Badge variant="dot" color={TIER_COLOR[row.entity.tier]} tt="none">
                                {row.entity.tier.replace('_', ' ').toLowerCase()}
                              </Badge>
                            )}
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm">{row.entity?.onCall ?? ''}</Text>
                          </Table.Td>
                          <Table.Td>
                            <Group gap={8}>
                              {row.entity?.repository !== undefined && (
                                <Anchor
                                  href={row.entity.repository}
                                  size="sm"
                                  target="_blank"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                  }}
                                >
                                  repo
                                </Anchor>
                              )}
                              {row.entity?.runbook !== undefined && (
                                <Anchor
                                  href={row.entity.runbook}
                                  size="sm"
                                  target="_blank"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                  }}
                                >
                                  runbook
                                </Anchor>
                              )}
                            </Group>
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm" c="dimmed">
                              {row.entity?.description ?? ''}
                            </Text>
                          </Table.Td>
                        </>
                      ) : (
                        <>
                          {versioned.length > 0 && (
                            <Table.Td>
                              {row.version !== undefined && (
                                <Badge variant="outline" color="gray" tt="none" className="mono">
                                  {row.version}
                                </Badge>
                              )}
                            </Table.Td>
                          )}
                          <Table.Td className="num mono">{fmtRate(row.requestsPerSecond)}</Table.Td>
                          <Table.Td>
                            <Sparkline data={row.requestsTrend} />
                          </Table.Td>
                          <Table.Td className="num">
                            <Text span size="sm" c={errorColor(row.errorRatePercent)} className="mono">
                              {fmtPct(row.errorRatePercent)}
                            </Text>
                          </Table.Td>
                          {view === View.PERFORMANCE && (
                            <Table.Td className="num mono">{fmtMs(row.p95LatencyMs)}</Table.Td>
                          )}
                        </>
                      )}
                    </Table.Tr>
                  ))}
                  {visible.length === 0 && (
                    <Table.Tr>
                      <Table.Td colSpan={9}>
                        <Text size="sm" c="dimmed" p="sm">
                          No services match these filters.
                        </Text>
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            )}
          </div>
        </Group>
      </div>
    </>
  );
}
