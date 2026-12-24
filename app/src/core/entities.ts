// catalog.json parsing. Invalid entries are reported and skipped, never thrown.
import { ServiceType, Tier, type EntityCatalog, type EntityDefinition } from '../contracts';
import { request } from './net';

const TYPES: readonly string[] = Object.values(ServiceType);
const TIERS: readonly string[] = Object.values(Tier);
const TEXT_FIELDS = ['team', 'description', 'repository', 'runbook', 'onCall'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseEntities(raw: unknown): EntityCatalog {
  const problems: string[] = [];
  const list = isRecord(raw) ? raw['entities'] : undefined;
  if (!Array.isArray(list)) return { entities: [], problems: ['catalog.json: "entities" must be an array'] };

  const entities: EntityDefinition[] = [];
  list.forEach((item: unknown, i) => {
    if (!isRecord(item) || typeof item['service'] !== 'string' || item['service'] === '') {
      problems.push(`catalog.json entry ${i}: "service" must be a non-empty string`);
      return;
    }
    const entity: EntityDefinition = { service: item['service'] };
    const type = item['type'];
    if (type !== undefined) {
      if (typeof type === 'string' && TYPES.includes(type)) entity.type = type as ServiceType;
      else problems.push(`catalog.json ${entity.service}: unknown type ${JSON.stringify(type)}`);
    }
    const tier = item['tier'];
    if (tier !== undefined) {
      if (typeof tier === 'string' && TIERS.includes(tier)) entity.tier = tier as Tier;
      else problems.push(`catalog.json ${entity.service}: unknown tier ${JSON.stringify(tier)}`);
    }
    for (const field of TEXT_FIELDS) {
      const value = item[field];
      if (typeof value === 'string') entity[field] = value;
    }
    entities.push(entity);
  });
  return { entities, problems };
}

/** Fetch catalog.json; a missing file means no ownership data, not an error. */
export async function loadEntities(url: string): Promise<EntityCatalog> {
  const response = await request(url);
  if (response.status === 404) return { entities: [], problems: [] };
  if (!response.ok) return { entities: [], problems: [`catalog.json: HTTP ${response.status}`] };
  return parseEntities(await response.json());
}
