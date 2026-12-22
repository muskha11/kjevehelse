import * as Sentry from "@sentry/node";

/**
 * Error reporting to Sentry, server side only (app and worker). Off unless SENTRY_DSN is set.
 * The site promises not to collect personal data, so events carry no user, IP, cookies, headers,
 * request bodies or query strings (query strings can hold reset tokens and search terms).
 * There is deliberately no browser SDK: no third-party script, no CSP exception.
 */
let enabled = false;

export function initErrorReporting(service: "app" | "worker"): void {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn || enabled) return;
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    release: process.env.APP_VERSION,
    serverName: service,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    defaultIntegrations: false,
    integrations: [
      Sentry.linkedErrorsIntegration(),
      Sentry.dedupeIntegration(),
      Sentry.onUncaughtExceptionIntegration(),
      Sentry.onUnhandledRejectionIntegration(),
    ],
    beforeSend: scrubEvent,
    beforeBreadcrumb: () => null,
  });
  enabled = true;
}

/** Removes everything that could identify a visitor. Exported for tests. */
export function scrubEvent<E extends Sentry.ErrorEvent>(event: E): E {
  delete event.user;
  delete event.breadcrumbs;
  if (event.request) {
    event.request = {
      method: event.request.method,
      url: event.request.url?.split("?")[0],
    };
  }
  return event;
}

export function reportError(
  err: unknown,
  context: { where: string; path?: string; [key: string]: string | undefined },
): void {
  if (!enabled) return;
  const { path, ...tags } = context;
  Sentry.captureException(err, {
    tags,
    extra: path ? { path: path.split("?")[0] } : undefined,
  });
}

/** Waits for queued events to be sent (used before the worker exits). */
export async function flushErrorReporting(): Promise<void> {
  if (enabled) await Sentry.flush(2000);
}
