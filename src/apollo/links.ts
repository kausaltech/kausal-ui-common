/* istanbul ignore file */
import { ApolloLink, ServerError } from '@apollo/client';
import { loadDevMessages, loadErrorMessages } from '@apollo/client/dev';
import { ErrorLink } from '@apollo/client/link/error';
import { RetryLink } from '@apollo/client/link/retry';
import * as otelApi from '@opentelemetry/api';
import { ATTR_URL_FULL } from '@opentelemetry/semantic-conventions';
import { SPAN_STATUS_ERROR, SPAN_STATUS_OK } from '@sentry/core';
import type { StartSpanOptions } from '@sentry/core';
import * as Sentry from '@sentry/nextjs';
import { Kind, type OperationDefinitionNode } from 'graphql';
import type { Bindings } from 'pino';
import { tap } from 'rxjs';

import { isLocalDev, isProductionDeployment, isServer } from '@common/env';
import { generateCorrelationID, getLogger } from '@common/logging';
import { logApolloError } from '@common/logging/apollo';

import type { DefaultApolloContext } from '.';

if (isLocalDev) {
  // Adds messages only in a dev environment
  loadDevMessages();
  loadErrorMessages();
}

const logErrorLink = new ErrorLink(({ error, operation, forward }) => {
  logApolloError(error, { operation });
  return forward(operation);
});

const logOperation = new ApolloLink((operation, forward: ApolloLink.ForwardFunction) => {
  const { setContext, operationName, getContext } = operation;
  const queryId = generateCorrelationID();
  const ctx = getContext() as DefaultApolloContext;

  const logBindings: Bindings = {
    'graphql.operation.name': operationName,
    'graphql.operation.id': queryId,
  };
  if (ctx.traceId && ctx.spanId) {
    logBindings['trace-id'] = ctx.traceId;
    logBindings['span-id'] = ctx.spanId;
  }
  const opLogger = (ctx.logger ?? getLogger('graphql')).child(logBindings, {
    level: !isServer && isProductionDeployment() ? 'fatal' : 'info',
  });

  setContext({ ...ctx, start: Date.now(), logger: opLogger });
  opLogger.info(`Starting GraphQL request ${operationName}`);
  return forward(operation).pipe(
    tap((result) => {
      const context = operation.getContext() as DefaultApolloContext;
      const now = Date.now();
      const start = context.start;
      const durationMs = start ? Math.round(now - start) : null;
      const logContext: Bindings = {
        duration: durationMs,
      };
      const durationStr = durationMs != null ? `(took ${durationMs} ms)` : `<unknown duration>`;
      if (isLocalDev && result.data) {
        logContext.responseLength = JSON.stringify(result.data ?? {}).length;
      }
      const nrErrors = result.errors?.length;
      if (nrErrors) {
        opLogger.error({ ...logContext }, `Operation finished with errors ${durationStr}`);
      } else {
        opLogger.info(
          logContext,
          `GraphQL request ${operationName} finished successfully ${durationStr}`
        );
      }
    })
  );
});

export const logOperationLink = ApolloLink.from([logOperation, logErrorLink]);

export const retryLink = new RetryLink({
  attempts: (attempt, _operation, error) => {
    return attempt < 3 && ServerError.is(error) && error.statusCode >= 500;
  },
  delay: {
    initial: 1000,
    jitter: true,
  },
});

export function extractDefinition(operation: ApolloLink.Operation): OperationDefinitionNode {
  // We know we always have a single definition, because Apollo validates this before we get here.
  // With more then one query defined, an error like this is thrown and the query is never sent:
  // "react-apollo only supports a query, subscription, or a mutation per HOC. [object Object] had 2 queries, 0 subscriptions and 0 mutations. You can use 'compose' to join multiple operation types to a component"
  return operation.query.definitions.find(
    (q) => q.kind === Kind.OPERATION_DEFINITION
  ) as OperationDefinitionNode;
}

export const createSentryLink = (uri: string) => {
  const link = new ApolloLink((operation, forward) => {
    const definition = extractDefinition(operation);
    const opType = definition.operation;
    const context = operation.getContext() as DefaultApolloContext;
    const attrs: Record<string, string> = {};
    if (context.componentName) {
      attrs['react.component'] = context.componentName;
    }
    const spanOpts: StartSpanOptions = {
      op: `http.graphql.${opType}`,
      name: operation.operationName ?? '<unknown>',
      onlyIfParent: true,
      attributes: {
        [ATTR_URL_FULL]: uri,
        ...attrs,
      },
    };
    Sentry.addBreadcrumb({
      category: 'graphql',
      message: `Starting GraphQL operation ${operation.operationName}`,
      level: 'info',
      data: {
        'operation.name': operation.operationName,
        'operation.type': opType,
        originator: context.componentName,
        uri,
        variables: operation.variables,
      },
    });
    return Sentry.startSpanManual(spanOpts, (span, finish) => {
      if (isLocalDev) {
        span.setAttribute('graphql.document', operation.query.loc?.source.body ?? '<unknown>');
        span.setAttribute('graphql.variables', JSON.stringify(operation.variables) ?? '<unknown>');
      }
      // Set propagation context for the outgoing request
      operation.setContext((previousContext: DefaultApolloContext) => {
        const headers: DefaultApolloContext['headers'] = {
          ...previousContext.headers,
        };
        if (typeof window !== 'undefined') {
          const traceData = Sentry.getTraceData({ span, propagateTraceparent: true });
          if (traceData.baggage) {
            headers['baggage'] = traceData.baggage;
          }
          if (traceData['sentry-trace']) {
            headers['sentry-trace'] = traceData['sentry-trace'];
          }
          if (traceData['traceparent']) {
            headers['traceparent'] = traceData['traceparent'];
          }
        } else {
          otelApi.propagation.inject(otelApi.context.active(), headers);
        }
        return {
          headers,
          traceId: span.spanContext().traceId,
          spanId: span.spanContext().spanId,
        };
      });
      return forward(operation).pipe(
        tap((result) => {
          if (result.errors) {
            span.setStatus({
              code: SPAN_STATUS_ERROR,
              message: result.errors[0].message,
            });
          } else {
            span.setStatus({ code: SPAN_STATUS_OK });
          }
          finish();
        })
      );
    });
  });
  return link;
};
