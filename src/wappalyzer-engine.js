const DEFAULT_CONFIDENCE = 100;

export function detectWithExternalRules({ rules, headers = {}, html = '', cookies = '' }) {
  const normalizedHeaders = normalizeHeaders(headers);
  const cookieMap = parseCookies(cookies);
  const meta = extractMeta(html);
  const scripts = extractScriptSources(html);
  const technologyMap = new Map();

  for (const { name, definition } of rules.technologies) {
    const matches = [];
    let version = null;

    collectMatches(matches, 'html', definition.html, [html]);
    collectMatches(matches, 'text', definition.text, [stripTags(html)]);
    collectMatches(matches, 'scripts', definition.scripts, scripts);
    collectMatches(matches, 'scriptSrc', definition.scriptSrc, scripts);
    collectMatches(matches, 'css', definition.css, [html]);
    collectHeaderMatches(matches, definition.headers, normalizedHeaders);
    collectCookieMatches(matches, definition.cookies, cookieMap);
    collectMetaMatches(matches, definition.meta, meta);

    if (matches.length === 0) continue;

    for (const match of matches) {
      if (!version && match.version) version = match.version;
    }

    const category = getCategory(definition, rules.categories);
    technologyMap.set(name, {
      name,
      category,
      confidence: getConfidence(matches),
      version,
      matches,
      evidence: [...new Set(matches.map((match) => match.evidence))]
    });
  }

  applyWordPressVersionHeuristics(technologyMap);
  applyImpliedTechnologies(technologyMap, rules);

  return [...technologyMap.values()]
    .map(({ matches, ...technology }) => technology)
    .sort((a, b) => b.confidence - a.confidence || a.name.localeCompare(b.name));
}

function collectHeaderMatches(matches, rules, headers) {
  if (!rules) return;

  for (const [name, patterns] of Object.entries(rules)) {
    const value = headers[name.toLowerCase()];
    if (!value) continue;
    collectMatches(matches, `header:${name.toLowerCase()}`, patterns, [value]);
  }
}

function collectCookieMatches(matches, rules, cookies) {
  if (!rules) return;

  for (const [name, patterns] of Object.entries(rules)) {
    const value = cookies[name.toLowerCase()];
    if (!value) continue;
    collectMatches(matches, `cookie:${name.toLowerCase()}`, patterns, [`${name}=${value}`]);
  }
}

function collectMetaMatches(matches, rules, meta) {
  if (!rules) return;

  for (const [name, patterns] of Object.entries(rules)) {
    const values = meta[name.toLowerCase()] ?? [];
    collectMatches(matches, `meta:${name.toLowerCase()}`, patterns, values);
  }
}

function collectMatches(matches, evidence, rules, values) {
  for (const rawRule of toArray(rules)) {
    const rule = parsePatternRule(rawRule);
    if (!rule.pattern) continue;

    for (const value of values) {
      const match = value.match(rule.pattern);
      if (!match) continue;

      matches.push({
        evidence,
        confidence: rule.confidence,
        matchedValue: value,
        patternSource: rule.patternSource,
        version: extractVersion(rule.version, match)
      });
    }
  }
}

function parsePatternRule(rawRule) {
  if (rawRule instanceof RegExp) {
    return { pattern: rawRule, confidence: DEFAULT_CONFIDENCE, version: null };
  }

  if (typeof rawRule !== 'string') {
    return { pattern: null, confidence: DEFAULT_CONFIDENCE, version: null };
  }

  const [patternSource, ...attributes] = rawRule.split('\\;');
  const rule = {
    pattern: compilePattern(patternSource),
    patternSource,
    confidence: DEFAULT_CONFIDENCE,
    version: null
  };

  for (const attribute of attributes) {
    const [key, value] = attribute.split(':');
    if (key === 'confidence') rule.confidence = Number(value) || DEFAULT_CONFIDENCE;
    if (key === 'version') rule.version = value;
  }

  return rule;
}

