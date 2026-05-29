import { detectors } from './detectors.js';
import { ScannerInputError } from './errors.js';
import { loadExternalRules } from './rule-loader.js';
import { assertUrlAllowed } from './url-policy.js';
import { detectWithExternalRules } from './wappalyzer-engine.js';

const DEFAULT_TIMEOUT_MS = 10000;
const MAX_HTML_CHARS = 1_500_000;

export async function scanWebsite(inputUrl, options = {}) {
  const url = await assertUrlAllowed(inputUrl, options.policy);
  const startedAt = Date.now();
  const response = await fetchWithTimeout(url, options.timeoutMs ?? DEFAULT_TIMEOUT_MS, options.policy);
  const headers = headersToObject(response.headers);
  const contentType = headers['content-type'] ?? '';
  const html = contentType.includes('text/html') ? await response.text() : '';
  const limitedHtml = html.slice(0, MAX_HTML_CHARS);

  return {
    url,
    finalUrl: response.url,
    status: response.status,
    technologies: detectTechnologies({
      headers,
      html: limitedHtml,
      cookies: headers['set-cookie'] ?? ''
    }),
    meta: {
      scannedAt: new Date().toISOString(),
      elapsedMs: Date.now() - startedAt
    }
  };
}

export function detectTechnologies({ headers = {}, html = '', cookies = '' }) {
  const externalRules = process.env.WEBTECHVIEW_DISABLE_EXTERNAL_DB === '1' ? null : loadExternalRules();

  if (externalRules) {
    return detectWithExternalRules({
      rules: externalRules,
      headers,
      html,
      cookies
    });
  }

  const normalizedHeaders = normalizeHeaders(headers);

  return detectors
    .map((detector) => detectTechnology(detector, normalizedHeaders, html, cookies))
    .filter(Boolean)
    .sort((a, b) => b.confidence - a.confidence || a.name.localeCompare(b.name));
}

function detectTechnology(detector, headers, html, cookies) {
  const evidence = [];
  let version = null;

  for (const [headerName, rules] of Object.entries(detector.headers ?? {})) {
    const value = headers[headerName];
    if (!value) continue;

    for (const rule of rules) {
      const match = value.match(rule.pattern);
      if (!match) continue;

      evidence.push(`header:${headerName}`);
      if (!version && rule.version && match[rule.version]) {
        version = cleanVersion(match[rule.version]);
      }
    }
  }

  for (const pattern of detector.html ?? []) {
    const match = html.match(pattern);
    if (!match) continue;

    evidence.push('html');
    if (!version && match[1]) {
      version = cleanVersion(match[1]);
    }
  }

  for (const rule of detector.cookies ?? []) {
    if (cookies.match(rule.pattern)) {
      evidence.push('cookie');
    }
  }

  for (const pattern of detector.versionPatterns ?? []) {
    const match = html.match(pattern);
    if (match?.[1]) {
      version = cleanVersion(match[1]);
      break;
    }
  }

  if (evidence.length === 0) return null;

  return {
    name: detector.name,
    category: detector.category,
    confidence: Math.min(100, 45 + evidence.length * 25),
    version,
    evidence: [...new Set(evidence)]
  };
}

async function fetchWithTimeout(url, timeoutMs, policy) {
  let currentUrl = url;

  for (let redirectCount = 0; redirectCount <= 5; redirectCount += 1) {
    const response = await fetchOnce(currentUrl, timeoutMs);

    if (![301, 302, 303, 307, 308].includes(response.status)) {
      return response;
    }

    const location = response.headers.get('location');
    if (!location) return response;

    currentUrl = await assertUrlAllowed(new URL(location, currentUrl).toString(), policy);
  }

  throw new ScannerInputError('Too many redirects.');
}

async function fetchOnce(url, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'user-agent': 'WebTechView/0.1 (+https://local.dev)'
      }
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new ScannerInputError('The target website timed out.', 504);
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function headersToObject(headers) {
  const result = {};
  for (const [key, value] of headers.entries()) {
    result[key.toLowerCase()] = value;
  }
  return result;
}

function normalizeHeaders(headers) {
  return Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), String(value)])
  );
}

function cleanVersion(value) {
  return value.replace(/[^\d._-].*$/, '').replace(/_+/g, '.');
}
