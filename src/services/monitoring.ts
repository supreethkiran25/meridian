/**
 * Production Error Monitoring with Automatic Sensitive-Data Redaction
 * Redacts emails, bearer tokens, API keys, PAN/account numbers, and currency literals.
 */

export interface RedactedErrorEvent {
  id: string;
  timestamp: number;
  level: 'error' | 'warning' | 'info';
  context: string;
  message: string;
  appEnv: string;
}

const MAX_EVENTS = 50;
const capturedEvents: RedactedErrorEvent[] = [];

export function redactSensitiveText(input: string): string {
  return input
    // Emails
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    // Bearer / JWT tokens
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, '[REDACTED_JWT]')
    // API keys & query secrets
    .replace(/(apikey|api_key|token|secret|password)=([^&\s]+)/gi, '$1=[REDACTED]')
    // Indian PAN & 10-16 digit account/card numbers
    .replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, '[REDACTED_PAN]')
    .replace(/\b\d{10,16}\b/g, '[REDACTED_NUMBER]')
    // Explicit currency literals
    .replace(/[₹$€£]\s?\d[\d,.]*/g, '[REDACTED_AMOUNT]');
}

export function captureAppError(
  context: string,
  err: unknown,
  level: RedactedErrorEvent['level'] = 'error'
): RedactedErrorEvent {
  const rawMessage =
    err instanceof Error ? err.message : typeof err === 'string' ? err : 'Unexpected error';
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const event: RedactedErrorEvent = {
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    level,
    context: redactSensitiveText(context),
    message: redactSensitiveText(rawMessage),
    appEnv: env?.VITE_APP_ENV ?? 'development',
  };

  capturedEvents.unshift(event);
  if (capturedEvents.length > MAX_EVENTS) {
    capturedEvents.length = MAX_EVENTS;
  }

  return event;
}

export function getRecentRedactedErrors(): RedactedErrorEvent[] {
  return [...capturedEvents];
}

export function clearRedactedErrors(): void {
  capturedEvents.length = 0;
}
