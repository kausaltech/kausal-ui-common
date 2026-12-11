import { DiagConsoleLogger, DiagLogLevel, diag } from '@opentelemetry/api';
import type { Integration } from '@sentry/core';
import type { NodeClient } from '@sentry/node';

import { printRuntimeConfig } from '@common/env';
import { envToBool } from '@common/env/utils';
import { getLogger } from '@common/logging';
import { initNodeRootLogger } from '@common/logging/node';
import { getSpotlightViewUrl, initSentry } from '@common/sentry/server-init';

function _initDebugLogging() {
  diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.ALL);
}

export function initNodeLogging() {
  initNodeRootLogger();
}

export async function initTelemetry(_sentryClient: NodeClient) {
  // OTEL disabled for now
  /*
  const otelDebug = envToBool(process.env.OTEL_DEBUG, false);
  const otelDebugLogging = envToBool(process.env.OTEL_DEBUG_LOGGING, false);
  if (otelDebugLogging) {
    initDebugLogging();
  }
  const traceSampler = otelDebug ? new DebugSampler(sentryClient) : new SentrySampler(sentryClient);
  const propagator = otelDebug ? new DebugPropagator() : new SentryPropagator();
  const processorOpts = {
    timeout: sentryClient.getOptions().maxSpanWaitDuration,
  };
  const spanProcessors: SpanProcessor[] = [];
  spanProcessors.push(new GeneralSpanProcessor());
  if (otelDebug) {
    spanProcessors.push(new DebugSentrySpanProcessor(processorOpts));
  } else {
    const sentrySpanProcessor = new SentrySpanProcessor(processorOpts);
    spanProcessors.push(sentrySpanProcessor);
  }
  const provider = new NodeTracerProvider({
    // Ensure the correct subset of traces is sent to Sentry
    // This also ensures trace propagation works as expected
    sampler: traceSampler,
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: getProjectId(),
      [ATTR_SERVICE_VERSION]: getBuildId(),
    }),
    spanProcessors,
  });
  const contextManager = new Sentry.SentryContextManager();
  provider.register({
    // Ensure trace propagation works
    // This relies on the SentrySampler for correct propagation
    propagator,
    // Ensure context & request isolation are correctly managed
    contextManager,
  });
  const httpOptions = getHttpInstrumentationOptions();
  const httpInstrumentation = new HttpInstrumentation(httpOptions);
  registerInstrumentations({
    instrumentations: [httpInstrumentation],
  });
  Sentry.validateOpenTelemetrySetup();
  // This is a hack to force the http module to be instrumented
  require('http');
  */
}

export async function initMetrics() {
  /*
  const metricsPort = process.env.METRICS_PORT ? Number(process.env.METRICS_PORT) : 9464;

  //const exporter = new PrometheusExporter({
  //  port: metricsPort,
  //});
  const detectedResources = detectResourcesSync({
    detectors: [envDetector, processDetector, hostDetector],
  });

  const customResources = new Resource({
    [ATTR_SERVICE_NAME]: getProjectId(),
    [ATTR_SERVICE_VERSION]: getBuildId(),
  });

  const resources = detectedResources.merge(customResources);

  const meterProvider = new MeterProvider({
    //readers: [exporter],
    resource: resources,
  });
  const hostMetrics = new HostMetrics({
      name: process.env.SENTRY_PROJECT!,
      meterProvider,
  });
  registerInstrumentations({
    meterProvider,
    instrumentations: [],
  });

  console.log(`Prometheus metrics served at :${metricsPort}`);
  */
}

export async function initAll(productName: string) {
  printRuntimeConfig(productName);
  const spotlightUrl = getSpotlightViewUrl();
  let nodeProfilingIntegration: Integration | undefined;
  if (envToBool(process.env.SENTRY_PROFILING, false)) {
    nodeProfilingIntegration = (await import('@sentry/profiling-node')).nodeProfilingIntegration();
  }
  initNodeLogging();
  const logger = getLogger('init');
  const sentryClient = await initSentry(nodeProfilingIntegration);
  if (spotlightUrl && sentryClient) {
    logger.info(
      { release: sentryClient.getOptions().release },
      `🔦 Sentry Spotlight enabled at: ${spotlightUrl}`
    );
  }
  await initTelemetry(sentryClient as NodeClient);
}
