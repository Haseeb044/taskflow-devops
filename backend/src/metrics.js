import client from 'prom-client';

/**
 * Dedicated registry with default Node.js/process metrics plus explicit HTTP
 * request counters and latency histograms. Names are prefixed to avoid
 * collisions with other workloads scraped by the same Prometheus.
 */
export function createMetrics() {
  const registry = new client.Registry();

  client.collectDefaultMetrics({
    register: registry,
    prefix: 'taskflow_',
  });

  const httpRequestsTotal = new client.Counter({
    name: 'taskflow_http_requests_total',
    help: 'Total number of HTTP requests handled by the TaskFlow backend.',
    labelNames: ['method', 'route', 'status_code'],
    registers: [registry],
  });

  const httpRequestDurationSeconds = new client.Histogram({
    name: 'taskflow_http_request_duration_seconds',
    help: 'HTTP request duration in seconds for the TaskFlow backend.',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry],
  });

  return { registry, httpRequestsTotal, httpRequestDurationSeconds };
}
