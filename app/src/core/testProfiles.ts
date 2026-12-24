// Test helpers: detected profiles for each metrics source. Imported by tests only.
import type { MetricsProfile } from '../contracts';
import { profileFromNames } from './capabilities';

export const TEMPO_NATIVE: MetricsProfile = profileFromNames([
  'traces_spanmetrics_calls_total',
  'traces_spanmetrics_latency',
  'traces_service_graph_request_total',
]);
