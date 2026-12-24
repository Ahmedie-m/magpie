import { Tooltip } from '@mantine/core';
import {
  IconApi,
  IconBrowser,
  IconDatabase,
  IconHelp,
  IconListDetails,
  IconRefresh,
  IconStack2,
  IconWorldWww,
} from '@tabler/icons-react';
import { ServiceType } from '../contracts';

const ICON = {
  [ServiceType.WEB]: IconWorldWww,
  [ServiceType.RPC]: IconApi,
  [ServiceType.DATABASE]: IconDatabase,
  [ServiceType.QUEUE]: IconListDetails,
  [ServiceType.CACHE]: IconStack2,
  [ServiceType.WORKER]: IconRefresh,
  [ServiceType.FRONTEND]: IconBrowser,
} as const;

const LABEL: Record<ServiceType, string> = {
  WEB: 'Web',
  RPC: 'RPC',
  DATABASE: 'Database',
  QUEUE: 'Queue',
  CACHE: 'Cache',
  WORKER: 'Worker',
  FRONTEND: 'Frontend',
};

export function ServiceTypeIcon({ type }: { type: ServiceType | undefined }) {
  const Icon = type === undefined ? IconHelp : ICON[type];
  return (
    <Tooltip label={type === undefined ? 'Type not declared in catalog.json' : LABEL[type]} withArrow>
      <span style={{ display: 'inline-flex', color: 'var(--mantine-color-dimmed)' }}>
        <Icon size={16} stroke={1.6} />
      </span>
    </Tooltip>
  );
}
