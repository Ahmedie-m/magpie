// Trace view: header with root service and resource, trace ID, duration and start
// time; flame graph (default), waterfall and span list; a side panel for the selected span. View and span live in
// the URL.
import { Anchor, Badge, Group, Loader, SegmentedControl, Table, Tabs, Text, Tooltip } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Completeness, SpanStatus, type AppConfig, type Attribute, type Span, type Trace } from '../../contracts';
import type { GrafanaClient } from '../../core/grafanaClient';
import { windowEndingNow } from '../../core/time';
import { loadTrace, traceLookupWindow } from '../../core/trace';
import {
  flameLayout,
  serviceBreakdown,
  serviceSlots,
  spanGroups,
  waterfallLayout,
  type PlacedSpan,
} from '../../core/traceLayout';
import { PageHeader } from '../../ui/PageHeader';
import { useUrlState } from '../../ui/useUrlState';

const TraceView = { FLAME_GRAPH: 'FLAME_GRAPH', WATERFALL: 'WATERFALL', SPAN_LIST: 'SPAN_LIST' } as const;
type TraceView = (typeof TraceView)[keyof typeof TraceView];
const VIEW_LABEL: Record<TraceView, string> = {
  FLAME_GRAPH: 'Flame graph',
  WATERFALL: 'Waterfall',
  SPAN_LIST: 'Span list',
};

// The span panel opens on Span Info (metadata and tags).
const SpanTab = { ATTRIBUTES: 'ATTRIBUTES', RESOURCE: 'RESOURCE' } as const;
type SpanTab = (typeof SpanTab)[keyof typeof SpanTab];

// A pasted trace ID has no start time, so it is looked up over the past week.
const PASTED_ID_LOOKUP = '1w';

const Selection = { SELECTED: 'SELECTED', NOT_SELECTED: 'NOT_SELECTED' } as const;

export const fmtDuration = (ms: number) =>
  ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : ms >= 1 ? `${ms.toFixed(1)} ms` : `${(ms * 1000).toFixed(0)} µs`;

function colour(slots: Map<string, number>, service: string): string {
  return `var(--series-${(slots.get(service) ?? 8) + 1})`;
}

function SpanBar({
  placed,
  slots,
  selected,
  onSelect,
  top,
}: {
  placed: PlacedSpan;
  slots: Map<string, number>;
  selected: string;
  onSelect: (id: string) => void;
  top: string;
}) {
  const s = placed.span;
  return (
    <Tooltip
      label={`${s.service} · ${s.name} · ${fmtDuration(s.durationMs)}${s.status === SpanStatus.ERROR ? ' · error' : ''}`}
      openDelay={150}
    >
      <button
        type="button"
        className="trace-bar"
        data-selected={selected === s.spanId ? Selection.SELECTED : Selection.NOT_SELECTED}
        data-status={s.status}
        aria-label={`${s.service} ${s.name}, ${fmtDuration(s.durationMs)}`}
        style={{
          left: `${placed.leftPct}%`,
          width: `${placed.widthPct}%`,
          top,
          background: colour(slots, s.service),
        }}
        onClick={() => {
          onSelect(s.spanId);
        }}
      >
        {s.status === SpanStatus.ERROR ? '! ' : ''}
        {s.service} {s.name}
      </button>
    </Tooltip>
  );
}

function FlameGraph({ trace, slots, selected, onSelect }: ViewProps) {
  const placed = flameLayout(trace);
  const rows = Math.max(...placed.map((p) => p.row)) + 1;
  return (
    <div className="trace-canvas" style={{ height: `calc(var(--flame-row) * ${rows})` }}>
      {placed.map((p) => (
        <SpanBar
          key={p.span.spanId}
          placed={p}
          slots={slots}
          selected={selected}
          onSelect={onSelect}
          top={`calc(var(--flame-row) * ${p.row})`}
        />
      ))}
    </div>
  );
}

