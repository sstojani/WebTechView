import assert from 'node:assert/strict';

process.env.WEBTECHVIEW_DISABLE_EXTERNAL_DB = '1';

import { detectTechnologies } from '../src/scanner.js';

const technologies = detectTechnologies({
  headers: {
    server: 'nginx/1.24.0',
    'x-powered-by': 'PHP/8.2.12'
  },
  html: `
    <meta name="generator" content="WordPress 6.5.4">
    <script src="/wp-includes/js/jquery/jquery.min.js?ver=3.7.1"></script>
    <script src="https://www.googletagmanager.com/gtm.js?id=GTM-ABC123"></script>
  `
});

assert.equal(find('nginx').version, '1.24.0');
assert.equal(find('PHP').version, '8.2.12');
assert.equal(find('WordPress').version, '6.5.4');
assert.equal(find('jQuery').version, '3.7.1');
assert.ok(find('Google Tag Manager'));

console.log('Smoke test passed.');

function find(name) {
  return technologies.find((technology) => technology.name === name);
}
