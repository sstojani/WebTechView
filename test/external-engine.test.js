import assert from 'node:assert/strict';
import { detectWithExternalRules } from '../src/wappalyzer-engine.js';

const technologies = detectWithExternalRules({
  rules: {
    categories: {
      1: 'CMS',
      2: 'JavaScript libraries',
      3: 'Databases'
    },
    technologies: [
      {
        name: 'WordPress',
        definition: {
          cats: [1],
          html: ['/wp-content/'],
          implies: ['MySQL']
        }
      },
      {
        name: 'jQuery',
        definition: {
          cats: [2],
          scriptSrc: ['jquery(?:[^"\']*)\\.js\\?ver=([\\d.]+)\\;version:\\1']
        }
      },
      {
        name: 'MySQL',
        definition: {
          cats: [3]
        }
      }
    ]
  },
  html: `
    <link rel="stylesheet" href="/wp-content/themes/site/style.css">
    <script src="/wp-includes/js/jquery/jquery.min.js?ver=3.7.1"></script>
  `
});

assert.equal(find('WordPress').category, 'CMS');
assert.equal(find('jQuery').version, '3.7.1');
assert.equal(find('MySQL').evidence[0], 'implied-by:WordPress');

console.log('External engine test passed.');

function find(name) {
  return technologies.find((technology) => technology.name === name);
}
