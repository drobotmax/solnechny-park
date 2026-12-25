// Concatenate browser modules into park.bundle.js while keeping individual
// source files intact for unit tests and checks.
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
  'park-water.js',
  'park-photo.js',
  'park-venues.js',
  'park-survival.js',
  'park-skating.js',
  'park-outing.js',
  'park-opposite-bank.js',
  'park-visitor-model.js',
  'park-outing-meshes.js',
  'park-island.js',
  'park-shore-roof.js',
  'park-administration.js',
  'park-rink-site.js',
  'park-planetarium.js',
  'park-ferris.js',
  'park-east-courts.js',
  'park-facades.js',
  'park-polyfork-models.js',
  'park-polyfork.js',
  'park-street-furniture.js',
  'park-meshes.js',
  'park-mesh-format.js',
  'park-stroller.js',
  'park-atmosphere.js',
  'park-performance.js',
  'park-streaming.js',
  'park-city.js',
  'park-city-life.js',
  'small-wildlife.js',
  'park-audio.js',
  'park-gaussians.js',
  'park-wake.js',
  'park-photo-ui.js',
  'park-world-ui.js',
  'park-groundcover.js',
  'park-visitor-places.js',
  'park-zoo-feeding.js',
  'park-surface-details.js',
  'park-skate-art.js',
  'park-profile.js',
  'park-walk-checkpoint.js',
  'park-journal.js',
  'park-gamepad.js',
  'park-room-protocol.js',
  'park-multiplayer.js',
  'park.js',
];

function concat(files, filename) {
  const parts = files.map((file) => {
    const src = fs.readFileSync(file, 'utf8');
    return `// === ${file} ===\n${src.trimEnd()}\n;`;
  });
  const code = parts.join('\n');
  new vm.Script(code, { filename });
  const hash = crypto.createHash('sha256').update(code).digest('hex').slice(0, 10);
  fs.writeFileSync(filename, code);
  return { filename, files: files.length, bytes: Buffer.byteLength(code), hash };
}

const main = concat(SCRIPTS, 'park.bundle.js');

const htmlPath = 'park.html';
let html = fs.readFileSync(htmlPath, 'utf8');
const tagRe = /<script src="park\.bundle\.js(\?v=[a-z0-9-]+)?"><\/script>/;
if (tagRe.test(html)) {
  const updated = html.replace(tagRe, `<script src="park.bundle.js?v=${main.hash}"></script>`);
  if (updated !== html) fs.writeFileSync(htmlPath, updated);
}

if (process.argv.includes('--check')) {
  const expected = `<script src="park.bundle.js?v=${main.hash}"></script>`;
  if (!fs.readFileSync(htmlPath, 'utf8').includes(expected)) {
    console.error('park.html bundle tag mismatch');
    process.exit(1);
  }
}

console.log(JSON.stringify({ main }, null, 2));
