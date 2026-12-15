import type { Instrumentation } from "next";

// These names are the entire log vocabulary. Do not accept free-form metadata,
// exceptions, request objects, URL paths or provider response bodies.
const events = {
  "server.render": "error",
  "server.action": "error",
  "server.route": "error",
  "server.proxy": "error",
  "server.unknown": "error",
  "auth.login": "error",
  "auth.signup": "error",
  "auth.recovery": "error",
  "auth.email_limit": "warning",
  "auth.callback": "error",
  "auth.verifier_missing": "warning",
  "auth.password": "error",
  "auth.signout": "error",
  "account.delete": "critical",
  "account.config": "critical",
  "limits.unavailable": "critical",
  "quota.read": "error",
  "quota.analysis": "critical",
  "quota.rewrite": "critical",
  "quota.letter": "critical",
  "quota.ocr": "critical",
  "gemini.config": "critical",
  "gemini.analysis": "error",
  "gemini.rewrite": "error",
  "gemini.letter": "error",
  "gemini.ocr": "error",
  "analysis.failed": "error",
  "reports.dashboard": "error",
  "reports.history": "error",
  "reports.read": "error",
  "reports.source": "error",
  "reports.save": "critical",
  "reports.export": "error",
  "reports.delete": "error",
  "billing.read": "error",
  "billing.bind": "critical",
  "razorpay.checkout": "error",
  "razorpay.sync": "critical",
  "razorpay.signature": "warning",
  "stripe.checkout": "error",
  "stripe.portal": "error",
  "stripe.signature": "warning",
  "stripe.config": "critical",
  "stripe.webhook": "critical",
  "stripe.sync": "critical",
} as const;

type EventName = keyof typeof events;
type Counter = { start: number; count: number };
const interval = 5 * 60_000;

// Next can bundle an action, a handler and instrumentation separately.
const runtime = globalThis as typeof globalThis & {
  matchwiseFailures?: Map<EventName, Counter>;
};
const counters = runtime.matchwiseFailures ??= new Map<EventName, Counter>();

export function recordFailure(event: EventName, status?: number) {
  if (typeof event !== "string" || !Object.hasOwn(events, event)) return;
  try {
    const now = Date.now();
    let counter = counters.get(event);
    if (!counter || now - counter.start >= interval || now < counter.start) {
      counter = { start: now, count: 0 };
      counters.set(event, counter);
    }
    const count = ++counter.count;
    const level = events[event];
    // Keep noisy failures bounded. Only the first threshold crossing is an alert.
    const alert = level === "critical" ? count === 1 : count === (level === "warning" ? 10 : 3);
    if (count > 3 && !alert && (count & (count - 1)) !== 0) return;
    const line = JSON.stringify({
      service: "matchwise",
      timestamp: new Date(now).toISOString(),
      level, event, count, alert,
      status: typeof status === "number" && Number.isInteger(status) && status >= 400 && status <= 599
        ? status : undefined,
    });
    if (level === "warning" && !alert) console.warn(line);
    else console.error(line);
  } catch {
    // Observability must not interrupt redirects, billing or error handling.
  }
}

export const handleRequestError: Instrumentation.onRequestError = (_error, _request, context) => {
  switch (context.routeType) {
    case "render": return recordFailure("server.render");
    case "action": return recordFailure("server.action");
    case "route": return recordFailure("server.route");
    case "proxy": return recordFailure("server.proxy");
    default: return recordFailure("server.unknown");
  }
};
