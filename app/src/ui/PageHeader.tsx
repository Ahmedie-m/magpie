import { Anchor, Breadcrumbs, Group, Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface Crumb {
  label: string;
  to: string;
}

/** Sticky page header: breadcrumbs and title on the left, page controls (time, environment) on the right. */
export function PageHeader({
  title,
  crumbs = [],
  meta,
  controls,
}: {
  title: ReactNode;
  crumbs?: Crumb[];
  meta?: ReactNode;
  controls?: ReactNode;
}) {
  return (
    <div className="page-head">
      <Group justify="space-between" wrap="nowrap" align="center">
        <Stack gap={2}>
          {crumbs.length > 0 && (
            <Breadcrumbs separator="/" separatorMargin={4}>
              {crumbs.map((c) => (
                <Anchor key={c.to} component={Link} to={c.to} size="xs" c="dimmed">
                  {c.label}
                </Anchor>
              ))}
            </Breadcrumbs>
          )}
          <Group gap="sm" align="center">
            <Title order={1}>{title}</Title>
            {meta}
          </Group>
        </Stack>
        <Group gap="xs" wrap="nowrap">
          {controls}
        </Group>
      </Group>
    </div>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return (
    <Text size="sm" c="dimmed">
      {children}
    </Text>
  );
}
