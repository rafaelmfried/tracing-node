// Setup do OpenTelemetry. Equivalente a internal/infra/observability/tracing.go
// na versão Go: exporta spans via OTLP/HTTP para o Tempo, com BatchSpanProcessor.
//
// Importante: este módulo deve ser inicializado ANTES de qualquer outro que use
// instrumentação automática (pg, fastify, http). Ver src/server.ts.

import { diag, DiagConsoleLogger, DiagLogLevel } from '@opentelemetry/api';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';

let sdk: NodeSDK | undefined;

export function initTracer(): void {
  if (sdk) return;

  if (process.env.OTEL_DEBUG === 'true') {
    diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.INFO);
  }

  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? 'http://localhost:4318';
  const serviceName = process.env.OTEL_SERVICE_NAME ?? 'tracing-node';

  // OTLPTraceExporter aceita o endpoint base e anexa /v1/traces automaticamente
  // se a env var OTEL_EXPORTER_OTLP_TRACES_ENDPOINT não estiver setada.
  const exporter = new OTLPTraceExporter({
    url: endpoint.replace(/\/$/, '') + '/v1/traces',
  });

  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: serviceName,
    }),
    spanProcessors: [
      new BatchSpanProcessor(exporter, {
        scheduledDelayMillis: 2000,
        maxExportBatchSize: 64,
      }),
    ],
    instrumentations: [
      getNodeAutoInstrumentations({
        // desabilita ruído que não é relevante para a aula
        '@opentelemetry/instrumentation-fs': { enabled: false },
        '@opentelemetry/instrumentation-net': { enabled: false },
        '@opentelemetry/instrumentation-dns': { enabled: false },
      }),
    ],
  });

  sdk.start();
  console.log(`otel: exporting traces to ${endpoint} (service=${serviceName})`);
}

export async function shutdownTracer(): Promise<void> {
  if (!sdk) return;
  try {
    await sdk.shutdown();
  } catch (err) {
    console.error('otel shutdown error:', err);
  }
}
