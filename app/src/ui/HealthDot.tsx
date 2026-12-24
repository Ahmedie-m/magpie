import { Group, Text } from '@mantine/core';
import { HealthState } from '../contracts';

export const HEALTH_LABEL: Record<HealthState, string> = {
  [HealthState.OK]: 'OK',
  [HealthState.WARNING]: 'Warning',
  [HealthState.CRITICAL]: 'Critical',
  [HealthState.NO_DATA]: 'No data',
};

export function HealthDot({ state }: { state: HealthState }) {
  return (
    <Group gap={0} wrap="nowrap">
      <span className={`health-dot health-${state}`} aria-hidden="true" />
      <Text size="sm">{HEALTH_LABEL[state]}</Text>
    </Group>
  );
}
