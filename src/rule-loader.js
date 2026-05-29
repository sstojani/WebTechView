import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const technologiesPath = path.join(rootDir, 'data', 'technologies.json');
const categoriesPath = path.join(rootDir, 'data', 'categories.json');

export function loadExternalRules() {
  try {
    const technologies = JSON.parse(readFileSync(technologiesPath, 'utf8'));
    const categories = readOptionalJson(categoriesPath);

    return {
      source: 'external',
      categories: normalizeCategories(categories),
      technologies: Object.entries(technologies).map(([name, definition]) => ({
        name,
        definition
      }))
    };
  } catch {
    return null;
  }
}

function readOptionalJson(filePath) {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return {};
  }
}

function normalizeCategories(categories) {
  if (!categories || typeof categories !== 'object') return {};

  const result = {};

  for (const [key, value] of Object.entries(categories)) {
    if (typeof value === 'string') {
      result[key] = value;
    } else if (value?.name) {
      result[key] = value.name;
      if (value.id !== undefined) result[String(value.id)] = value.name;
    }
  }

  return result;
}
