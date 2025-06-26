import {sequence} from "@sveltejs/kit/hooks";
import * as Sentry from "@sentry/sveltekit";
import type { Handle } from "@sveltejs/kit";

Sentry.init({
    dsn: "https://a7f32968785c79c8da0df16e1e3ccfae@o4504141559627776.ingest.us.sentry.io/4509521061478400",
    tracesSampleRate: 1, 
    _experiments: { enableLogs: true },
    integrations: [
      // send console.log, console.error, and console.warn calls as logs to Sentry
      Sentry.consoleLoggingIntegration({ levels: ["log", "error", "warn"] }),
    ],
})

export const handle: Handle = sequence(Sentry.sentryHandle(), async ({ event, resolve }) => {
  // Get environment from cookies and set in locals
  const selectedEnvironment =
    event.cookies.get("selected-environment") || "dev";
  const authToken = event.cookies.get("auth-token");

  event.locals.environment = selectedEnvironment;
  event.locals.authToken = authToken;

  return resolve(event);
});
export const handleError = Sentry.handleErrorWithSentry();