import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { createServer } from '../src/server.js';
import { clearRateLimits } from '../src/rate-limit.js';

const testTokenPath = path.resolve('data', 'test-api-tokens.json');

process.env.WEBTECHVIEW_API_KEYS = 'admin-test-key';
process.env.WEBTECHVIEW_RATE_LIMIT_MAX = '100';
process.env.WEBTECHVIEW_RATE_LIMIT_WINDOW_SECONDS = '60';
process.env.WEBTECHVIEW_TOKEN_STORE_PATH = testTokenPath;
clearRateLimits();

await rm(testTokenPath, { force: true });

const server = createServer();

await new Promise((resolve) => {
  server.listen(0, '127.0.0.1', resolve);
});

try {
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const adminHeaders = {
    'content-type': 'application/json',
    'x-api-key': 'admin-test-key'
  };

  const createdResponse = await fetch(`${baseUrl}/api/tokens`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      name: 'Integration',
      rateLimitMax: 1,
      rateLimitWindowSeconds: 60
    })
  });
  const created = await createdResponse.json();
  assert.equal(createdResponse.status, 201);
  assert.ok(created.token.startsWith('wtv_'));
  assert.equal(created.record.name, 'Integration');

  const tokenResponse = await fetch(`${baseUrl}/api/technologies`, {
    headers: { 'x-api-key': created.token }
  });
  assert.equal(tokenResponse.status, 200);

  const updatedResponse = await fetch(`${baseUrl}/api/tokens/${created.record.id}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      rateLimitMax: 5,
      rateLimitWindowSeconds: 60
    })
  });
  const updated = await updatedResponse.json();
  assert.equal(updatedResponse.status, 200);
  assert.equal(updated.token.rateLimitMax, 5);

  const listResponse = await fetch(`${baseUrl}/api/tokens`, {
    headers: { 'x-api-key': 'admin-test-key' }
  });
  const list = await listResponse.json();
  assert.equal(list.tokens.length, 1);

  const deleteResponse = await fetch(`${baseUrl}/api/tokens/${created.record.id}`, {
    method: 'DELETE',
    headers: { 'x-api-key': 'admin-test-key' }
  });
  assert.equal(deleteResponse.status, 200);

  const deletedTokenResponse = await fetch(`${baseUrl}/api/technologies`, {
    headers: { 'x-api-key': created.token }
  });
  assert.equal(deletedTokenResponse.status, 401);

  console.log('Token test passed.');
} finally {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  await rm(testTokenPath, { force: true });
  delete process.env.WEBTECHVIEW_API_KEYS;
  delete process.env.WEBTECHVIEW_RATE_LIMIT_MAX;
  delete process.env.WEBTECHVIEW_RATE_LIMIT_WINDOW_SECONDS;
  delete process.env.WEBTECHVIEW_TOKEN_STORE_PATH;
}
