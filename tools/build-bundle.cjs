// Concatenate browser modules into park.bundle.js and park-mesh-worker.bundle.js
// while keeping individual source files intact for unit tests and checks.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

process.chdir(path.resolve(__dirname, '..'));

const MESH_WORKER_SCRIPTS = [
  'park-ticket-office.js',
  'park-transylvania.js',
  'park-upside-down-house.js',
  'park-house-surroundings.js',
  'park-veranda.js',
  'park-avenue-gardens.js',
  'park-central-alley.js',
  'park-avenue-junction.js',
  'park-safari-avenue.js',
  'park-avenue-picnic.js',
  'park-khutorok.js',
  'park-avenue-train.js',
  'park-yesenin-shape.js',
  'park-scanned-landmarks.js',
  'park-yesenin-garden.js',
  'park-garden-junction.js',
  'park-khutorok-toilet.js',
  'park-khutorok-lane.js',
  'park-suspension-bridge.js',
  'park-zoo.js',
  'park-challenges.js',
  'park-photo.js',
  'park-venues.js',
  'park-outing.js',
  'park-opposite-bank.js',
  'park-outing-meshes.js',
  'park-island.js',
  'park-shore-roof.js',
  'park-administration.js',
  'park-rink-site.js',
  'park-planetarium.js',
  'park-ferris.js',
  'park-east-courts.js',
  'park-facades.js',
  'park-meshes.js',
  'park-mesh-worker.js',
];

const SCRIPTS = [
  'spz.js',
  'habitat-sites.js',
  'mallards.js',
  'pigeons.js',
  'doom-birds.js',
  'forest-birds.js',
  'gulls.js',
  'dogs.js',
  'park-ticket-office.js',
  'park-transylvania.js',
  'park-upside-down-house.js',
  'park-house-surroundings.js',
  'park-veranda.js',
  'park-avenue-gardens.js',
  'park-central-alley.js',
  'park-avenue-junction.js',
  'park-safari-avenue.js',
  'park-avenue-picnic.js',
  'park-khutorok.js',
  'park-avenue-train.js',
  'park-yesenin-shape.js',
  'park-scanned-landmarks.js',
  'park-yesenin-garden.js',
  'park-garden-junction.js',
  'park-khutorok-toilet.js',
  'park-khutorok-lane.js',
  'park-suspension-bridge.js',
  'park-zoo.js',
  'park-challenges.js',
  'park-photo.js',
  'park-venues.js',
  'park-survival.js',
  'park-outing.js',
  'park-opposite-bank.js',
  'park-outing-meshes.js',
  'park-island.js',
  'park-shore-roof.js',
  'park-administration.js',
  'park-rink-site.js',
  'park-planetarium.js',
  'park-ferris.js',
  'park-east-courts.js',
  'park-facades.js',
  'park-meshes.js',
  'park-stroller.js',
  'park-atmosphere.js',
  'park-performance.js',
  'park-streaming.js',
  'small-wildlife.js',
  'park-audio.js',
  'park-gaussians.js',
  'park-wake.js',
  'park-photo-ui.js',
  'park-world-ui.js',
  'park.js',
];

function concat(files, filename, prelude = '') {
  const parts = files.map((file) => {
    const src = fs.readFileSync(file, 'utf8');
    return `// === ${file} ===\n${src.trimEnd()}\n;`;
  });
  const code = prelude + parts.join('\n');
  new vm.Script(code, { filename });
  const hash = crypto.createHash('sha256').update(code).digest('hex').slice(0, 10);
  fs.writeFileSync(filename, code);
  return { filename, files: files.length, bytes: Buffer.byteLength(code), hash };
}

const worker = concat(MESH_WORKER_SCRIPTS, 'park-mesh-worker.bundle.js');
const prelude = `window.__PARK_MESH_WORKER_URL = 'park-mesh-worker.bundle.js?v=${worker.hash}';\n`;
const main = concat(SCRIPTS, 'park.bundle.js', prelude);

const htmlPath = 'park.html';
let html = fs.readFileSync(htmlPath, 'utf8');
const tagRe = /<script src="park\.bundle\.js(\?v=[a-z0-9-]+)?"><\/script>/;
if (tagRe.test(html)) {
  const updated = html.replace(tagRe, `<script src="park.bundle.js?v=${main.hash}"></script>`);
  if (updated !== html) fs.writeFileSync(htmlPath, updated);
}

console.log(JSON.stringify({ main, worker }, null, 2));
