import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultUsagePath = path.join(rootDir, 'data', 'usage-stats.json');

export async function recordApiUsage({ identity, tokenId, tokenName, pathname, isScan = false }) {
  const stats = await readUsageStats();
  const today = new Date().toISOString().slice(0, 10);

  stats.totalRequests += 1;
  if (isScan) stats.totalScans += 1;
  stats.lastRequestAt = new Date().toISOString();
  stats.daily[today] ??= { requests: 0, scans: 0 };
  stats.daily[today].requests += 1;
  if (isScan) stats.daily[today].scans += 1;

  const key = tokenId ?? identity;
  stats.clients[key] ??= {
    id: tokenId ?? identity,
    name: tokenName ?? identity,
    requests: 0,
    scans: 0,
    lastUsedAt: null
  };
  stats.clients[key].requests += 1;
  if (isScan) stats.clients[key].scans += 1;
  stats.clients[key].lastUsedAt = stats.lastRequestAt;
  stats.clients[key].lastPathname = pathname;

  await writeUsageStats(stats);
}

export async function readUsageStats() {
  try {
    return normalizeStats(JSON.parse(await readFile(getUsagePath(), 'utf8')));
  } catch {
    return normalizeStats({});
  }
}

function normalizeStats(stats) {
  return {
    totalRequests: stats.totalRequests ?? 0,
    totalScans: stats.totalScans ?? 0,
    lastRequestAt: stats.lastRequestAt ?? null,
    daily: stats.daily ?? {},
    clients: stats.clients ?? {}
  };
}

async function writeUsageStats(stats) {
  const usagePath = getUsagePath();
  await mkdir(path.dirname(usagePath), { recursive: true });
  await writeFile(usagePath, `${JSON.stringify(stats, null, 2)}\n`, 'utf8');
}

function getUsagePath() {
  return process.env.WEBTECHVIEW_USAGE_STORE_PATH || defaultUsagePath;
}
