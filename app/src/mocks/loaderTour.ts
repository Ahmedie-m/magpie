// The one walk through the app's Grafana data loaders. The fixture recorder runs it to
// save responses, and the fixture check runs it again to find queries the recorded fixtures do not answer.
// loaderTour.test.ts fails when a core loader is not called here, so a new loader cannot ship without fixtures.
import type { DataSourceUids, TimeWindow } from '../contracts';
import { detectProfile } from '../core/capabilities';
import { loadCatalog } from '../core/catalog';
import { loadDependencies } from '../core/dependencies';
import type { GrafanaClient } from '../core/grafanaClient';
import { loadService } from '../core/service';
import { loadRecentTraces, loadTrace } from '../core/trace';

export async function loaderTour(
  client: GrafanaClient,
  uids: Pick<DataSourceUids, 'metrics' | 'traces'>,
  window: TimeWindow,
  environment: string,
): Promise<number> {
  const metricsUid = uids.metrics;
  const traceIds = new Set<string>();
  const profile = await detectProfile(client, metricsUid, window);
  const services = await loadCatalog(client, metricsUid, window, environment, profile);
  for (const s of services) {
    await loadService(client, metricsUid, window, s.identity.service, environment, profile);
    await loadDependencies(client, metricsUid, window, s.identity.service);
    for (const t of await loadRecentTraces(client, uids.traces, window, s.identity.service)) traceIds.add(t.traceId);
  }
  // Every listed trace opens in the demo, so each one is loaded once.
  for (const id of traceIds) await loadTrace(client, uids.traces, window, id);
  return services.length;
}
