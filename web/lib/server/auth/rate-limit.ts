interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

const MAX_BUCKETS = 2000;

const loginIpBuckets = new Map<string, RateLimitBucket>();
const loginIdBuckets = new Map<string, RateLimitBucket>();
const demoMinuteBuckets = new Map<string, RateLimitBucket>();
const demoHourBuckets = new Map<string, RateLimitBucket>();

function pruneMap(map: Map<string, RateLimitBucket>, now: number) {
  if (map.size < MAX_BUCKETS) return;
  for (const [key, bucket] of map.entries()) {
    if (bucket.resetAt <= now) {
      map.delete(key);
    }
  }
  while (map.size >= MAX_BUCKETS) {
    const oldest = map.keys().next().value;
    if (!oldest) break;
    map.delete(oldest);
  }
}

function getBucket(
  map: Map<string, RateLimitBucket>,
  key: string,
  windowMs: number,
  now: number
): RateLimitBucket {
  const existing = map.get(key);
  if (!existing || existing.resetAt <= now) {
    pruneMap(map, now);
    const fresh: RateLimitBucket = { count: 0, resetAt: now + windowMs };
    map.set(key, fresh);
    return fresh;
  }
  return existing;
}

/**
 * Lightweight Upstash Redis REST helper (zero extra dependencies).
 * Falls back safely to in-memory limiting when Upstash credentials are absent
 * or temporarily unreachable.
 */
function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

async function upstashPipeline(
  commands: Array<Array<string | number>>
): Promise<Array<{ result: unknown; error?: string }> | null> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result: unknown; error?: string }>;
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_WINDOW_SEC = Math.ceil(LOGIN_WINDOW_MS / 1000);
const LOGIN_MAX_PER_IP = 20;
const LOGIN_MAX_PER_IDENTIFIER = 8;

