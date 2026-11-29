// Writes the finished site into public/.
//   1. patches the page (patch.mjs)
//   2. copies three.js r128 and its loaders from node_modules
//   3. downloads the NASA shuttle parts and slims them into one model
//   4. copies media/ (the film, when the parent adds it)
// Pure Node: no Python or system tools, so it runs on Vercel as is.

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { patch } from './patch.mjs';
import { buildModel } from './build-model.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(root, 'public');
const log = (...a) => console.log(...a);

async function copy(from, to) {
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.copyFile(from, to);
}

async function copyDir(from, to) {
  if (!existsSync(from)) return 0;
  let n = 0;
  for (const ent of await fs.readdir(from, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    const a = path.join(from, ent.name), b = path.join(to, ent.name);
    if (ent.isDirectory()) n += await copyDir(a, b);
    else { await copy(a, b); n++; }
  }
  return n;
}

const t0 = Date.now();
await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });

// 1. Libraries
const three = path.join(root, 'node_modules/three');
const pkg = JSON.parse(await fs.readFile(path.join(three, 'package.json'), 'utf8'));
if (pkg.version !== '0.128.0') throw new Error(`three.js ${pkg.version} found, r128 (0.128.0) needed`);
await copy(path.join(three, 'build/three.min.js'), path.join(out, 'lib/three.min.js'));
for (const f of ['loaders/GLTFLoader.js', 'loaders/DRACOLoader.js', 'controls/OrbitControls.js']) {
  await copy(path.join(three, 'examples/js', f), path.join(out, 'lib', path.basename(f)));
}
for (const f of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
  await copy(path.join(three, 'examples/js/libs/draco/gltf', f), path.join(out, 'lib/draco', f));
}
log('libraries copied (three.js r128)');

// 2. Model
try {
  const r = await buildModel({ cacheDir: path.join(root, '.cache'), outFile: path.join(out, 'models/shuttle.glb'), log });
  log(`model: ${(r.size / 1024).toFixed(0)} KB, ${r.textures} textures, ${(r.texBytes / 1048576).toFixed(1)} MB of texture memory`);
} catch (e) {
  if (process.env.STRICT_MODEL) throw e;
  console.warn('\n!!! The 3D model could not be built: ' + e.message);
  console.warn('!!! The page will show the simple shuttle instead. Set STRICT_MODEL=1 to make this fail.\n');
}

// 3. Media
const n = await copyDir(path.join(root, 'media'), path.join(out, 'media'));
const film = existsSync(path.join(root, 'media/launch.mp4')) ? 'media/launch.mp4' : null;
log(`media: ${n} file(s) copied; launch film ${film ? 'found' : 'not found, the page goes straight to the welcome sign'}`);

// 4. Page
const hash = crypto.createHash('sha1');
for (const f of ['src/index.html', 'src/extra1.js', 'build-model.mjs']) hash.update(await fs.readFile(path.join(root, f)));
if (existsSync(path.join(out, 'models/shuttle.glb'))) hash.update(await fs.readFile(path.join(out, 'models/shuttle.glb')));
const build = hash.digest('hex').slice(0, 10);
await fs.writeFile(path.join(out, 'index.html'), patch({ build, film }));
log(`page written (build ${build}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
