# WebTechView

WebTechView is a small, API-first website technology detector. Give it a URL and it fetches the target page, inspects response headers, cookies, and HTML fingerprints, then returns the technologies it can identify.

It is useful when you want a self-hosted Wappalyzer-style API for dashboards, internal tools, lead enrichment, research scripts, or security inventory workflows.

## What It Can Do

- Detect web servers, frameworks, CMS platforms, analytics tools, CDNs, JavaScript libraries, and other common website technologies.
- Return confidence scores, categories, evidence, and versions when the target site exposes version details.
- Scan with either `GET` query parameters or JSON `POST` requests.
- List the currently loaded technology fingerprint database.
- Store recent scan history.
- Create and manage API tokens with optional per-token rate limits.
- Track scan usage and token usage for admin dashboards.
- Use a built-in fingerprint set or an optional larger external fingerprint database.
- Block private, local, and internal hosts to reduce SSRF risk.

## Requirements

- Node.js `18` or newer
- npm

This project uses only built-in Node.js APIs, so there are no production dependencies to install.

## Quick Start

```bash
npm start
```

The API starts on:

```text
http://localhost:3000
```

Open the browser scanner UI:

```text
http://localhost:3000/
```

Use a different port:

```bash
PORT=4000 npm start
```

On Windows, you can also double-click:

```text
start-webtechview.bat
```

The batch file starts the app with this local development API key:

```text
dev-local-key
```

## Authentication

API routes under `/api/*` use API-key authentication when `WEBTECHVIEW_API_KEYS` is set.

Send a key with either header:

```http
X-API-Key: dev-local-key
```

```http
Authorization: Bearer dev-local-key
```

If `WEBTECHVIEW_API_KEYS` is empty, API authentication is disabled. That is convenient for local tests, but you should set keys before exposing the API to a network.

The first key in `WEBTECHVIEW_API_KEYS` is the admin key. Admin-only endpoints include token management and stats.

## Endpoint Summary

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | No | Health check. |
| `GET` | `/api/scan?url=...` | API key | Scan a website by query string. |
| `POST` | `/api/scan` | API key | Scan a website with a JSON body. |
| `GET` | `/api/technologies` | API key | List supported technology fingerprints. |
| `GET` | `/api/history?limit=50` | API key | Return recent scan history. |
| `GET` | `/api/stats` | Admin key | Return usage stats, token stats, and recent scans. |
| `GET` | `/api/tokens` | Admin key | List managed API tokens. |
| `POST` | `/api/tokens` | Admin key | Create a managed API token. |
| `PATCH` | `/api/tokens/:id` | Admin key | Update a managed API token. |
| `DELETE` | `/api/tokens/:id` | Admin key | Delete a managed API token. |

## API Reference

### Health Check

```http
GET /health
```

Example response:

```json
{
  "ok": true
}
```

### Scan A Website

Use this endpoint to scan a public `http` or `https` website.

```http
GET /api/scan?url=https://example.com
X-API-Key: dev-local-key
```

You can also send the URL in a JSON body:

```http
POST /api/scan
Content-Type: application/json
X-API-Key: dev-local-key

{
  "url": "https://example.com"
}
```

Example `curl`:

```bash
curl "http://localhost:3000/api/scan?url=https%3A%2F%2Fexample.com" \
  -H "X-API-Key: dev-local-key"
```

Example response:

```json
{
  "url": "https://example.com/",
  "finalUrl": "https://example.com/",
  "status": 200,
  "technologies": [
    {
      "name": "nginx",
      "category": "Web servers",
      "confidence": 100,
      "version": "1.24.0",
      "evidence": ["header:server"]
    }
  ],
  "meta": {
    "scannedAt": "2026-05-29T18:00:00.000Z",
    "elapsedMs": 842
  }
}
```

Response fields:

| Field | Type | Description |
| --- | --- | --- |
| `url` | string | Normalized input URL. Missing schemes default to `https://`. |
| `finalUrl` | string | Final URL after redirects. |
| `status` | number | HTTP status returned by the target website. |
| `technologies` | array | Detected technologies sorted by confidence. |
| `technologies[].name` | string | Technology name. |
| `technologies[].category` | string | Technology category. |
| `technologies[].confidence` | number | Confidence score from `0` to `100`. |
| `technologies[].version` | string or null | Detected version, when exposed by the site. |
| `technologies[].evidence` | array | Where the detector found matching evidence. |
| `meta.scannedAt` | string | ISO timestamp for the scan. |
| `meta.elapsedMs` | number | Scan duration in milliseconds. |

`/api/scan` is rate limited and records usage. Successful scans are cached in memory for the configured cache TTL.

Rate-limit headers:

```http
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 59
X-RateLimit-Reset: 2026-05-29T18:01:00.000Z
```

When the limit is exceeded, the API returns `429` with a `Retry-After` header.

### List Technologies

```http
GET /api/technologies
X-API-Key: dev-local-key
```

Example response:

