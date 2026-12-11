/* istanbul ignore file */
import type { ExportResult } from '@opentelemetry/core';
import { type ReadableSpan, type SpanExporter } from '@opentelemetry/sdk-trace';

import { initEdgeRootLogger } from '@common/logging/edge';
import { initSentry } from '@common/sentry/server-init';

class _NullSpanExporter implements SpanExporter {
  export(_spans: ReadableSpan[], _resultCallback: (result: ExportResult) => void): void {
    return;
  }

  shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

export function initEdgeLogging() {
  initEdgeRootLogger();
}

export async function initTelemetry() {}

export async function initAll(_productName: string) {
  initEdgeLogging();
  const _sentryClient = await initSentry();
  await initTelemetry();
}
