// Runtime config parsing. Validates config.json instead of trusting it.
import { BackendMode, type AppConfig } from '../contracts';

const MODES: readonly string[] = Object.values(BackendMode);

function str(obj: Record<string, unknown>, key: string): string {
  const value = obj[key];
  if (typeof value !== 'string' || value.length === 0)
    throw new Error(`config.json: "${key}" must be a non-empty string`);
  return value;
}

function record(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`config.json: "${name}" must be an object`);
  }
  return value as Record<string, unknown>;
}

export function parseConfig(raw: unknown): AppConfig {
  const root = record(raw, 'root');
  const mode = str(root, 'backendMode');
  if (!MODES.includes(mode)) throw new Error(`config.json: "backendMode" must be one of ${MODES.join(', ')}`);
  const ds = record(root['dataSources'], 'dataSources');
  const brandingRaw = root['branding'] === undefined ? {} : record(root['branding'], 'branding');
  const productName = typeof brandingRaw['productName'] === 'string' ? brandingRaw['productName'] : 'Magpie';
  const logoUrl = brandingRaw['logoUrl'];
  return {
    branding: typeof logoUrl === 'string' ? { productName, logoUrl } : { productName },
    backendMode: mode as BackendMode,
    grafanaBaseUrl: typeof root['grafanaBaseUrl'] === 'string' ? root['grafanaBaseUrl'] : '',
    environment: str(root, 'environment'),
    dataSources: {
      metrics: str(ds, 'metrics'),
      logs: str(ds, 'logs'),
      traces: str(ds, 'traces'),
      profiles: str(ds, 'profiles'),
    },
  };
}
