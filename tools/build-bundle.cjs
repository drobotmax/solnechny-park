// Concatenate the 55 browser modules into one shipped park.bundle.js
// while keeping individual source files intact for unit tests and checks.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

process.chdir(path.resolve(__dirname, '..'));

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

const parts = SCRIPTS.map((file) => {
  const src = fs.readFileSync(file, 'utf8');
  return `// === ${file} ===\n${src.trimEnd()}\n;`;
});

const bundle = parts.join('\n');
// Validate syntax before writing the shipped bundle.
new vm.Script(bundle, { filename: 'park.bundle.js' });

fs.writeFileSync('park.bundle.js', bundle);
const hash = crypto.createHash('sha256').update(bundle).digest('hex').slice(0, 10);

const htmlPath = 'park.html';
let html = fs.readFileSync(htmlPath, 'utf8');
const tagRe = /<script src="park\.bundle\.js(\?v=[a-z0-9-]+)?"><\/script>/;
if (tagRe.test(html)) {
  const updated = html.replace(tagRe, `<script src="park.bundle.js?v=${hash}"></script>`);
  if (updated !== html) fs.writeFileSync(htmlPath, updated);
}

console.log(JSON.stringify({
  files: SCRIPTS.length,
  bytes: Buffer.byteLength(bundle),
  hash,
}, null, 2));
