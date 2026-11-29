// Downloads the NASA 3D Resources shuttle parts, puts them together as one
// launch stack (orbiter, external tank, two boosters, Canadarm) and slims it
// for phones. Called from build.mjs.
//
// Source: https://github.com/nasa/NASA-3D-Resources (pinned commit below).
// NASA says these models are "free and without copyright"; usage follows the
// NASA media guidelines (credit NASA, no endorsement implied).

import fs from 'node:fs/promises';
import path from 'node:path';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { mergeDocuments, unpartition, prune, dedup, weld, simplify, draco } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';

const COMMIT = '11ebb4ee043715aefbba6aeec8a61746fad67fa7';
const BASE = `https://raw.githubusercontent.com/nasa/NASA-3D-Resources/${COMMIT}/3D%20Models/`;
export const SOURCES = {
  orbiter: 'Space%20Shuttle%20(D)/Space%20Shuttle%20(D).glb',
  tank: 'Space%20Shuttle%20Parts/External%20tank.glb',
  booster: 'Space%20Shuttle%20Parts/Solid%20Rocket%20Booster.glb',
  arm: 'Space%20Shuttle%20Remote%20Manipulator%20System%20(Canadarm)/Space%20Shuttle%20Remote%20Manipulator%20System%20(Canadarm).glb',
};
export const SOURCE_PAGE = 'https://github.com/nasa/NASA-3D-Resources';

// The source files are in inches, in a frame where X runs from tail to nose,
// Z points out of the payload bay and +Y is the left (port) side.
// These offsets put the parts where they sat on the launch pad.
const INCH = 0.0254;
const LAYOUT = {
  tankAftX: -600,      // tank bottom, a little behind the orbiter's tail
  tankZ: -335,         // tank centre, below the orbiter's belly
  boosterAftX: -770,   // booster bottoms reach below the tank
  boosterY: 268,       // boosters either side of the tank
  arm: [60, 88, 22],   // Canadarm centre, on the left sill of the bay
};

// Texture memory budget for the whole model, in bytes, mipmaps included.
const TEXTURE_BUDGET = 24 * 1024 * 1024;

async function download(name, cacheDir, log) {
  const file = path.join(cacheDir, `${name}-${COMMIT.slice(0, 8)}.glb`);
  try {
    const st = await fs.stat(file);
    if (st.size > 1000) return file;
  } catch {}
  log(`  downloading ${name}`);
  // A hung download must not hang the build: give up after a minute, and the
  // page falls back to the simple shuttle.
  const res = await fetch(BASE + SOURCES[name], { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 4).toString() !== 'glTF') throw new Error(`${name}: not a GLB file`);
  await fs.mkdir(cacheDir, { recursive: true });
  await fs.writeFile(file, buf);
  return file;
}

const floorPOT = (n) => 2 ** Math.floor(Math.log2(Math.max(1, n)));

