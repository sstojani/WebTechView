import crypto from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultTokensPath = path.join(rootDir, 'data', 'api-tokens.json');
const tokenPrefix = 'wtv_';

export async function createApiToken({ name, rateLimitMax, rateLimitWindowSeconds }) {
  const tokens = await readTokenRecords();
  const secret = `${tokenPrefix}${crypto.randomBytes(24).toString('base64url')}`;
  const record = {
    id: crypto.randomUUID(),
    name: name || 'Untitled token',
    tokenHash: hashToken(secret),
    tokenPreview: previewToken(secret),
    rateLimitMax,
    rateLimitWindowSeconds,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  tokens.push(record);
  await writeTokenRecords(tokens);

  return {
    token: secret,
    record: publicTokenRecord(record)
  };
}

export async function listApiTokens() {
  const tokens = await readTokenRecords();
  return tokens.map(publicTokenRecord);
}

export async function findApiToken(secret) {
  if (!secret) return null;

  const tokenHash = hashToken(secret);
  const tokens = await readTokenRecords();
  const record = tokens.find((token) => token.tokenHash === tokenHash);
  return record ? publicTokenRecord(record) : null;
}

export async function recordTokenUsage(id, { isScan = false } = {}) {
  if (!id) return null;

  const tokens = await readTokenRecords();
  const index = tokens.findIndex((token) => token.id === id);
  if (index === -1) return null;

  const usage = tokens[index].usage ?? { requests: 0, scans: 0 };
  usage.requests += 1;
  if (isScan) usage.scans += 1;

  tokens[index] = {
    ...tokens[index],
    usage,
    lastUsedAt: new Date().toISOString()
  };

  await writeTokenRecords(tokens);
  return publicTokenRecord(tokens[index]);
}

export async function updateApiToken(id, updates) {
  const tokens = await readTokenRecords();
  const index = tokens.findIndex((token) => token.id === id);
  if (index === -1) return null;

  tokens[index] = {
    ...tokens[index],
    ...pickDefined({
      name: updates.name,
      rateLimitMax: updates.rateLimitMax,
      rateLimitWindowSeconds: updates.rateLimitWindowSeconds
    }),
    updatedAt: new Date().toISOString()
  };

  await writeTokenRecords(tokens);
  return publicTokenRecord(tokens[index]);
}

export async function deleteApiToken(id) {
  const tokens = await readTokenRecords();
  const nextTokens = tokens.filter((token) => token.id !== id);
  if (nextTokens.length === tokens.length) return false;
  await writeTokenRecords(nextTokens);
  return true;
}

function publicTokenRecord(record) {
  return {
    id: record.id,
    name: record.name,
    tokenPreview: record.tokenPreview,
    rateLimitMax: record.rateLimitMax,
    rateLimitWindowSeconds: record.rateLimitWindowSeconds,
    usage: record.usage ?? { requests: 0, scans: 0 },
    lastUsedAt: record.lastUsedAt ?? null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
}

async function readTokenRecords() {
  try {
    return JSON.parse(await readFile(getTokensPath(), 'utf8'));
  } catch {
    return [];
  }
}

async function writeTokenRecords(tokens) {
  const tokensPath = getTokensPath();
  await mkdir(path.dirname(tokensPath), { recursive: true });
  await writeFile(tokensPath, `${JSON.stringify(tokens, null, 2)}\n`, 'utf8');
}

function getTokensPath() {
  return process.env.WEBTECHVIEW_TOKEN_STORE_PATH || defaultTokensPath;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function previewToken(token) {
  return `${token.slice(0, 8)}...${token.slice(-4)}`;
}

function pickDefined(value) {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined));
}
