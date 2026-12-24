// Service page v1: health, summary, out-of-the-box graphs, resources.
import { Badge, Box, Group, Loader, SimpleGrid, Table, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DependencyKind,
  EdgeDirection,
  MetricsSource,
  Presence,
  type AppConfig,
  type DependencySummary,
  type MetricsProfile,
} from '../../contracts';
import { loadDependencies } from '../../core/dependencies';
import type { GrafanaClient } from '../../core/grafanaClient';
import { loadService } from '../../core/service';
import { loadRecentTraces } from '../../core/trace';
import { DEFAULT_RANGE, TIME_PRESETS, describeRange, parseRelative, windowEndingNow } from '../../core/time';
import { HEALTH_LABEL, HealthDot } from '../../ui/HealthDot';
import { NoServiceGraph, NoSpanMetrics } from '../../ui/SetupNotice';
import { PageHeader } from '../../ui/PageHeader';
import { TimePicker } from '../../ui/TimePicker';
import { useUrlState } from '../../ui/useUrlState';
import { TimeseriesArea, TimeseriesLine } from '../../ui/charts';

const HEALTH_COLOR = { OK: 'green', WARNING: 'orange', CRITICAL: 'red', NO_DATA: 'gray' } as const;

const fmtMs = (v: number) =>
  Number.isFinite(v) ? (v >= 1000 ? (v / 1000).toFixed(2) + ' s' : v.toFixed(0) + ' ms') : 'n/a';
const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function Stat({ label, value, tone = 'inherit' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="panel panel-compact">
      <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
        {label}
      </Text>
      <Text size="xl" fw={600} className="mono" c={tone}>
        {value}
      </Text>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="panel">
      <div className="panel-title">{title}</div>
      <div className="panel-body">{children}</div>
    </div>
  );
}

const KIND_LABEL: Record<DependencyKind, string> = {
  SERVICE: 'Service',
  DATABASE: 'Database',
  MESSAGING: 'Queue',
  EXTERNAL: 'External',
};
const KIND_COLOR: Record<DependencyKind, string> = {
  SERVICE: 'accent',
  DATABASE: 'teal',
  MESSAGING: 'yellow',
  EXTERNAL: 'gray',
};

