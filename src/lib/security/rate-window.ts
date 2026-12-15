export const limits = {
  login: { max: 8, seconds: 300 },
  signup: { max: 3, seconds: 600 },
  recovery: { max: 1, seconds: 60 },
  authIp: { max: 30, seconds: 60 },
  upload: { max: 10, seconds: 60 },
  gemini: { max: 5, seconds: 60 },
  billing: { max: 8, seconds: 60 },
};

export type Scope = keyof typeof limits;

// Single-process development. Use the shared database limiter across instances.
export function createWindowStore(capacity = 10000) {
  const buckets = new Map<string, { hits: number[]; expires: number }>();
  let nextSweep = 0;

  return (key: string, scope: Scope, now = Date.now()) => {
    if (now >= nextSweep) {
      for (const [id, bucket] of buckets) {
        if (bucket.expires <= now) buckets.delete(id);
      }
      nextSweep = now + 10000;
    }
    const { max, seconds } = limits[scope];
    const interval = seconds * 1000;
    const current = buckets.get(key);
    // Never evict active counters to make room for a new identity.
    if (!current && buckets.size >= capacity) return Math.ceil((nextSweep - now) / 1000);
    const hits = current?.hits.filter(time => time > now - interval) ?? [];
    if (hits.length >= max) return Math.ceil((hits[0] + interval - now) / 1000);
    hits.push(now);
    buckets.set(key, { hits, expires: now + interval });
    return 0;
  };
}
