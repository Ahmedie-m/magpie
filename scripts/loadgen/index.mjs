#!/usr/bin/env node
// Realistic OpenTelemetry traffic for end-to-end tests: several services calling each other, with
// versions, an environment, errors, latency spread, and logs that carry trace context.
// Usage: OTLP_ENDPOINT=http://localhost:4318 DURATION_S=180 RPS=20 node index.mjs
import { context, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs';
import { BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace';

const ENDPOINT = process.env.OTLP_ENDPOINT ?? 'http://localhost:4318';
const DURATION_S = Number(process.env.DURATION_S ?? 180);
const RPS = Number(process.env.RPS ?? 20);
const ENVIRONMENT = process.env.ENVIRONMENT ?? 'e2e';

// Topology: entry routes on api-gateway fan out to downstream services.
const SERVICES = {
  'api-gateway': { version: 'v2.14.0', p50: 12 },
  auth: { version: 'v1.8.3', p50: 6 },
  catalog: { version: 'v3.2.0', p50: 15 },
  checkout: { version: 'v5.0.1', p50: 90, errorRate: 0.04 },
  payments: { version: 'v4.11.0', p50: 160, errorRate: 0.06 },
  inventory: { version: 'v1.4.7', p50: 20 },
};

const ROUTES = [
  { weight: 5, service: 'api-gateway', name: 'GET /api/products', calls: [['catalog', 'GET /products']] },
  { weight: 2, service: 'api-gateway', name: 'POST /api/login', calls: [['auth', 'POST /token']] },
  {
    weight: 2,
    service: 'api-gateway',
    name: 'POST /api/checkout',
    calls: [
      ['auth', 'POST /token'],
      ['checkout', 'POST /checkout', [
        ['inventory', 'GET /stock/{sku}'],
        ['payments', 'POST /payments'],
      ]],
    ],
  },
  { weight: 1, service: 'api-gateway', name: 'GET /api/orders/{id}', calls: [['checkout', 'GET /checkout/{id}']] },
];

const providers = Object.fromEntries(
  Object.entries(SERVICES).map(([name, svc]) => {
    const resource = resourceFromAttributes({
      'service.name': name,
      'service.version': svc.version,
      'deployment.environment.name': ENVIRONMENT,
    });
    const tracerProvider = new TracerProvider({
      resource,
      spanProcessors: [new BatchSpanProcessor({ exporter: new OTLPTraceExporter({ url: `${ENDPOINT}/v1/traces` }) })],
    });
    const loggerProvider = new LoggerProvider({
      resource,
      processors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter({ url: `${ENDPOINT}/v1/logs` }) })],
    });
    return [name, { tracer: tracerProvider.getTracer('magpie-loadgen'), logger: loggerProvider.getLogger('magpie-loadgen'), tracerProvider, loggerProvider }];
  }),
);

/** Log-normal-ish latency around p50, with a long tail. */
function latencyMs(p50) {
  const u = Math.random();
  return p50 * Math.exp(0.6 * Math.sqrt(-2 * Math.log(u || 1e-9)) * Math.cos(2 * Math.PI * Math.random()));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Server span in `service`, then client spans to each downstream call, recursively. */
async function serve(service, name, calls, parentCtx) {
  const { tracer, logger } = providers[service];
  const svc = SERVICES[service];
  const span = tracer.startSpan(name, { kind: SpanKind.SERVER, attributes: { 'http.request.method': name.split(' ')[0] } }, parentCtx);
  const ctx = trace.setSpan(parentCtx, span);
  const failed = Math.random() < (svc.errorRate ?? 0.002);
  try {
    await sleep(latencyMs(svc.p50) * 0.3);
    for (const [target, targetName, nested = []] of calls) {
      const client = tracer.startSpan(`${targetName.split(' ')[0]} ${target}`, { kind: SpanKind.CLIENT, attributes: { 'peer.service': target } }, ctx);
      await serve(target, targetName, nested, trace.setSpan(ctx, client));
      client.end();
    }
    await sleep(latencyMs(svc.p50) * 0.7);
    logger.emit({
      context: ctx,
      severityText: failed ? 'ERROR' : 'INFO',
      body: failed ? `${name} failed: upstream timeout` : `${name} completed`,
      attributes: { 'http.route': name.split(' ')[1] ?? name },
    });
    if (failed) {
      span.setStatus({ code: SpanStatusCode.ERROR, message: 'upstream timeout' });
      span.setAttribute('http.response.status_code', 500);
    } else {
      span.setAttribute('http.response.status_code', 200);
    }
  } finally {
    span.end();
  }
}

function pickRoute() {
  const total = ROUTES.reduce((s, r) => s + r.weight, 0);
  let x = Math.random() * total;
  for (const r of ROUTES) if ((x -= r.weight) < 0) return r;
  return ROUTES[0];
}

const end = Date.now() + DURATION_S * 1000;
let sent = 0;
console.log(`Sending ~${RPS} req/s for ${DURATION_S}s to ${ENDPOINT} (environment ${ENVIRONMENT})`);
while (Date.now() < end) {
  const route = pickRoute();
  void serve(route.service, route.name, route.calls, context.active());
  sent++;
  await sleep(1000 / RPS);
}
await sleep(3000);
await Promise.all(Object.values(providers).flatMap((p) => [p.tracerProvider.shutdown(), p.loggerProvider.shutdown()]));
console.log(`Done: ${sent} requests.`);
