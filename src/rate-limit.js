const buckets = new Map();

export function checkRateLimit(identity, { max, windowMs }) {
  const now = Date.now();
  const bucket = buckets.get(identity);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(identity, {
      count: 1,
      resetAt: now + windowMs
    });
    return { allowed: true, remaining: Math.max(0, max - 1), resetAt: now + windowMs };
  }

  if (bucket.count >= max) {
    return { allowed: false, remaining: 0, resetAt: bucket.resetAt };
  }

  bucket.count += 1;
  return { allowed: true, remaining: Math.max(0, max - bucket.count), resetAt: bucket.resetAt };
}

export function clearRateLimits() {
  buckets.clear();
}