```json
{
  "source": "built-in",
  "count": 42,
  "technologies": [
    {
      "name": "WordPress",
      "category": "CMS"
    }
  ]
}
```

If `data/technologies.json` exists, the response uses the external database and returns:

```json
{
  "source": "external",
  "count": 1200,
  "technologies": []
}
```

### Scan History

```http
GET /api/history?limit=50
X-API-Key: dev-local-key
```

`limit` is optional. If omitted, the API uses `WEBTECHVIEW_HISTORY_LIMIT`.

Example response:

```json
{
  "count": 1,
  "scans": [
    {
      "scannedAt": "2026-05-29T18:00:00.000Z",
      "url": "https://example.com/",
      "finalUrl": "https://example.com/",
      "status": 200,
      "technologyCount": 1,
      "technologies": [
        {
          "name": "nginx",
          "category": "Web servers",
          "version": "1.24.0",
          "confidence": 100
        }
      ]
    }
  ]
}
```

History is stored in:

```text
data/scan-history.jsonl
```

The file is capped to the latest 1000 scan records.

### Usage Stats

Admin-only endpoint.

```http
GET /api/stats
X-API-Key: dev-local-key
```

Example response:

```json
{
  "usage": {
    "totalRequests": 10,
    "totalScans": 8,
    "lastRequestAt": "2026-05-29T18:00:00.000Z",
    "daily": {
      "2026-05-29": {
        "requests": 10,
        "scans": 8
      }
    },
    "clients": {}
  },
  "tokens": [],
  "recentScans": []
}
```

Usage stats are stored in:

```text
data/usage-stats.json
```

### List API Tokens

Admin-only endpoint.

```http
GET /api/tokens
X-API-Key: dev-local-key
```

Example response:

```json
{
  "tokens": [
    {
      "id": "0f4d2f4a-5a3f-4d5c-a64a-5db353f8e9b0",
      "name": "Integration",
      "tokenPreview": "wtv_xxxx...abcd",
      "rateLimitMax": 120,
      "rateLimitWindowSeconds": 60,
      "usage": {
        "requests": 0,
        "scans": 0
      },
      "lastUsedAt": null,
      "createdAt": "2026-05-29T18:00:00.000Z",
      "updatedAt": "2026-05-29T18:00:00.000Z"
    }
  ]
}
```

Token records are stored in:

```text
data/api-tokens.json
```

Only token hashes are stored. The full token secret is shown once when the token is created.

### Create API Token

Admin-only endpoint.

```http
POST /api/tokens
Content-Type: application/json
X-API-Key: dev-local-key

{
  "name": "Integration",
  "rateLimitMax": 120,
  "rateLimitWindowSeconds": 60
}
```

Example response:

```json
{
  "token": "wtv_example_generated_secret",
  "record": {
    "id": "0f4d2f4a-5a3f-4d5c-a64a-5db353f8e9b0",
    "name": "Integration",
    "tokenPreview": "wtv_exam...cret",
    "rateLimitMax": 120,
    "rateLimitWindowSeconds": 60,
    "usage": {
      "requests": 0,
      "scans": 0
    },
    "lastUsedAt": null,
    "createdAt": "2026-05-29T18:00:00.000Z",
    "updatedAt": "2026-05-29T18:00:00.000Z"
  }
}
```

The full `token` value is shown only once.

### Update API Token

Admin-only endpoint.

```http
PATCH /api/tokens/:id
Content-Type: application/json
X-API-Key: dev-local-key

{
  "name": "Production Integration",
  "rateLimitMax": 300,
  "rateLimitWindowSeconds": 60
}
```

All fields are optional. Invalid or non-positive rate limit values are ignored.

Example response:

```json
{
  "token": {
    "id": "0f4d2f4a-5a3f-4d5c-a64a-5db353f8e9b0",
    "name": "Production Integration",
    "tokenPreview": "wtv_exam...cret",
    "rateLimitMax": 300,
    "rateLimitWindowSeconds": 60,
    "usage": {
      "requests": 0,
      "scans": 0
    },
    "lastUsedAt": null,
    "createdAt": "2026-05-29T18:00:00.000Z",
    "updatedAt": "2026-05-29T18:05:00.000Z"
  }
}
```

### Delete API Token

Admin-only endpoint.

```http
DELETE /api/tokens/:id
X-API-Key: dev-local-key
```

Example response:

```json
{
  "ok": true
}
```

## Error Responses

Errors use this shape:

```json
{
  "error": "A valid API key is required."
}
```

Common statuses:

| Status | Meaning |
| --- | --- |
| `400` | Missing URL, invalid URL, unsupported protocol, invalid JSON, blocked host, or unresolved host. |
| `401` | Missing or invalid API key. |
| `403` | Admin API key required. |
| `404` | Endpoint or token not found. |
| `413` | Request body is too large. |
| `429` | Rate limit exceeded. |
| `500` | Unexpected server error. |
| `504` | Target website timed out. |

## JavaScript Example

