import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';

const server = createServer();

await new Promise((resolve) => {
  server.listen(0, '127.0.0.1', resolve);
});

try {
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const health = await fetchJson(`${baseUrl}/health`);
  assert.deepEqual(health, { ok: true });

  const technologies = await fetchJson(`${baseUrl}/api/technologies`);
  assert.ok(technologies.count > 10);
  assert.ok(technologies.technologies.some((technology) => technology.name === 'WordPress'));

  console.log('API smoke test passed.');
} finally {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

async function fetchJson(url) {
  const response = await fetch(url);
  assert.equal(response.ok, true);
  return response.json();
}