function Waterfall({ trace, slots, selected, onSelect }: ViewProps) {
  return (
    <div>
      {waterfallLayout(trace).map((p) => (
        <div
          key={p.span.spanId}
          className="waterfall-row"
          data-selected={selected === p.span.spanId ? Selection.SELECTED : Selection.NOT_SELECTED}
          onClick={() => {
            onSelect(p.span.spanId);
          }}
        >
          <div className="waterfall-name" style={{ paddingLeft: `calc(var(--mantine-spacing-sm) * ${p.span.depth})` }}>
            <span className="legend-swatch" style={{ background: colour(slots, p.span.service) }} />
            <Text span size="xs" fw={600}>
              {p.span.service}
            </Text>{' '}
            <Text span size="xs">
              {p.span.name}
            </Text>
          </div>
          <Text size="xs" c="dimmed" className="mono waterfall-duration">
            {fmtDuration(p.span.durationMs)}
          </Text>
          <div className="waterfall-track">
            <SpanBar placed={{ ...p, row: 0 }} slots={slots} selected={selected} onSelect={onSelect} top="0" />
          </div>
        </div>
      ))}
    </div>
  );
}

// The span list groups spans by service, with resource, span count, average duration and execution
// time; groups sort by span count by default, and by any column header.
const SortKey = { SPANS: 'SPANS', AVG: 'AVG', EXEC: 'EXEC' } as const;
type SortKey = (typeof SortKey)[keyof typeof SortKey];

