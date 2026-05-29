import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const repo = process.env.TECH_DB_REPO ?? 'enthec/webappanalyzer';
const branch = process.env.TECH_DB_BRANCH ?? 'main';
const outputDir = path.resolve('data');
const treeUrl = `https://api.github.com/repos/${repo}/git/trees/${branch}?recursive=1`;
const rawBaseUrl = `https://raw.githubusercontent.com/${repo}/${branch}`;

console.log(`Downloading technology fingerprints from ${repo}...`);

const treeResponse = await fetchJson(treeUrl);
const files = treeResponse.tree
  .filter((entry) => entry.type === 'blob')
  .map((entry) => entry.path);

const categoryPath = findFirst(files, [
  'src/categories.json',
  'categories.json'
]);
const technologyPaths = files.filter((file) =>
  /^src\/technologies\/.+\.json$/i.test(file) || /^technologies\/.+\.json$/i.test(file)
);
const combinedPath = findFirst(files, [
  'src/technologies.json',
  'technologies.json',
  'apps.json'
]);

let technologies = {};

if (technologyPaths.length > 0) {
  for (const file of technologyPaths) {
    const data = await fetchJson(`${rawBaseUrl}/${file}`);
    technologies = { ...technologies, ...unwrapTechnologies(data) };
  }
} else if (combinedPath) {
  const data = await fetchJson(`${rawBaseUrl}/${combinedPath}`);
  technologies = unwrapTechnologies(data);
} else {
  throw new Error('Could not find technology JSON files in the selected repository.');
}

const categories = categoryPath ? await fetchJson(`${rawBaseUrl}/${categoryPath}`) : {};

await mkdir(outputDir, { recursive: true });
await writeFile(
  path.join(outputDir, 'technologies.json'),
  `${JSON.stringify(technologies, null, 2)}\n`,
  'utf8'
);
await writeFile(
  path.join(outputDir, 'categories.json'),
  `${JSON.stringify(categories, null, 2)}\n`,
  'utf8'
);

console.log(`Saved ${Object.keys(technologies).length} technologies to data/technologies.json`);
console.log(`Saved categories to data/categories.json`);

function unwrapTechnologies(data) {
  if (data?.technologies && typeof data.technologies === 'object') return data.technologies;
  if (data?.apps && typeof data.apps === 'object') return data.apps;
  return data;
}

function findFirst(files, candidates) {
  return candidates.find((candidate) => files.includes(candidate));
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      accept: 'application/vnd.github+json, application/json',
      'user-agent': 'WebTechView technology database updater'
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
  }

  return response.json();
}
