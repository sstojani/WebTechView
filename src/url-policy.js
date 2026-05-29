import dns from 'node:dns/promises';
import net from 'node:net';
import { ScannerInputError } from './errors.js';

export async function assertUrlAllowed(inputUrl, { allowedHosts = [], blockedHosts = [] } = {}) {
  const url = normalizeUrl(inputUrl);
  const hostname = url.hostname.toLowerCase();

  if (blockedHosts.some((pattern) => hostMatches(hostname, pattern))) {
    throw new ScannerInputError('This host is blocked by policy.');
  }

  if (allowedHosts.length > 0 && !allowedHosts.some((pattern) => hostMatches(hostname, pattern))) {
    throw new ScannerInputError('This host is not allowed by policy.');
  }

  await assertPublicHost(hostname);

  return url.toString();
}

export function normalizeUrl(value) {
  if (!value || typeof value !== 'string') {
    throw new ScannerInputError('A url is required.');
  }

  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  let parsed;

  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new ScannerInputError('The provided url is invalid.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new ScannerInputError('Only http and https urls are supported.');
  }

  parsed.hash = '';
  parsed.username = '';
  parsed.password = '';

  return parsed;
}

async function assertPublicHost(hostname) {
  if (isBlockedHostname(hostname)) {
    throw new ScannerInputError('Private, local, and internal hosts are not allowed.');
  }

  if (net.isIP(hostname)) {
    assertPublicIp(hostname);
    return;
  }

  let addresses;

  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new ScannerInputError('Could not resolve the target host.');
  }

  if (addresses.length === 0) {
    throw new ScannerInputError('Could not resolve the target host.');
  }

  for (const address of addresses) {
    assertPublicIp(address.address);
  }
}

function assertPublicIp(address) {
  if (isPrivateIp(address)) {
    throw new ScannerInputError('Private, local, and internal IP addresses are not allowed.');
  }
}

function isBlockedHostname(hostname) {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  );
}

function isPrivateIp(address) {
  if (address.includes(':')) return isPrivateIpv6(address);

  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return true;
  const [a, b] = parts;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

function isPrivateIpv6(address) {
  const normalized = address.toLowerCase();
  return (
    normalized === '::1' ||
    normalized === '::' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80:') ||
    normalized.startsWith('ff')
  );
}

function hostMatches(hostname, pattern) {
  const normalized = pattern.toLowerCase();
  if (normalized === '*') return true;
  if (normalized.startsWith('*.')) {
    const suffix = normalized.slice(1);
    return hostname.endsWith(suffix) && hostname !== normalized.slice(2);
  }
  return hostname === normalized;
}
