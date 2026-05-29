export function getConfig() {
  return {
    apiKeys: splitList(process.env.WEBTECHVIEW_API_KEYS),
    allowedHosts: splitList(process.env.WEBTECHVIEW_ALLOWED_HOSTS),
    blockedHosts: splitList(process.env.WEBTECHVIEW_BLOCKED_HOSTS),
    cacheTtlMs: numberFromEnv('WEBTECHVIEW_CACHE_TTL_SECONDS', 3600) * 1000,
    historyLimit: numberFromEnv('WEBTECHVIEW_HISTORY_LIMIT', 100),
    maxBodyBytes: numberFromEnv('WEBTECHVIEW_MAX_BODY_BYTES', 20_000),
    rateLimitMax: numberFromEnv('WEBTECHVIEW_RATE_LIMIT_MAX', 60),
    rateLimitWindowMs: numberFromEnv('WEBTECHVIEW_RATE_LIMIT_WINDOW_SECONDS', 60) * 1000,
    requestTimeoutMs: numberFromEnv('WEBTECHVIEW_TIMEOUT_MS', 10000)
  };
}

function splitList(value) {
  return String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function numberFromEnv(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