function EdgeTable({ title, rows, range }: { title: string; rows: DependencySummary[]; range: string }) {
  return (
    <div className="panel" style={{ flex: 1, minWidth: 0, overflowX: 'auto' }}>
      <div className="panel-title">
        {title}{' '}
        <Text span c="dimmed" size="xs">
          {rows.length}
        </Text>
      </div>
      {rows.length === 0 ? (
        <Text p="md" size="sm" c="dimmed">
          None in this time window
        </Text>
      ) : (
        <Table highlightOnHover className="dense-table" miw={400}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Name</Table.Th>
              <Table.Th>Type</Table.Th>
              <Table.Th className="num">Requests</Table.Th>
              <Table.Th className="num">Errors</Table.Th>
              <Table.Th className="num">p95</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((d) => (
              <Table.Tr key={`${d.name}-${d.kind}`}>
                <Table.Td className="mono">
                  {d.kind === DependencyKind.SERVICE ? (
                    <Link className="link" to={`/apm/services/${encodeURIComponent(d.name)}?range=${range}`}>
                      {d.name}
                    </Link>
                  ) : (
                    d.name
                  )}
                </Table.Td>
                <Table.Td>
                  <Badge size="xs" variant="light" color={KIND_COLOR[d.kind]} radius="sm">
                    {KIND_LABEL[d.kind]}
                  </Badge>
                </Table.Td>
                <Table.Td className="num mono">{d.requestsPerSecond.toFixed(1)} req/s</Table.Td>
                <Table.Td className="num mono">
                  <Text
                    span
                    size="sm"
                    className="mono"
                    {...(d.errorRatePercent >= 1 ? { c: d.errorRatePercent >= 5 ? 'red' : 'orange' } : {})}
                  >
                    {d.errorRatePercent.toFixed(2)}%
                  </Text>
                </Table.Td>
                <Table.Td className="num mono">{fmtMs(d.p95LatencyMs)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </div>
  );
}

export function ServicePage({
  client,
  config,
  profile,
}: {
  client: GrafanaClient;
  config: AppConfig;
  profile: MetricsProfile | undefined;
}) {
  const { service = '' } = useParams();
  const url = useUrlState();
  const range = url.get('range', DEFAULT_RANGE);
  const query = useQuery({
    queryKey: ['service', config.dataSources.metrics, config.environment, service, range, profile],
    queryFn: () =>
      profile === undefined
        ? Promise.reject(new Error('metrics not detected yet'))
        : loadService(client, config.dataSources.metrics, windowEndingNow(range), service, config.environment, profile),
    enabled: profile !== undefined && profile.source !== MetricsSource.NONE,
  });
  const graph = profile?.serviceGraph;
  const deps = useQuery({
    queryKey: ['dependencies', config.dataSources.metrics, service, range],
    queryFn: () => loadDependencies(client, config.dataSources.metrics, windowEndingNow(range), service),
    enabled: graph === Presence.PRESENT,
  });
  const traces = useQuery({
    queryKey: ['recent-traces', config.dataSources.traces, service, range],
    queryFn: () => loadRecentTraces(client, config.dataSources.traces, windowEndingNow(range), service),
  });
  const navigate = useNavigate();
  const downstream = (deps.data ?? []).filter((d) => d.direction === EdgeDirection.DOWNSTREAM);
  const upstream = (deps.data ?? []).filter((d) => d.direction === EdgeDirection.UPSTREAM);
  const detail = query.data;

  const timeline = (detail?.timeline ?? []).map((p) => ({
    time: fmtTime(p.timeMs),
    Requests: Number(p.requests.toFixed(2)),
    'Error rate %': p.requests > 0 ? Number(((p.errors / p.requests) * 100).toFixed(2)) : 0,
    p50: Number(p.p50Ms.toFixed(0)),
    p95: Number(p.p95Ms.toFixed(0)),
    p99: Number(p.p99Ms.toFixed(0)),
  }));

  return (
    <>
      <PageHeader
        title={service}
        crumbs={[
          { label: 'APM', to: '/apm/catalog' },
          { label: 'Software Catalog', to: `/apm/catalog?range=${range}` },
        ]}
        meta={
          detail && (
            <Badge color={HEALTH_COLOR[detail.health]} variant="light">
              {HEALTH_LABEL[detail.health]}
            </Badge>
          )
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
                url.set({ range: r });
              }}
            />
          </>
        }
      />
      <div className="page-body">
        {profile?.source === MetricsSource.NONE && <NoSpanMetrics />}
        {profile?.source !== MetricsSource.NONE && query.isPending && (
          <Group gap="sm">
            <Loader size="xs" />
            <Text size="sm" c="dimmed">
              Loading {service}
            </Text>
          </Group>
        )}
        {query.isError && (
          <Text size="sm" c="red">
            Could not load {service}: {query.error.message}
          </Text>
        )}
        {detail && (
          <>
            <SimpleGrid cols={{ base: 2, md: 4 }} spacing="sm" mb="md">
              <div className="panel panel-compact">
                <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
                  Service health
                </Text>
                <Group mt={6}>
                  <HealthDot state={detail.health} />
                </Group>
              </div>
              <Stat label="Requests" value={`${detail.requestsPerSecond.toFixed(1)} req/s`} />
              <Stat
                label="Error rate"
                value={`${detail.errorRatePercent.toFixed(2)}%`}
                {...(detail.errorRatePercent >= 1 ? { tone: detail.errorRatePercent >= 5 ? 'red' : 'orange' } : {})}
              />
              <Stat label="p95 latency" value={fmtMs(detail.p95LatencyMs)} />
            </SimpleGrid>

            <SimpleGrid cols={{ base: 1, lg: 3 }} spacing="sm" mb="md">
              <Panel title="Requests">
                <TimeseriesArea
                  h={180}
                  data={timeline}
                  dataKey="time"
                  unit=" req/s"
                  series={[{ name: 'Requests', color: 'accent.4' }]}
                />
              </Panel>
              <Panel title="Error rate">
                <TimeseriesArea
                  h={180}
                  data={timeline}
                  dataKey="time"
                  unit="%"
                  series={[{ name: 'Error rate %', color: 'red.6' }]}
                />
              </Panel>
              <Panel title="Latency">
                <TimeseriesLine
                  h={180}
                  data={timeline}
                  dataKey="time"
                  unit=" ms"
                  withLegend
                  series={[
                    { name: 'p50', color: 'teal.6' },
                    { name: 'p95', color: 'accent.6' },
                    { name: 'p99', color: 'grape.6' },
                  ]}
                />
              </Panel>
            </SimpleGrid>

            <div className="section-title">Dependencies</div>
            {graph === Presence.ABSENT && <NoServiceGraph />}
            {deps.isError && (
              <Text size="sm" c="red" mb="md">
                Could not load dependencies: {deps.error.message}
              </Text>
            )}
            {deps.isSuccess && (
              <Group align="flex-start" gap="sm" mb="md" wrap="wrap">
                <EdgeTable title="Calls to" rows={downstream} range={range} />
                <EdgeTable title="Called by" rows={upstream} range={range} />
              </Group>
            )}

            <Box className="panel" mb="md">
              <div className="panel-title">Resources</div>
              <Table highlightOnHover>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Resource</Table.Th>
                    <Table.Th className="num">Requests</Table.Th>
                    <Table.Th className="num">Error rate</Table.Th>
                    <Table.Th className="num">p95 latency</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {detail.resources.map((r) => (
                    <Table.Tr key={r.name}>
                      <Table.Td className="mono">{r.name}</Table.Td>
                      <Table.Td className="num mono">{r.requestsPerSecond.toFixed(1)} req/s</Table.Td>
                      <Table.Td className="num mono">{r.errorRatePercent.toFixed(2)}%</Table.Td>
                      <Table.Td className="num mono">{fmtMs(r.p95LatencyMs)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Box>
          </>
        )}

        {/* The service page lists the service's traces; selecting one opens its flame graph. */}
        <div className="panel">
          <div className="panel-title">Traces</div>
          {traces.isLoading && <Loader size="xs" m="md" />}
          {traces.data?.length === 0 && (
            <Text size="sm" c="dimmed" p="md">
              No traces for {service} in this time window.
            </Text>
          )}
          {traces.data !== undefined && traces.data.length > 0 && (
            <Table highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Date</Table.Th>
                  <Table.Th>Root service</Table.Th>
                  <Table.Th>Root resource</Table.Th>
                  <Table.Th className="num">Duration</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {traces.data.map((t) => (
                  <Table.Tr
                    key={t.traceId}
                    className="row-link"
                    onClick={() => {
                      void navigate(`/apm/traces/${t.traceId}?at=${t.startMs}`);
                    }}
                  >
                    <Table.Td className="mono">{new Date(t.startMs).toLocaleTimeString()}</Table.Td>
                    <Table.Td>{t.rootService}</Table.Td>
                    <Table.Td className="mono">
                      <Link className="link" to={`/apm/traces/${t.traceId}?at=${t.startMs}`}>
                        {t.rootName}
                      </Link>
                    </Table.Td>
                    <Table.Td className="num mono">{fmtMs(t.durationMs)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </div>
      </div>
    </>
  );
}
