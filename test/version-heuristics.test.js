import assert from 'node:assert/strict';
import { detectWithExternalRules } from '../src/wappalyzer-engine.js';

const technologies = detectWithExternalRules({
  rules: {
    categories: {
      1: 'CMS',
      2: 'JavaScript libraries'
    },
    technologies: [
      {
        name: 'WordPress',
        definition: {
          cats: [1],
          meta: {
            generator: '^WordPress(?: ([\\d.]+))?\\;version:\\1'
          }
        }
      },
      {
        name: 'WOW',
        definition: {
          cats: [2],
          scriptSrc: ['wow(?:\\.min)?\\.js(?:\\?ver=((?:\\d+\\.)+\\d+))?\\;version:\\1']
        }
      }
    ]
  },
  html: `
    <meta name="generator" content="WordPress 6.8.5">
    <script src="/wp-content/themes/site/assets/wow.min.js?ver=6.8.5"></script>
  `
});

assert.equal(find('WordPress').version, '6.8.5');
assert.equal(find('WOW').version, null);
assert.match(find('WOW').versionNote, /Suppressed/);

console.log('Version heuristic test passed.');

function find(name) {
  return technologies.find((technology) => technology.name === name);
}