export function getClientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export function checkLoginRateLimit(ip: string, identifier: string): RateLimitResult {
  const now = Date.now();
  const normalizedId = identifier.trim().toLowerCase() || "empty";

  const ipBucket = loginIpBuckets.get(`ip:${ip}`);
  if (ipBucket && ipBucket.resetAt > now && ipBucket.count >= LOGIN_MAX_PER_IP) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((ipBucket.resetAt - now) / 1000)),
    };
  }

  const idBucket = loginIdBuckets.get(`id:${normalizedId}`);
  if (idBucket && idBucket.resetAt > now && idBucket.count >= LOGIN_MAX_PER_IDENTIFIER) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((idBucket.resetAt - now) / 1000)),
    };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export async function checkLoginRateLimitDistributed(
  ip: string,
  identifier: string
): Promise<RateLimitResult> {
  const normalizedId = identifier.trim().toLowerCase() || "empty";
  const result = await upstashPipeline([
    ["GET", `rl:login:ip:${ip}`],
    ["TTL", `rl:login:ip:${ip}`],
    ["GET", `rl:login:id:${normalizedId}`],
    ["TTL", `rl:login:id:${normalizedId}`],
  ]);

  if (!result || result.length < 4) {
    return checkLoginRateLimit(ip, identifier);
  }

  const ipCount = Number(result[0]?.result ?? 0);
  const ipTtl = Number(result[1]?.result ?? LOGIN_WINDOW_SEC);
  if (ipCount >= LOGIN_MAX_PER_IP) {
    return { allowed: false, retryAfterSeconds: Math.max(1, ipTtl > 0 ? ipTtl : LOGIN_WINDOW_SEC) };
  }

  const idCount = Number(result[2]?.result ?? 0);
  const idTtl = Number(result[3]?.result ?? LOGIN_WINDOW_SEC);
  if (idCount >= LOGIN_MAX_PER_IDENTIFIER) {
    return { allowed: false, retryAfterSeconds: Math.max(1, idTtl > 0 ? idTtl : LOGIN_WINDOW_SEC) };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordLoginAttemptFailure(ip: string, identifier: string): void {
  const now = Date.now();
  const normalizedId = identifier.trim().toLowerCase() || "empty";

  const ipBucket = getBucket(loginIpBuckets, `ip:${ip}`, LOGIN_WINDOW_MS, now);
  ipBucket.count += 1;

  const idBucket = getBucket(loginIdBuckets, `id:${normalizedId}`, LOGIN_WINDOW_MS, now);
  idBucket.count += 1;
}

export async function recordLoginAttemptFailureDistributed(
  ip: string,
  identifier: string
): Promise<void> {
  recordLoginAttemptFailure(ip, identifier);
  const normalizedId = identifier.trim().toLowerCase() || "empty";
  await upstashPipeline([
    ["INCR", `rl:login:ip:${ip}`],
    ["EXPIRE", `rl:login:ip:${ip}`, LOGIN_WINDOW_SEC, "NX"],
    ["INCR", `rl:login:id:${normalizedId}`],
    ["EXPIRE", `rl:login:id:${normalizedId}`, LOGIN_WINDOW_SEC, "NX"],
  ]);
}

export function clearLoginRateLimit(ip: string, identifier: string): void {
  const normalizedId = identifier.trim().toLowerCase() || "empty";
  loginIdBuckets.delete(`id:${normalizedId}`);
  const ipBucket = loginIpBuckets.get(`ip:${ip}`);
  if (ipBucket && ipBucket.count > 0) {
    ipBucket.count = Math.max(0, ipBucket.count - 1);
  }
}

export async function clearLoginRateLimitDistributed(
  ip: string,
  identifier: string
): Promise<void> {
  clearLoginRateLimit(ip, identifier);
  const normalizedId = identifier.trim().toLowerCase() || "empty";
  await upstashPipeline([
    ["DEL", `rl:login:id:${normalizedId}`],
  ]);
}

// Demo workspace usage limits to prevent abuse and excessive database consumption.
const DEMO_MINUTE_WINDOW_MS = 60 * 1000;
const DEMO_MINUTE_WINDOW_SEC = 60;
const DEMO_MAX_WRITES_PER_MINUTE = 120;
const DEMO_HOUR_WINDOW_MS = 60 * 60 * 1000;
const DEMO_HOUR_WINDOW_SEC = 3600;
const DEMO_MAX_WRITES_PER_HOUR = 600;

export function checkDemoMutationRateLimit(userId: string, tenantId: string): RateLimitResult {
  const now = Date.now();
  const key = `${tenantId}:${userId}`;

  const minuteBucket = getBucket(demoMinuteBuckets, key, DEMO_MINUTE_WINDOW_MS, now);
  if (minuteBucket.count >= DEMO_MAX_WRITES_PER_MINUTE) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((minuteBucket.resetAt - now) / 1000)),
    };
  }

  const hourBucket = getBucket(demoHourBuckets, key, DEMO_HOUR_WINDOW_MS, now);
  if (hourBucket.count >= DEMO_MAX_WRITES_PER_HOUR) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((hourBucket.resetAt - now) / 1000)),
    };
  }

  minuteBucket.count += 1;
  hourBucket.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export async function checkDemoMutationRateLimitDistributed(
  userId: string,
  tenantId: string
): Promise<RateLimitResult> {
  const minKey = `rl:demo:m:${tenantId}:${userId}`;
  const hrKey = `rl:demo:h:${tenantId}:${userId}`;
  const result = await upstashPipeline([
    ["INCR", minKey],
    ["EXPIRE", minKey, DEMO_MINUTE_WINDOW_SEC, "NX"],
    ["TTL", minKey],
    ["INCR", hrKey],
    ["EXPIRE", hrKey, DEMO_HOUR_WINDOW_SEC, "NX"],
    ["TTL", hrKey],
  ]);

  if (!result || result.length < 6) {
    return checkDemoMutationRateLimit(userId, tenantId);
  }

  const minCount = Number(result[0]?.result ?? 0);
  const minTtl = Number(result[2]?.result ?? DEMO_MINUTE_WINDOW_SEC);
  if (minCount > DEMO_MAX_WRITES_PER_MINUTE) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, minTtl > 0 ? minTtl : DEMO_MINUTE_WINDOW_SEC),
    };
  }

  const hrCount = Number(result[3]?.result ?? 0);
  const hrTtl = Number(result[5]?.result ?? DEMO_HOUR_WINDOW_SEC);
  if (hrCount > DEMO_MAX_WRITES_PER_HOUR) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, hrTtl > 0 ? hrTtl : DEMO_HOUR_WINDOW_SEC),
    };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}
