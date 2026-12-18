// Node's VM tests need the same island manifest as the browser, without bundling the app.
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const units = new Map(Array.from(read('js/contentLoader.js').matchAll(
  /(\w+):\s*\(\)\s*=>\s*import\(["']\.\.\/(data\/units\/[^"']+)["']\)/g
), m => [m[1], m[2]]));
const startup = Array.from(read('main.js').matchAll(/import ["']\.\/(data\/[^"']+)["']/g), m => m[1]);
const all = startup.flatMap(file => file === 'data/curriculum.js' ? [...units.values(), file] : [file]);
module.exports = { startup, units, all };
