// Stamps CSS/JS links in index.html with a content hash (?v=...), so a new page never runs with stale cached assets.
// Run before committing: node tools/stamp.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const page = path.join(root, 'index.html');
let html = fs.readFileSync(page, 'utf8');

html = html.replace(/(href|src)="((?:css|js|img)\/[^"?]+)(\?v=[0-9a-f]+)?"/g, (m, attr, file) => {
  const hash = crypto.createHash('sha1').update(fs.readFileSync(path.join(root, file))).digest('hex').slice(0, 8);
  return `${attr}="${file}?v=${hash}"`;
});
fs.writeFileSync(page, html);
console.log('stamped', (html.match(/\?v=[0-9a-f]{8}/g) || []).length, 'assets');
