/**
 * Minimal structured logger.
 *
 * - Server: one JSON line per entry on stdout/stderr. Container Apps ships these to
 *   Log Analytics / Application Insights, where they are queryable by `msg`, `scope`, `level`.
 * - Browser: forwards to the console, but `debug`/`info` are dropped in production builds.
 * - Values under sensitive keys (tokens, secrets, emails, passwords) are redacted, and
 *   user identifiers are shortened, so logs never carry full credentials or PII.
 */

type Level = 'debug' | 'info' | 'warn' | 'error';

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const isServer = typeof window === 'undefined';
const isProd = process.env.NODE_ENV === 'production';

const SECRET_KEY = /(token|secret|password|authorization|apikey|api_key|key|cookie|sas|signature)$/i;
const PII_KEY = /(email|phone|address)$/i;
const ID_KEY = /(uid|userid|user_id|authoruserid|actorid|ownerid)$/i;

function threshold(): number {
  const configured = (process.env.LOG_LEVEL || '').toLowerCase() as Level;
  if (configured in LEVELS) return LEVELS[configured];
  return isProd ? LEVELS.info : LEVELS.debug;
}

export function shortId(id: unknown): string {
  const s = String(id ?? '');
  return s.length <= 8 ? s : `${s.slice(0, 4)}…${s.slice(-2)}`;
}

function serializeError(err: Error) {
  return { name: err.name, message: err.message, stack: isProd ? undefined : err.stack };
}

export function redact(value: unknown, depth = 0, key = ''): unknown {
  if (key && SECRET_KEY.test(key)) return '[redacted]';
  if (key && PII_KEY.test(key)) return '[pii]';
  if (key && ID_KEY.test(key) && (typeof value === 'string' || typeof value === 'number')) {
    return shortId(value);
  }
  if (value instanceof Error) return serializeError(value);
  if (value === null || typeof value !== 'object') return value;
  if (depth > 4) return '[depth]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = redact(v, depth + 1, k);
  }
  return out;
}

function emit(level: Level, scope: string, msg: string, data?: unknown) {
  if (LEVELS[level] < threshold()) return;
  const payload = data === undefined ? undefined : redact(data instanceof Error ? { error: data } : data);

  if (!isServer) {
    if (isProd && LEVELS[level] < LEVELS.warn) return;
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    if (payload === undefined) fn(`[${scope}] ${msg}`);
    else fn(`[${scope}] ${msg}`, payload);
    return;
  }

  const line = JSON.stringify({ ts: new Date().toISOString(), level, scope, msg, ...(payload ? { data: payload } : {}) });
  if (level === 'error' || level === 'warn') process.stderr.write(line + '\n');
  else process.stdout.write(line + '\n');
}

export interface Logger {
  debug(msg: string, data?: unknown): void;
  info(msg: string, data?: unknown): void;
  warn(msg: string, data?: unknown): void;
  error(msg: string, data?: unknown): void;
  child(scope: string): Logger;
}

export function createLogger(scope = 'app'): Logger {
  return {
    debug: (msg, data) => emit('debug', scope, msg, data),
    info: (msg, data) => emit('info', scope, msg, data),
    warn: (msg, data) => emit('warn', scope, msg, data),
    error: (msg, data) => emit('error', scope, msg, data),
    child: (child) => createLogger(`${scope}:${child}`),
  };
}

export const logger = createLogger('app');
