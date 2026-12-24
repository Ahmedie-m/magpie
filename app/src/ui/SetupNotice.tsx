// Explains what to configure when a data source lacks what a page needs.
import { Alert, Code, Text } from '@mantine/core';
import { IconInfoCircle } from '@tabler/icons-react';
import type { ReactNode } from 'react';

export function SetupNotice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Alert variant="light" color="gray" icon={<IconInfoCircle size={16} />} title={title} m="md">
      <Text size="sm">{children}</Text>
    </Alert>
  );
}

export function NoSpanMetrics() {
  return (
    <SetupNotice title="No span metrics found">
      Magpie looks for request, error and latency metrics made from traces. Turn on Tempo's <Code>span-metrics</Code>{' '}
      processor (metrics-generator), or the OpenTelemetry Collector's <Code>spanmetrics</Code> connector, and send them
      to the Prometheus data source in Magpie's config.
    </SetupNotice>
  );
}

export function NoServiceGraph() {
  return (
    <SetupNotice title="No service graph metrics found">
      Dependencies come from Tempo's <Code>service-graphs</Code> processor (metrics-generator). Turn it on and send its
      metrics to the same Prometheus data source.
    </SetupNotice>
  );
}
