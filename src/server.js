import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCachedScan, setCachedScan } from './cache.js';
import { getConfig } from './config.js';
import { detectors } from './detectors.js';
import { ScannerInputError } from './errors.js';
import { appendScanHistory, readScanHistory } from './history.js';
import { checkRateLimit } from './rate-limit.js';
import { loadExternalRules } from './rule-loader.js';
import { scanWebsite } from './scanner.js';
import {
  createApiToken,
  deleteApiToken,
  findApiToken,
  listApiTokens,
  recordTokenUsage,
  updateApiToken
} from './token-store.js';
import { recordApiUsage, readUsageStats } from './usage-store.js';

const port = Number(process.env.PORT ?? 3000);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(rootDir, 'public');

export function createServer() {
  return http.createServer(async (request, response) => {
    try {
      await route(request, response);
    } catch (error) {
      sendJson(response, error.statusCode ?? 500, {
        error: error.statusCode ? error.message : 'Internal server error'
      });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  createServer().listen(port, () => {
    console.log(`WebTechView API listening on http://localhost:${port}`);
  });
}

async function route(request, response) {
  try {
    await handleRoute(request, response);
  } catch (error) {
    sendJson(response, error.statusCode ?? 500, {
      error: error.statusCode ? error.message : 'Internal server error'
    });
  }
}

async function handleRoute(request, response) {
  const requestUrl = new URL(request.url, `http://${request.headers.host}`);
  const config = getConfig();

  if (request.method === 'OPTIONS') {
    sendJson(response, 204, null);
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/health') {
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/') {
    await sendStaticFile(response, 'index.html');
    return;
  }

  if (request.method === 'GET' && ['/app.css', '/app.js', '/logo.svg'].includes(requestUrl.pathname)) {
    await sendStaticFile(response, requestUrl.pathname.slice(1));
    return;
  }

  if (requestUrl.pathname.startsWith('/api/')) {
    const auth = await authenticate(request, config);
    request.auth = auth;

    if (isBillableApiRequest(requestUrl.pathname)) {
      const rateLimit = checkRateLimit(auth.identity, {
        max: auth.rateLimitMax ?? config.rateLimitMax,
        windowMs: (auth.rateLimitWindowSeconds ?? config.rateLimitWindowMs / 1000) * 1000
      });

      if (!rateLimit.allowed) {
        response.setHeader('retry-after', Math.ceil((rateLimit.resetAt - Date.now()) / 1000));
        throw new ScannerInputError('Rate limit exceeded.', 429);
      }

      response.setHeader('x-ratelimit-limit', String(auth.rateLimitMax ?? config.rateLimitMax));
      response.setHeader('x-ratelimit-remaining', String(rateLimit.remaining));
      response.setHeader('x-ratelimit-reset', new Date(rateLimit.resetAt).toISOString());
      await trackUsage(request, requestUrl.pathname);
    }
  }

  if (request.method === 'GET' && requestUrl.pathname === '/api/technologies') {
    const externalRules = loadExternalRules();

    if (externalRules) {
      sendJson(response, 200, {
        source: externalRules.source,
        count: externalRules.technologies.length,
        technologies: externalRules.technologies.map(({ name, definition }) => ({
          name,
          category: categoryName(definition, externalRules.categories)
        }))
      });
      return;
    }

    sendJson(response, 200, {
      source: 'built-in',
      count: detectors.length,
      technologies: detectors.map(({ name, category }) => ({ name, category }))
    });
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/api/scan') {
    const result = await scanWithServiceFeatures(requestUrl.searchParams.get('url'), config);
    sendJson(response, 200, result);
    return;
  }

  if (request.method === 'POST' && requestUrl.pathname === '/api/scan') {
    const body = await readJson(request, config.maxBodyBytes);
    const result = await scanWithServiceFeatures(body.url, config);
    sendJson(response, 200, result);
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/api/history') {
    const limit = Number(requestUrl.searchParams.get('limit') ?? config.historyLimit);
    const history = await readScanHistory(Number.isFinite(limit) ? limit : config.historyLimit);
    sendJson(response, 200, { count: history.length, scans: history });
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/api/stats') {
    requireAdmin(request, config);
    const [usage, tokens, history] = await Promise.all([
      readUsageStats(),
      listApiTokens(),
      readScanHistory(config.historyLimit)
    ]);
    sendJson(response, 200, {
      usage,
      tokens,
      recentScans: history.slice(0, 8)
    });
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/api/tokens') {
    requireAdmin(request, config);
    sendJson(response, 200, { tokens: await listApiTokens() });
    return;
  }

  if (request.method === 'POST' && requestUrl.pathname === '/api/tokens') {
    requireAdmin(request, config);
    const body = await readJson(request, config.maxBodyBytes);
    const created = await createApiToken({
      name: body.name,
      rateLimitMax: positiveNumber(body.rateLimitMax),
      rateLimitWindowSeconds: positiveNumber(body.rateLimitWindowSeconds)
    });
    const validation = await findApiToken(created.token);
    if (!validation) {
      throw new ScannerInputError('Token was created but failed validation.', 500);
    }
    sendJson(response, 201, created);
    return;
  }

  const tokenMatch = requestUrl.pathname.match(/^\/api\/tokens\/([^/]+)$/);

  if (tokenMatch && request.method === 'PATCH') {
    requireAdmin(request, config);
    const body = await readJson(request, config.maxBodyBytes);
    const updated = await updateApiToken(tokenMatch[1], {
      name: body.name,
      rateLimitMax: positiveNumber(body.rateLimitMax),
      rateLimitWindowSeconds: positiveNumber(body.rateLimitWindowSeconds)
    });

    if (!updated) {
      sendJson(response, 404, { error: 'Token not found' });
      return;
    }

    sendJson(response, 200, { token: updated });
    return;
  }

  if (tokenMatch && request.method === 'DELETE') {
    requireAdmin(request, config);
    const deleted = await deleteApiToken(tokenMatch[1]);
    sendJson(response, deleted ? 200 : 404, deleted ? { ok: true } : { error: 'Token not found' });
    return;
  }

  sendJson(response, 404, { error: 'Not found' });
}

function sendJson(response, statusCode, payload) {
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type, x-api-key',
    'access-control-allow-methods': 'GET, POST, OPTIONS'
  };

  response.writeHead(statusCode, headers);
  response.end(payload === null ? '' : JSON.stringify(payload, null, 2));
}

function sendHtml(response, statusCode, html) {
  response.writeHead(statusCode, {
    'content-type': 'text/html; charset=utf-8'
  });
  response.end(html);
}

async function sendStaticFile(response, fileName) {
  const allowedFiles = new Set(['index.html', 'app.css', 'app.js', 'logo.svg']);
  if (!allowedFiles.has(fileName)) {
    sendJson(response, 404, { error: 'Not found' });
    return;
  }

  const contentType = {
    'index.html': 'text/html; charset=utf-8',
    'app.css': 'text/css; charset=utf-8',
    'app.js': 'application/javascript; charset=utf-8',
    'logo.svg': 'image/svg+xml; charset=utf-8'
  }[fileName];

  try {
    const content = await readFile(path.join(publicDir, fileName), 'utf8');
    response.writeHead(200, { 'content-type': contentType });
    response.end(content);
  } catch {
    sendJson(response, 404, { error: 'Not found' });
  }
}

function scanPageHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>WebTechView Scanner</title>
  <style>
    :root {
      color-scheme: light;
      font-family: Arial, sans-serif;
      background: #f6f7f9;
      color: #1d2430;
    }
    body {
      margin: 0;
      padding: 32px;
    }
    main {
      max-width: 980px;
      margin: 0 auto;
    }
    h1 {
      margin: 0 0 18px;
      font-size: 28px;
    }
    form, .token-panel {
      display: grid;
      grid-template-columns: 1fr 220px 110px;
      gap: 10px;
      margin-bottom: 18px;
    }
    .token-panel {
      grid-template-columns: 1fr 130px 150px 130px;
      padding: 14px;
      background: white;
      border: 1px solid #dde1e8;
      margin-top: 28px;
    }
    input, button {
      height: 42px;
      border-radius: 6px;
      border: 1px solid #c9ced8;
      font-size: 15px;
      padding: 0 12px;
    }
    button {
      border-color: #1d4ed8;
      background: #1d4ed8;
      color: white;
      cursor: pointer;
      font-weight: 700;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      background: white;
      border: 1px solid #dde1e8;
    }
    th, td {
      padding: 10px 12px;
      border-bottom: 1px solid #eceff4;
      text-align: left;
      vertical-align: top;
      font-size: 14px;
    }
    th {
      background: #f0f3f8;
      font-size: 13px;
      text-transform: uppercase;
    }
    pre {
      white-space: pre-wrap;
      background: #111827;
      color: #e5e7eb;
      padding: 14px;
      border-radius: 6px;
      overflow: auto;
    }
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .actions button {
      width: auto;
      height: 34px;
      font-size: 13px;
    }
    .status {
      min-height: 24px;
      margin-bottom: 12px;
      font-weight: 700;
    }
    @media (max-width: 760px) {
      body {
        padding: 18px;
      }
      form, .token-panel {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <main>
    <h1>WebTechView Scanner</h1>
    <form id="scan-form">
      <input id="url" name="url" placeholder="https://example.com" value="https://hygeia.al" required>
      <input id="api-key" name="api-key" placeholder="API key" value="dev-local-key">
      <button type="submit">Scan</button>
    </form>
    <div id="status" class="status"></div>
    <div id="result"></div>
    <h2>API Tokens</h2>
    <div class="token-panel">
      <input id="token-name" placeholder="Token name" value="My other tool">
      <input id="token-limit" placeholder="Limit" value="60">
      <input id="token-window" placeholder="Window seconds" value="60">
      <button id="create-token" type="button">Create</button>
    </div>
    <div id="token-status" class="status"></div>
    <div id="tokens"></div>
  </main>
  <script>
    const form = document.querySelector('#scan-form');
    const statusBox = document.querySelector('#status');
    const resultBox = document.querySelector('#result');
    const tokenStatusBox = document.querySelector('#token-status');
    const tokensBox = document.querySelector('#tokens');
    document.querySelector('#create-token').addEventListener('click', createToken);
    tokensBox.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      if (button.dataset.action === 'update') updateToken(button.dataset.id);
      if (button.dataset.action === 'delete') deleteToken(button.dataset.id);
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const url = document.querySelector('#url').value.trim();
      const apiKey = document.querySelector('#api-key').value.trim();
      statusBox.textContent = 'Scanning...';
      resultBox.innerHTML = '';

      try {
        const response = await fetch('/api/scan?url=' + encodeURIComponent(url), {
          headers: apiKey ? { 'X-API-Key': apiKey } : {}
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Scan failed');
        }

        statusBox.textContent = data.technologies.length + ' technologies found';
        resultBox.innerHTML = renderTable(data.technologies) + '<h2>Raw JSON</h2><pre>' + escapeHtml(JSON.stringify(data, null, 2)) + '</pre>';
      } catch (error) {
        statusBox.textContent = error.message;
      }
    });

    loadTokens();

    async function loadTokens() {
      const apiKey = document.querySelector('#api-key').value.trim();
      if (!apiKey) return;

      try {
        const response = await fetch('/api/tokens', {
          headers: { 'X-API-Key': apiKey }
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load tokens');
        tokensBox.innerHTML = renderTokens(data.tokens);
      } catch (error) {
        tokenStatusBox.textContent = error.message;
      }
    }

    async function createToken() {
      const apiKey = document.querySelector('#api-key').value.trim();
      tokenStatusBox.textContent = 'Creating token...';

      try {
        const response = await fetch('/api/tokens', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': apiKey
          },
          body: JSON.stringify({
            name: document.querySelector('#token-name').value.trim(),
            rateLimitMax: Number(document.querySelector('#token-limit').value),
            rateLimitWindowSeconds: Number(document.querySelector('#token-window').value)
          })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not create token');
        tokenStatusBox.textContent = 'Token created. Copy it now: ' + data.token;
        await loadTokens();
      } catch (error) {
        tokenStatusBox.textContent = error.message;
      }
    }

    async function updateToken(id) {
      const apiKey = document.querySelector('#api-key').value.trim();
      const limit = prompt('New request limit per window:');
      if (!limit) return;
      const windowSeconds = prompt('Window in seconds:', '60');
      if (!windowSeconds) return;

      const response = await fetch('/api/tokens/' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey
        },
        body: JSON.stringify({
          rateLimitMax: Number(limit),
          rateLimitWindowSeconds: Number(windowSeconds)
        })
      });
      const data = await response.json();
      tokenStatusBox.textContent = response.ok ? 'Token updated.' : data.error || 'Could not update token';
      await loadTokens();
    }

    async function deleteToken(id) {
      const apiKey = document.querySelector('#api-key').value.trim();
      if (!confirm('Remove this token?')) return;

      const response = await fetch('/api/tokens/' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: { 'X-API-Key': apiKey }
      });
      const data = await response.json();
      tokenStatusBox.textContent = response.ok ? 'Token removed.' : data.error || 'Could not remove token';
      await loadTokens();
    }

    function renderTable(technologies) {
      if (technologies.length === 0) return '<p>No technologies detected.</p>';

      return '<table><thead><tr><th>Name</th><th>Category</th><th>Version</th><th>Confidence</th><th>Evidence</th></tr></thead><tbody>' +
        technologies.map((technology) => '<tr>' +
          '<td>' + escapeHtml(technology.name) + '</td>' +
          '<td>' + escapeHtml(technology.category || '') + '</td>' +
          '<td>' + escapeHtml(technology.version || 'unknown') + (technology.versionNote ? '<br>' + escapeHtml(technology.versionNote) : '') + '</td>' +
          '<td>' + escapeHtml(String(technology.confidence)) + '</td>' +
          '<td>' + escapeHtml((technology.evidence || []).join(', ')) + '</td>' +
        '</tr>').join('') +
      '</tbody></table>';
    }

    function renderTokens(tokens) {
      if (!tokens.length) return '<p>No managed tokens yet.</p>';

      return '<table><thead><tr><th>Name</th><th>Token</th><th>Limit</th><th>Created</th><th>Actions</th></tr></thead><tbody>' +
        tokens.map((token) => '<tr>' +
          '<td>' + escapeHtml(token.name) + '</td>' +
          '<td>' + escapeHtml(token.tokenPreview) + '</td>' +
          '<td>' + escapeHtml(String(token.rateLimitMax || 'default')) + ' / ' + escapeHtml(String(token.rateLimitWindowSeconds || 'default')) + 's</td>' +
          '<td>' + escapeHtml(token.createdAt) + '</td>' +
          '<td class="actions"><button type="button" data-action="update" data-id="' + escapeHtml(token.id) + '">Limit</button><button type="button" data-action="delete" data-id="' + escapeHtml(token.id) + '">Remove</button></td>' +
        '</tr>').join('') +
      '</tbody></table>';
    }

    function escapeHtml(value) {
      return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
    }
  </script>
</body>
</html>`;
}

function categoryName(definition, categories) {
  const category = Array.isArray(definition.cats) ? definition.cats[0] : definition.cats;
  return categories[String(category)] ?? String(category ?? 'Unknown');
}

function isBillableApiRequest(pathname) {
  return pathname === '/api/scan';
}

async function scanWithServiceFeatures(url, config) {
  const cacheKey = cacheKeyForUrl(url);
  const cached = getCachedScan(cacheKey);
  if (cached) {
    await appendScanHistory(cached);
    return cached;
  }

  const result = await scanWebsite(url, {
    timeoutMs: config.requestTimeoutMs,
    policy: {
      allowedHosts: config.allowedHosts,
      blockedHosts: config.blockedHosts
    }
  });

  setCachedScan(cacheKeyForUrl(result.url), result, config.cacheTtlMs);
  await appendScanHistory(result);
  return result;
}

async function trackUsage(request, pathname) {
  const auth = request.auth;
  if (!auth) return;

  const isScan = pathname === '/api/scan';
  await recordApiUsage({
    identity: auth.identity,
    tokenId: auth.tokenId,
    tokenName: auth.tokenName,
    pathname,
    isScan
  });
  await recordTokenUsage(auth.tokenId, { isScan });
}

async function authenticate(request, config) {
  const clientIp = request.socket.remoteAddress ?? 'unknown';

  if (config.apiKeys.length === 0) {
    return { identity: `ip:${clientIp}` };
  }

  const apiKey = getApiKey(request);
  const managedToken = await findApiToken(apiKey);

  if (managedToken) {
    return {
      identity: `token:${managedToken.id}`,
      tokenId: managedToken.id,
      tokenName: managedToken.name,
      rateLimitMax: managedToken.rateLimitMax,
      rateLimitWindowSeconds: managedToken.rateLimitWindowSeconds
    };
  }

  if (!apiKey || !config.apiKeys.includes(apiKey)) {
    throw new ScannerInputError('A valid API key is required.', 401);
  }

  return { identity: `key:${apiKey}` };
}

function requireAdmin(request, config) {
  const adminKey = config.apiKeys[0];
  const apiKey = getApiKey(request);

  if (!adminKey || apiKey !== adminKey) {
    throw new ScannerInputError('Admin API key is required.', 403);
  }
}

function getApiKey(request) {
  const directKey = request.headers['x-api-key'];
  if (typeof directKey === 'string') return directKey;

  const authorization = request.headers.authorization;
  if (typeof authorization === 'string') {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (match) return match[1];
  }

  return null;
}

function cacheKeyForUrl(value) {
  if (!value || typeof value !== 'string') return '';

  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;

  try {
    const url = new URL(withProtocol);
    url.hash = '';
    url.username = '';
    url.password = '';
    return url.toString();
  } catch {
    return value;
  }
}

function positiveNumber(value) {
  if (value === undefined || value === null || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

async function readJson(request, maxBodyBytes) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) {
      throw new ScannerInputError('Request body is too large.', 413);
    }

    chunks.push(chunk);
  }

  if (chunks.length === 0) return {};

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ScannerInputError('Request body must be valid JSON.');
  }
}
