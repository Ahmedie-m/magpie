import { Group, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { Sparkline } from './charts';

/** KPI tile: label, big value, optional detail line and trend. */
export function StatTile({
  label,
  value,
  detail,
  trend,
  color = 'inherit',
}: {
  label: string;
  value: string;
  detail?: ReactNode;
  trend?: number[];
  color?: string;
}) {
  return (
    <div className="panel stat-tile">
      <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
        {label}
      </Text>
      <Group justify="space-between" align="flex-end" wrap="nowrap" gap="xs">
        <div>
          <Text fz={22} fw={600} className="mono" c={color} lh={1.2}>
            {value}
          </Text>
          {detail !== undefined && (
            <Text size="xs" c="dimmed">
              {detail}
            </Text>
          )}
        </div>
        {trend && <Sparkline data={trend} />}
      </Group>
    </div>
  );
}