function SpanList({ trace, slots, selected, onSelect }: ViewProps) {
  const url = useUrlState();
  const sort = url.getOneOf('sort', SortKey, SortKey.SPANS);
  const total = Math.max(trace.durationMs, 1);
  const groups = spanGroups(trace).sort((a, b) =>
    sort === SortKey.AVG ? b.avgMs - a.avgMs : sort === SortKey.EXEC ? b.execMs - a.execMs : b.spans - a.spans,
  );
  const header = (key: SortKey, label: string) => (
    <Table.Th
      ta="right"
      className="row-link"
      onClick={() => {
        url.set({ sort: key === SortKey.SPANS ? '' : key });
      }}
    >
      {label}
      {sort === key ? ' ↓' : ''}
    </Table.Th>
  );
  return (
    <Table highlightOnHover verticalSpacing={4} fz="xs">
      <Table.Thead>
        <Table.Tr>
          <Table.Th>Service</Table.Th>
          <Table.Th>Resource</Table.Th>
          {header(SortKey.SPANS, 'Spans')}
          {header(SortKey.AVG, 'Avg duration')}
          {header(SortKey.EXEC, 'Exec time')}
          <Table.Th ta="right">% exec time</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {groups.map((g) => (
          <Table.Tr
            key={`${g.service} ${g.resource}`}
            className="row-link"
            data-selected={g.spanIds.includes(selected) ? Selection.SELECTED : Selection.NOT_SELECTED}
            onClick={() => {
              onSelect(g.spanIds[0] ?? '');
            }}
          >
            <Table.Td>
              <span className="legend-swatch" style={{ background: colour(slots, g.service) }} />
              {g.service}
            </Table.Td>
            <Table.Td>
              {g.errors > 0 ? '! ' : ''}
              {g.resource}
            </Table.Td>
            <Table.Td ta="right" className="mono">
              {g.spans}
            </Table.Td>
            <Table.Td ta="right" className="mono">
              {fmtDuration(g.avgMs)}
            </Table.Td>
            <Table.Td ta="right" className="mono">
              {fmtDuration(g.execMs)}
            </Table.Td>
            <Table.Td ta="right" className="mono">
              {((g.execMs / total) * 100).toFixed(1)}%
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

interface ViewProps {
  trace: Trace;
  slots: Map<string, number>;
  selected: string;
  onSelect: (id: string) => void;
}

const VIEWS: Record<TraceView, (props: ViewProps) => React.JSX.Element> = {
  FLAME_GRAPH: FlameGraph,
  WATERFALL: Waterfall,
  SPAN_LIST: SpanList,
};

function StatusBadge({ status }: { status: SpanStatus }) {
  if (status === SpanStatus.UNSET)
    return (
      <Text span size="xs" c="dimmed">
        unset
      </Text>
    );
  return (
    <Badge size="xs" variant="light" color={status === SpanStatus.ERROR ? 'red' : 'green'}>
      {status === SpanStatus.ERROR ? '! error' : 'ok'}
    </Badge>
  );
}

function AttributeTable({ rows }: { rows: Attribute[] }) {
  if (rows.length === 0)
    return (
      <Text size="xs" c="dimmed">
        None
      </Text>
    );
  return (
    <Table verticalSpacing={2} fz="xs" layout="fixed" className="attr-table">
      <Table.Tbody>
        {[...rows]
          .sort((a, b) => a.key.localeCompare(b.key))
          .map((a) => (
            <Table.Tr key={a.key}>
              <Table.Td c="dimmed" className="mono">
                {a.key}
              </Table.Td>
              <Table.Td className="mono">{a.value}</Table.Td>
            </Table.Tr>
          ))}
      </Table.Tbody>
    </Table>
  );
}

function SpanPanel({
  trace,
  span,
  tab,
  onTab,
}: {
  trace: Trace;
  span: Span;
  tab: SpanTab;
  onTab: (t: SpanTab) => void;
}) {
  return (
    <div className="panel">
      <div className="panel-title">Span</div>
      <div className="panel-body">
        <Text size="sm" fw={600}>
          {span.name}
        </Text>
        <Group gap={6} mt={4} mb="sm">
          <Anchor component={Link} to={`/apm/services/${encodeURIComponent(span.service)}`} size="xs">
            {span.service}
          </Anchor>
          <Badge size="xs" variant="outline" color="gray">
            {span.kind || 'unspecified'}
          </Badge>
          <StatusBadge status={span.status} />
        </Group>
        <Table verticalSpacing={2} fz="xs">
          <Table.Tbody>
            <Table.Tr>
              <Table.Td c="dimmed">Duration</Table.Td>
              <Table.Td className="mono">{fmtDuration(span.durationMs)}</Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Td c="dimmed">Starts at</Table.Td>
              <Table.Td className="mono">+{fmtDuration(span.startMs - trace.startMs)}</Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Td c="dimmed">Span ID</Table.Td>
              <Table.Td className="mono">{span.spanId}</Table.Td>
            </Table.Tr>
            {span.statusMessage !== '' && (
              <Table.Tr>
                <Table.Td c="dimmed">Status message</Table.Td>
                <Table.Td>{span.statusMessage}</Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
        <Tabs
          value={tab}
          onChange={(v) => {
            onTab(v === SpanTab.RESOURCE ? SpanTab.RESOURCE : SpanTab.ATTRIBUTES);
          }}
          mt="md"
        >
          <Tabs.List>
            <Tabs.Tab value={SpanTab.ATTRIBUTES}>Attributes ({span.attributes.length})</Tabs.Tab>
            <Tabs.Tab value={SpanTab.RESOURCE}>Resource ({span.resource.length})</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value={SpanTab.ATTRIBUTES} pt="xs">
            <AttributeTable rows={span.attributes} />
          </Tabs.Panel>
          <Tabs.Panel value={SpanTab.RESOURCE} pt="xs">
            <AttributeTable rows={span.resource} />
          </Tabs.Panel>
        </Tabs>
      </div>
    </div>
  );
}

export function TracePage({ client, config }: { client: GrafanaClient; config: AppConfig }) {
  const { traceId = '' } = useParams();
  const url = useUrlState();
  const at = url.get('at', '');
  const view = url.getOneOf('view', TraceView, TraceView.FLAME_GRAPH);
  const tab = url.getOneOf('tab', SpanTab, SpanTab.ATTRIBUTES);
  const query = useQuery({
    queryKey: ['trace', config.dataSources.traces, traceId, at],
    // React Query does not accept undefined as data, so a missing trace is null.
    queryFn: async () =>
      (await loadTrace(
        client,
        config.dataSources.traces,
        traceLookupWindow(at === '' ? undefined : Number(at), windowEndingNow(PASTED_ID_LOOKUP)),
        traceId,
      )) ?? null,
  });
  const trace = query.data ?? undefined;
  const slots = trace ? serviceSlots(trace) : new Map<string, number>();
  const selectedId = url.get('span', trace?.spans[0]?.spanId ?? '');
  const selected = trace?.spans.find((s) => s.spanId === selectedId) ?? trace?.spans[0];
  const errors = trace?.spans.filter((s) => s.status === SpanStatus.ERROR).length ?? 0;
  const View = VIEWS[view];

  return (
    <>
      <PageHeader
        title={trace ? `${trace.rootService} ${trace.rootName}` : 'Trace'}
        crumbs={[
          { label: 'APM', to: '/apm/catalog' },
          ...(trace
            ? [{ label: trace.rootService, to: `/apm/services/${encodeURIComponent(trace.rootService)}` }]
            : []),
        ]}
        meta={
          trace && (
            <Group gap={6}>
              <Badge variant="light">{fmtDuration(trace.durationMs)}</Badge>
              {errors > 0 && (
                <Badge variant="light" color="red">
                  ! {errors} {errors === 1 ? 'error' : 'errors'}
                </Badge>
              )}
              {trace.completeness === Completeness.PARTIAL && (
                <Badge variant="light" color="orange">
                  partial trace
                </Badge>
              )}
            </Group>
          )
        }
        controls={
          trace && (
            <Text size="xs" c="dimmed" className="mono">
              {trace.traceId} · {new Date(trace.startMs).toLocaleString()}
            </Text>
          )
        }
      />
      <div className="page-body">
        {query.isLoading && <Loader size="sm" />}
        {query.isError && <Text c="red">Could not load the trace: {String(query.error)}</Text>}
        {query.isSuccess && query.data === null && (
          <div className="panel panel-padded">
            <Text fw={600}>No trace with ID {traceId}</Text>
            <Text size="sm" c="dimmed">
              Tempo has no trace with this ID in the past week: it may be older, past retention, or not sampled. Trace
              IDs are 32 hexadecimal characters.
            </Text>
          </div>
        )}
        {trace && selected && (
          <div className="trace-layout">
            <div className="panel">
              <div className="panel-compact">
                <Group justify="space-between" wrap="wrap" gap="xs">
                  <Group gap="md" wrap="wrap">
                    {serviceBreakdown(trace).map((b) => (
                      <Text key={b.service} size="xs">
                        <span className="legend-swatch" style={{ background: colour(slots, b.service) }} />
                        {b.service}{' '}
                        <Text span c="dimmed" size="xs" className="mono">
                          {((b.selfMs / Math.max(trace.durationMs, 1)) * 100).toFixed(0)}%
                        </Text>
                      </Text>
                    ))}
                  </Group>
                  <SegmentedControl
                    size="xs"
                    value={view}
                    onChange={(v) => {
                      url.set({ view: v === TraceView.FLAME_GRAPH ? '' : v });
                    }}
                    data={Object.values(TraceView).map((v) => ({ value: v, label: VIEW_LABEL[v] }))}
                  />
                </Group>
              </div>
              <div className="panel-body">
                <View
                  trace={trace}
                  slots={slots}
                  selected={selected.spanId}
                  onSelect={(id) => {
                    url.set({ span: id });
                  }}
                />
              </div>
            </div>
            <SpanPanel
              trace={trace}
              span={selected}
              tab={tab}
              onTab={(t) => {
                url.set({ tab: t === SpanTab.ATTRIBUTES ? '' : t });
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}