```js
const response = await fetch(
  'http://localhost:3000/api/scan?url=' + encodeURIComponent('https://example.com'),
  {
    headers: {
      'X-API-Key': 'dev-local-key'
    }
  }
);

if (!response.ok) {
  throw new Error((await response.json()).error);
}

const scan = await response.json();
console.log(scan.technologies);
```

## Configuration

Set these environment variables before starting the server.

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP server port. |
| `WEBTECHVIEW_API_KEYS` | empty | Comma-separated API keys. First key is the admin key. |
| `WEBTECHVIEW_RATE_LIMIT_MAX` | `60` | Max billable requests per rate-limit window. |
| `WEBTECHVIEW_RATE_LIMIT_WINDOW_SECONDS` | `60` | Rate-limit window length. |
| `WEBTECHVIEW_TIMEOUT_MS` | `10000` | Target website request timeout. |
| `WEBTECHVIEW_CACHE_TTL_SECONDS` | `3600` | In-memory scan cache lifetime. |
| `WEBTECHVIEW_ALLOWED_HOSTS` | empty | Optional comma-separated allow list. Supports `*.example.com`. |
| `WEBTECHVIEW_BLOCKED_HOSTS` | empty | Optional comma-separated block list. Supports `*.example.com`. |
| `WEBTECHVIEW_MAX_BODY_BYTES` | `20000` | Maximum JSON request body size. |
| `WEBTECHVIEW_HISTORY_LIMIT` | `100` | Default scan history response limit. |
| `WEBTECHVIEW_TOKEN_STORE_PATH` | `data/api-tokens.json` | Optional custom token store path. |
| `WEBTECHVIEW_USAGE_STORE_PATH` | `data/usage-stats.json` | Optional custom usage stats path. |
| `WEBTECHVIEW_DISABLE_EXTERNAL_DB` | empty | Set to `1` to force the built-in detector database. |

Example:

```bash
WEBTECHVIEW_API_KEYS=admin-key,backup-key \
WEBTECHVIEW_RATE_LIMIT_MAX=120 \
WEBTECHVIEW_RATE_LIMIT_WINDOW_SECONDS=60 \
npm start
```

PowerShell example:

```powershell
$env:WEBTECHVIEW_API_KEYS = "admin-key,backup-key"
$env:WEBTECHVIEW_RATE_LIMIT_MAX = "120"
$env:WEBTECHVIEW_RATE_LIMIT_WINDOW_SECONDS = "60"
npm start
```

## Host Safety Policy

WebTechView only scans `http` and `https` URLs.

The scanner rejects:

- `localhost` and `.localhost` hosts
- `.local` and `.internal` hosts
- Private, loopback, link-local, multicast, and reserved IP ranges
- Hosts blocked by `WEBTECHVIEW_BLOCKED_HOSTS`
- Hosts outside `WEBTECHVIEW_ALLOWED_HOSTS`, when an allow list is configured

This helps reduce SSRF risk when exposing the scanner as an API.

## Detection Model

The built-in detector looks at:

- HTTP headers such as `server`, `x-powered-by`, `x-generator`, and framework-specific headers.
- HTML markers such as generator meta tags, scripts, framework attributes, analytics snippets, and asset paths.
- Cookies when they expose recognizable platform names.
- Version patterns in headers and HTML.

Versions are returned only when the target site exposes them. Many modern sites hide versions intentionally, so `null` or missing versions should be treated as `unknown`.

Built-in fingerprints live in:

```text
src/detectors.js
```

## Optional External Fingerprint Database

The built-in rules are intentionally compact. To download a larger Wappalyzer-style fingerprint database:

```bash
npm run update-tech-db
```

This writes:

```text
data/technologies.json
data/categories.json
```

When those files exist, WebTechView automatically uses them for detection unless:

```bash
WEBTECHVIEW_DISABLE_EXTERNAL_DB=1
```

By default, the updater downloads public definitions from `enthec/webappanalyzer`, which is GPL-3.0 licensed. Review that license before using the downloaded database in a closed-source commercial product.

Use a different compatible repository:

```bash
TECH_DB_REPO=owner/repo TECH_DB_BRANCH=main npm run update-tech-db
```

## Development

Check JavaScript syntax:

```bash
npm run check
```

Run the smoke and integration tests:

```bash
npm run smoke
```

## Project Structure

```text
public/                  Browser UI assets
scripts/                 Data update scripts
src/server.js            HTTP routes and API responses
src/scanner.js           Website fetching and scan orchestration
src/detectors.js         Built-in technology fingerprints
src/wappalyzer-engine.js External-rule detection engine
src/url-policy.js        URL normalization and host safety checks
src/token-store.js       Managed API token storage
src/usage-store.js       Usage tracking
test/                    Smoke and integration tests
```

## Publishing Notes

Before publishing this repository on GitHub:

- Do not commit real API keys.
- Keep generated local runtime files out of commits unless you intentionally want sample data.
- Review any downloaded external fingerprint database license before committing it.
- Add a `LICENSE` file if you want other people to reuse the project.

