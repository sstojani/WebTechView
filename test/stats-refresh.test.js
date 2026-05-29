import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { createServer } from '../src/server.js';
import { clearRateLimits } from '../src/rate-limit.js';

const usagePath = path.resolve('data', 'test-usage-stats.json');

process.env.WEBTECHVIEW_API_KEYS = 'admin-refresh-key';
process.env.WEBTECHVIEW_USAGE_STORE_PATH = usagePath;
clearRateLimits();
await rm(usagePath, { force: true });

const server = createServer();

await new Promise((resolve) => {
  server.listen(0, '127.0.0.1', resolve);
});

try {
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const headers = { 'x-api-key': 'admin-refresh-key' };

  const first = await fetch(`${baseUrl}/api/stats`, { headers });
  assert.equal(first.status, 200);
  const firstStats = await first.json();

  const second = await fetch(`${baseUrl}/api/stats`, { headers });
  assert.equal(second.status, 200);
  const secondStats = await second.json();

  assert.equal(firstStats.usage.totalRequests, secondStats.usage.totalRequests);

  console.log('Stats refresh test passed.');
} finally {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  await rm(usagePath, { force: true });
  delete process.env.WEBTECHVIEW_API_KEYS;
  delete process.env.WEBTECHVIEW_USAGE_STORE_PATH;
}
