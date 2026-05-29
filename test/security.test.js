import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { assertUrlAllowed } from '../src/url-policy.js';
import { clearRateLimits } from '../src/rate-limit.js';

process.env.WEBTECHVIEW_API_KEYS = 'test-key';
process.env.WEBTECHVIEW_RATE_LIMIT_MAX = '2';
process.env.WEBTECHVIEW_RATE_LIMIT_WINDOW_SECONDS = '60';
clearRateLimits();

await assert.rejects(
  () => assertUrlAllowed('http://127.0.0.1'),
  /Private, local, and internal/
);

await assert.rejects(
  () => assertUrlAllowed('http://localhost'),
  /Private, local, and internal/
);

const server = createServer();

await new Promise((resolve) => {
  server.listen(0, '127.0.0.1', resolve);
});

try {
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const unauthorized = await fetch(`${baseUrl}/api/technologies`);
  assert.equal(unauthorized.status, 401);

  const first = await fetch(`${baseUrl}/api/technologies`, {
    headers: { 'x-api-key': 'test-key' }
  });
  assert.equal(first.status, 200);

  const second = await fetch(`${baseUrl}/api/technologies`, {
    headers: { 'x-api-key': 'test-key' }
  });
  assert.equal(second.status, 200);

  const stillAllowed = await fetch(`${baseUrl}/api/technologies`, {
    headers: { 'x-api-key': 'test-key' }
  });
  assert.equal(stillAllowed.status, 200);

  console.log('Security test passed.');
} finally {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  delete process.env.WEBTECHVIEW_API_KEYS;
  delete process.env.WEBTECHVIEW_RATE_LIMIT_MAX;
  delete process.env.WEBTECHVIEW_RATE_LIMIT_WINDOW_SECONDS;
}
