import type { BaseTransportOptions, SamplingContext } from '@sentry/core';
import type { SentrySpan } from '@sentry/core';
import * as Sentry from '@sentry/nextjs';
import type { BrowserOptions } from '@sentry/nextjs';
import type { Logger } from 'pino';

import { API_SENTRY_TUNNEL_PATH, FAKE_SENTRY_DSN } from '@common/constants/routes.mjs';
import {
  getAssetPrefix,
  getDeploymentType,
  getPathsBackendUrl,
  getSentryRelease,
  getSentryReplaysSampleRate,
  getSentryTraceSampleRate,
  getSpotlightUrl,
  getWatchBackendUrl,
} from '@common/env/runtime';
import { envToBool } from '@common/env/utils';
import { getLogger } from '@common/logging/logger';

import { API_PROXY_PATH } from '@/constants/routes';
import { initSentryCommon } from './common-init';

function makeNullTransport(_options: BaseTransportOptions) {
  return Sentry.createTransport(
    {
      recordDroppedEvent: () => {},
    },
    (_req) => {
      return Promise.resolve({});
    }
  );
}

const isStaticUrl = (url: string) => {
  if (url.startsWith('/static/')) return true;
  if (url.startsWith('/_next/')) return true;
  const assetPrefix = getAssetPrefix();
  if (assetPrefix) {
    if (url.startsWith(assetPrefix)) return true;
  }
  return false;
};

let logger: Logger | undefined;

function shouldTraceRequest(url: string) {
  const spotlightUrl = getSpotlightUrl();
  const otelDebug = envToBool(process.env.OTEL_DEBUG, false);

  if (url === spotlightUrl || url === API_PROXY_PATH || url == API_SENTRY_TUNNEL_PATH) {
    return false;
  }
  let decision = true;
  if (isStaticUrl(url)) {
    decision = false;
  }
  if (otelDebug && logger) {
    logger.info({ url, decision }, 'shouldCreateSpanForRequest');
  }
  return decision;
}

export function initSentryBrowser() {
  const otelDebug = envToBool(process.env.OTEL_DEBUG, false);
  const spotlightUrl = getSpotlightUrl();

  logger = getLogger('sentry');

  const noPropagationPaths = [API_PROXY_PATH, API_SENTRY_TUNNEL_PATH]
    .map((p) => p.replace(/(^\/)/, ''))
    .join('|');

  const localTraceProp = new RegExp(`^/(?!${noPropagationPaths}).*`);

  const tracePropagationTargets: BrowserOptions['tracePropagationTargets'] = [localTraceProp];
  if (getWatchBackendUrl()) {
    tracePropagationTargets.push(getWatchBackendUrl());
  }
  if (getPathsBackendUrl()) {
    tracePropagationTargets.push(getPathsBackendUrl());
  }
  const envDsn = process.env.SENTRY_DSN;
  const dsn = envDsn || (spotlightUrl ? FAKE_SENTRY_DSN : undefined);
  const config: BrowserOptions = {
    environment: getDeploymentType(),
    release: getSentryRelease(),
    dsn,
    tunnel: API_SENTRY_TUNNEL_PATH,
    dataCollection: {
      userInfo: true,
    },
    enabled: !!(envDsn || spotlightUrl),
    maxValueLength: !envDsn && spotlightUrl ? 10000 : undefined,
    ignoreErrors: ['NEXT_NOT_FOUND', 'Failed to find Server Action'],
    parentSpanIsAlwaysRootSpan: false,
    tracesSampler(ctx: SamplingContext) {
      if (otelDebug) {
        logger?.debug({ ctx }, 'tracesSampler');
      }
      if (ctx.parentSampled !== undefined) return ctx.parentSampled;
      return getSentryTraceSampleRate();
    },
    tracePropagationTargets,
    propagateTraceparent: true,
    // Setting this option to true will print useful information to the console while you're setting up Sentry.
    debug: envToBool(process.env.SENTRY_DEBUG, false),
    replaysOnErrorSampleRate: 1.0,
    replaysSessionSampleRate: getSentryReplaysSampleRate(),
    transport: envDsn ? undefined : makeNullTransport,
    integrations(integrations) {
      integrations = integrations.filter(
        (integration) =>
          ![
            Sentry.browserTracingIntegration.name,
            Sentry.breadcrumbsIntegration.name,
            Sentry.replayIntegration.name,
            Sentry.fetchTracingIntegration.name,
          ].includes(integration.name)
      );
      integrations.push(Sentry.breadcrumbsIntegration());
      integrations.push(
        Sentry.browserTracingIntegration({
          idleTimeout: 5000,
          shouldCreateSpanForRequest: shouldTraceRequest,
          ignoreResourceSpans: spotlightUrl
            ? ['resource.script', 'resource.css', 'resource.img', 'resource.other']
            : undefined,
        })
      );
      integrations.push(
        Sentry.fetchTracingIntegration({
          shouldCreateSpanForRequest: shouldTraceRequest,
        })
      );
      if (!spotlightUrl) {
        const replay = Sentry.replayIntegration({
          maskAllText: false,
          maskAllInputs: false,
          blockAllMedia: true,
          useCompression: true,
        });
        integrations.push(replay);
      }
      if (process.env.DEPLOYMENT_TYPE !== 'production') {
        integrations.push(
          Sentry.feedbackIntegration({
            autoInject: false,
          })
        );
      }
      if (spotlightUrl) {
        console.log(`🔦 Initializing Spotlight; tunneling events to ${spotlightUrl}`);
        if (!envDsn) {
          integrations.push(
            Sentry.spotlightBrowserIntegration({ sidecarUrl: API_SENTRY_TUNNEL_PATH })
          );
        }
      }
      return integrations;
    },
  };
  const client = Sentry.init(config);
  if (!client) return;
  if (otelDebug) {
    const logSpanEvent = (span: SentrySpan, event: 'Start' | 'End') => {
      const ctx = span.spanContext();
      // @ts-expect-error access private
      const { _name } = span;
      const recording = span.isRecording() ? ' recording' : ' non-recording';
      logger?.info(
        span,
        `${event}${event === 'Start' ? recording : ''} span: ${ctx.traceId}:${ctx.spanId} ${_name}`
      );
    };
    client?.on('spanStart', (span) => {
      // @ts-expect-error access private
      logSpanEvent(span, 'Start');
    });
    client?.on('spanEnd', (span) => {
      // @ts-expect-error access private
      logSpanEvent(span, 'End');
    });
  }
  initSentryCommon(client);
}
