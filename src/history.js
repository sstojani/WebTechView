import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const historyPath = path.join(rootDir, 'data', 'scan-history.jsonl');

export async function appendScanHistory(scan) {
  await mkdir(path.dirname(historyPath), { recursive: true });

  const record = {
    scannedAt: scan.meta.scannedAt,
    url: scan.url,
    finalUrl: scan.finalUrl,
    status: scan.status,
    technologyCount: scan.technologies.length,
    technologies: scan.technologies.map(({ name, category, version, confidence }) => ({
      name,
      category,
      version,
      confidence
    }))
  };

  const current = await readHistoryLines();
  current.push(JSON.stringify(record));
  await writeFile(historyPath, `${current.slice(-1000).join('\n')}\n`, 'utf8');
}

export async function readScanHistory(limit = 100) {
  const lines = await readHistoryLines();

  return lines
    .slice(-limit)
    .reverse()
    .map((line) => JSON.parse(line));
}

async function readHistoryLines() {
  try {
    const content = await readFile(historyPath, 'utf8');
    return content.split(/\r?\n/).filter(Boolean);
  } catch {
    return [];
  }
}