export async function buildModel({ cacheDir, outFile, log = console.log }) {
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const files = {};
  for (const name of Object.keys(SOURCES)) files[name] = await download(name, cacheDir, log);

  const doc = await io.read(files.orbiter);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];

  // Wrap the orbiter, then merge the other parts in.
  const stack = doc.createNode('stack')
    .setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2]) // Z-up inches -> Y-up
    .setScale([INCH, INCH, INCH]);
  const orbiter = doc.createNode('orbiter');
  for (const n of scene.listChildren()) { scene.removeChild(n); orbiter.addChild(n); }
  stack.addChild(orbiter);
  scene.addChild(stack);

  // Each extra file has a "<3DSRoot>" node that turns it Y-up. We drop that
  // so everything shares the orbiter's frame, and keep the mesh inside.
  async function partMesh(name) {
    const before = new Set(root.listScenes());
    mergeDocuments(doc, await io.read(files[name]));
    const added = root.listScenes().filter((s) => !before.has(s));
    let meshNode = null;
    for (const s of added) {
      s.traverse((n) => { if (!meshNode && n.getMesh()) meshNode = n; });
    }
    // Bake the mesh node's own translation into a holder node.
    const holder = doc.createNode(name + '-mesh').setMesh(meshNode.getMesh())
      .setTranslation(meshNode.getTranslation()).setRotation(meshNode.getRotation()).setScale(meshNode.getScale());
    for (const s of added) {
      s.traverse((n) => n.dispose());
      s.dispose();
    }
    return holder;
  }

  const tankMesh = await partMesh('tank');
  const boosterMesh = await partMesh('booster');
  const armMesh = await partMesh('arm');

  // Measure the raw parts.
  const tmpScene = doc.createScene('tmp');
  const measure = (node) => { tmpScene.addChild(node); const b = getBounds(node); tmpScene.removeChild(node); return b; };
  const tb = measure(tankMesh);
  const bb = measure(boosterMesh);
  const ab = measure(armMesh);
  tmpScene.dispose();

  // External tank: nose towards +X, centred under the orbiter.
  const tank = doc.createNode('tank').addChild(tankMesh)
    .setTranslation([LAYOUT.tankAftX - tb.min[0], -(tb.min[1] + tb.max[1]) / 2, LAYOUT.tankZ - (tb.min[2] + tb.max[2]) / 2]);
  stack.addChild(tank);

  // Two boosters, one each side of the tank, sharing one mesh.
  const bx = LAYOUT.boosterAftX - bb.min[0];
  const bz = LAYOUT.tankZ - (bb.min[2] + bb.max[2]) / 2;
  const by = (bb.min[1] + bb.max[1]) / 2;
  const left = doc.createNode('booster-left').addChild(boosterMesh).setTranslation([bx, LAYOUT.boosterY - by, bz]);
  const rightMesh = doc.createNode('booster-mesh-2').setMesh(boosterMesh.getMesh())
    .setTranslation(boosterMesh.getTranslation());
  const right = doc.createNode('booster-right').addChild(rightMesh).setTranslation([bx, -LAYOUT.boosterY - by, bz]);
  stack.addChild(left).addChild(right);

  // Canadarm: lies along the left sill of the payload bay, shoulder forward.
  // Its file runs the arm along Y; turn it to run along X.
  const armCentre = [(ab.min[0] + ab.max[0]) / 2, (ab.min[1] + ab.max[1]) / 2, (ab.min[2] + ab.max[2]) / 2];
  const armPivot = doc.createNode('canadarm-pivot').addChild(armMesh)
    .setTranslation(armCentre.map((v) => -v));
  const arm = doc.createNode('canadarm').addChild(armPivot)
    .setRotation([0, 0, -Math.SQRT1_2, Math.SQRT1_2]) // Y -> X
    .setTranslation(LAYOUT.arm);
  orbiter.addChild(arm);

  // Drop the leftover empty scenes and the JPEG/PNG fallback copies.
  for (const s of root.listScenes()) if (s !== scene) s.dispose();
  root.setDefaultScene(scene);
  await doc.transform(unpartition(), prune(), dedup());

  // Textures: power-of-two, at most 1024, WebP. Then check the budget.
  doc.createExtension(EXTTextureWebP).setRequired(true);
  let texBytes = 0;
  for (const tex of root.listTextures()) {
    const img = tex.getImage();
    const meta = await sharp(img).metadata();
    const w = Math.min(1024, floorPOT(meta.width));
    const h = Math.min(1024, floorPOT(meta.height));
    // Opaque materials ignore alpha, but resizing would darken the colour
    // under transparent pixels (the booster texture is like that), so drop it.
    const opaque = tex.listParents().every((p) => !p.getAlphaMode || p.getAlphaMode() === 'OPAQUE');
    let src = img;
    if (opaque) src = await sharp(img).removeAlpha().png().toBuffer(); // separate pass: sharp resizes first
    const out = await sharp(src).resize(w, h, { fit: 'fill' }).webp({ quality: 82 }).toBuffer();
    tex.setImage(new Uint8Array(out)).setMimeType('image/webp');
    if (tex.getURI()) tex.setURI(tex.getURI().replace(/\.\w+$/, '.webp'));
    texBytes += Math.round(w * h * 4 * 4 / 3);
  }
  if (texBytes > TEXTURE_BUDGET) throw new Error(`model textures ${(texBytes / 1048576).toFixed(1)} MB, over budget`);

  await doc.transform(
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: 0.75, error: 0.0005 }),
    prune(),
    draco({ method: 'edgebreaker' }),
  );
  doc.createExtension(KHRDracoMeshCompression).setRequired(true);

  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await io.write(outFile, doc);
  const size = (await fs.stat(outFile)).size;
  return { size, texBytes, textures: root.listTextures().length };
}
