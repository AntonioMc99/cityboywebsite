import { PostHog } from 'posthog-node';

// One PostHog client per server process (Vercel function instance). Import it where needed:
//   import { posthog } from '../lib/posthog.js';
// `posthog` is null when PostHog is not configured, so call it as `posthog?.capture(...)`.
const token = process.env.POSTHOG_PROJECT_TOKEN;
const host = process.env.POSTHOG_HOST;

if ((!token || !host) && process.env.NODE_ENV !== 'production') {
  const missing = !token ? 'POSTHOG_PROJECT_TOKEN' : 'POSTHOG_HOST';
  console.warn(
    `${missing} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missing} is configured`
  );
}

// Serverless functions can freeze right after the response, so send each event immediately
// and `await posthog?.flush().catch(() => {})` before returning from a handler.
export const posthog =
  token && host
    ? new PostHog(token, {
        host,
        flushAt: 1,
        flushInterval: 0,
        requestTimeout: 2000,
        fetchRetryCount: 0,
        enableExceptionAutocapture: true,
        // Native PostHog Logs (OTLP under the hood, no OpenTelemetry packages). Only lines sent via
        // `posthog.logger` are exported; the app's console output is not. To route existing logs too,
        // call `posthog?.logger.<level>(...)` from them.
        logs: { serviceName: 'cityboypetz-booking-api' },
      })
    : null;
