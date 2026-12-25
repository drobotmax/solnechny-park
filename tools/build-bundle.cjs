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

function concat(files, filename, checkOnly) {
  const parts = files.map((file) => {
    const src = fs.readFileSync(file, 'utf8');
    return `// === ${file} ===\n${src.trimEnd()}\n;`;
  });
  const raw = parts.join('\n');
  let code = raw;
  let minified = false;
  try {
    const esbuild = require('esbuild');
    code = esbuild.transformSync(raw, {
      loader: 'js',
      minify: true,
      target: 'es2020',
      legalComments: 'none',
    }).code;
    minified = true;
  } catch (err) {
    if (checkOnly) throw err;
  }
  new vm.Script(code, { filename });
  const hash = crypto.createHash('sha256').update(code).digest('hex').slice(0, 10);
  if (!checkOnly) fs.writeFileSync(filename, code);
  return {
    filename,
    files: files.length,
    rawBytes: Buffer.byteLength(raw),
    bytes: Buffer.byteLength(code),
    minified,
    hash,
  };
}

const checkOnly = process.argv.includes('--check');
const main = concat(SCRIPTS, 'park.bundle.js', checkOnly);

const htmlPath = 'park.html';
let html = fs.readFileSync(htmlPath, 'utf8');
const tagRe = /<script src="park\.bundle\.js(\?v=[a-z0-9-]+)?"><\/script>/;
if (checkOnly) {
  const expected = `<script src="park.bundle.js?v=${main.hash}"></script>`;
  const diskHash = crypto.createHash('sha256').update(fs.readFileSync('park.bundle.js', 'utf8')).digest('hex').slice(0, 10);
  if (!html.includes(expected) || diskHash !== main.hash) {
    console.error('park.bundle.js or park.html is out of date. Run: npm run build:bundle');
    process.exit(1);
  }
} else if (tagRe.test(html)) {
  const updated = html.replace(tagRe, `<script src="park.bundle.js?v=${main.hash}"></script>`);
  if (updated !== html) fs.writeFileSync(htmlPath, updated);
}

console.log(JSON.stringify({ main }, null, 2));