function compilePattern(source) {
  try {
    return new RegExp(source, 'i');
  } catch {
    return null;
  }
}

function extractVersion(template, match) {
  if (!template) return null;

  const value = template.replace(/\\(\d+)/g, (_, index) => match[Number(index)] ?? '');
  return value ? cleanVersion(value) : null;
}

function getConfidence(matches) {
  return Math.max(...matches.map((match) => match.confidence), DEFAULT_CONFIDENCE);
}

function getCategory(definition, categories) {
  const firstCategory = toArray(definition.cats)[0];
  if (firstCategory === undefined) return 'Unknown';
  return categories[String(firstCategory)] ?? String(firstCategory);
}

function applyImpliedTechnologies(technologyMap, rules) {
  let changed = true;

  while (changed) {
    changed = false;

    for (const [name, technology] of [...technologyMap.entries()]) {
      const definition = rules.technologies.find((rule) => rule.name === name)?.definition;

      for (const impliedName of toArray(definition?.implies).map(cleanTechnologyReference)) {
        if (!impliedName || technologyMap.has(impliedName)) continue;

        const impliedDefinition = rules.technologies.find((rule) => rule.name === impliedName)?.definition;
        technologyMap.set(impliedName, {
          name: impliedName,
          category: impliedDefinition ? getCategory(impliedDefinition, rules.categories) : 'Inferred',
          confidence: Math.max(50, Math.min(85, technology.confidence - 15)),
          version: null,
          evidence: [`implied-by:${name}`]
        });
        changed = true;
      }
    }
  }
}

function applyWordPressVersionHeuristics(technologyMap) {
  const wordpress = technologyMap.get('WordPress');
  if (!wordpress?.version) return;

  for (const technology of technologyMap.values()) {
    if (technology.name === 'WordPress' || technology.version !== wordpress.version) continue;

    const suspiciousAssetVersion = technology.matches?.some((match) =>
      /[?&]ver=/.test(match.matchedValue ?? '') &&
      /\/wp-(?:content|includes)\//i.test(match.matchedValue ?? '')
    );

    if (suspiciousAssetVersion) {
      technology.version = null;
      technology.versionNote = `Suppressed because ${wordpress.version} also appears as the WordPress version and the match came from a WordPress asset query string.`;
    }
  }
}

function cleanTechnologyReference(value) {
  if (typeof value !== 'string') return null;
  return value.split('\\;')[0];
}

function extractScriptSources(html) {
  return [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map((match) => match[1]);
}

function extractMeta(html) {
  const result = {};

  for (const match of html.matchAll(/<meta\b([^>]+)>/gi)) {
    const attrs = parseAttributes(match[1]);
    const name = (attrs.name ?? attrs.property ?? '').toLowerCase();
    const content = attrs.content ?? '';
    if (!name || !content) continue;
    result[name] ??= [];
    result[name].push(content);
  }

  return result;
}

function parseAttributes(source) {
  const attrs = {};

  for (const match of source.matchAll(/([\w:-]+)=["']([^"']*)["']/g)) {
    attrs[match[1].toLowerCase()] = match[2];
  }

  return attrs;
}

function parseCookies(cookies) {
  const result = {};
  const cookieLines = Array.isArray(cookies) ? cookies : String(cookies).split(/,\s*(?=[^;,]+=)/);

  for (const line of cookieLines) {
    const [pair] = String(line).split(';');
    const index = pair.indexOf('=');
    if (index === -1) continue;
    result[pair.slice(0, index).trim().toLowerCase()] = pair.slice(index + 1).trim();
  }

  return result;
}

function normalizeHeaders(headers) {
  return Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), String(value)])
  );
}

function stripTags(html) {
  return html.replace(/<[^>]+>/g, ' ');
}

function toArray(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function cleanVersion(value) {
  return value.replace(/[^\d._-].*$/, '').replace(/_+/g, '.');
}
