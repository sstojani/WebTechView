const cache = new Map();

export function getCachedScan(key) {
  const entry = cache.get(key);
  if (!entry) return null;

  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }

  return {
    ...structuredClone(entry.value),
    meta: {
      ...entry.value.meta,
      cached: true,
      cacheExpiresAt: new Date(entry.expiresAt).toISOString()
    }
  };
}

export function setCachedScan(key, value, ttlMs) {
  if (ttlMs <= 0) return;

  cache.set(key, {
    value: structuredClone(value),
    expiresAt: Date.now() + ttlMs
  });
}

export function clearCache() {
  cache.clear();
}
