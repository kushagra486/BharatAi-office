// Generates the blocky characters for the employees added in v1.6.0, on the
// exact rig of the original 11 hand-made models (see SOURCE-README.md):
// named, flat-colored boxes — each an indexed 8-vertex box with only
// POSITION + COLOR_0 (no normals, no material), so three.js shades them
// flat exactly like the originals. 2.09 units tall, facing +Z.
//
// Usage (from frontend/):  node assets-src/minecraft-characters/generate.mjs
// Writes public/office-3d/characters/<id>.glb and assets-src copies.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, '..', '..', 'public', 'office-3d', 'characters');

// --- rig: the original models' part boxes ([min], [max]) --------------------
const RIG = {
  leg_l: [[-0.25, 0, -0.125], [0, 0.75, 0.125]],
  leg_r: [[0, 0, -0.125], [0.25, 0.75, 0.125]],
  torso: [[-0.25, 0.75, -0.125], [0.25, 1.5, 0.125]],
  arm_l: [[-0.5, 0.75, -0.125], [-0.25, 1.5, 0.125]],
  arm_r: [[0.25, 0.75, -0.125], [0.5, 1.5, 0.125]],
  head: [[-0.25, 1.5, -0.25], [0.25, 2.0, 0.25]],
  hair_top: [[-0.265, 1.95, -0.265], [0.265, 2.09, 0.265]],
  hair_back: [[-0.26, 1.52, -0.33], [0.26, 1.9, -0.23]],
  hair_side_l: [[-0.31, 1.55, -0.225], [-0.23, 1.85, 0.225]],
  hair_side_r: [[0.23, 1.55, -0.225], [0.31, 1.85, 0.225]],
};

// Extra parts per accessory, same box format.
const ACCESSORY = {
  glasses: { glasses: [[-0.19, 1.74, 0.235], [0.19, 1.8, 0.265]] },
  longHair: { hair_long: [[-0.26, 1.2, -0.33], [0.26, 1.55, -0.23]] },
  bun: { hair_bun: [[-0.12, 2.09, -0.12], [0.12, 2.2, 0.12]] },
  beard: { beard: [[-0.2, 1.5, 0.235], [0.2, 1.62, 0.265]] },
  badge: { badge: [[0.05, 1.18, 0.125], [0.17, 1.32, 0.15]] },
  tie: { tie: [[-0.04, 1.06, 0.125], [0.04, 1.46, 0.145]] },
  collar: { collar: [[-0.12, 1.4, 0.125], [0.12, 1.5, 0.145]] },
  sash: { sash: [[-0.26, 1.16, 0.125], [0.26, 1.28, 0.155]] },
  phone: { phone: [[0.32, 0.86, 0.125], [0.44, 1.06, 0.17]] },
  briefcase: { briefcase: [[-0.52, 0.5, -0.12], [-0.46, 0.78, 0.14]] },
  headset: {
    headset_band: [[-0.29, 2.06, -0.04], [0.29, 2.12, 0.04]],
    headset_ear: [[-0.3, 1.66, -0.06], [-0.25, 1.82, 0.06]],
    headset_mic: [[-0.27, 1.6, 0.06], [-0.24, 1.64, 0.27]],
  },
  hoodie: { hood: [[-0.27, 1.42, -0.27], [0.27, 1.52, 0.27]] },
};

// Colors are stored raw in COLOR_0, the same convention as the originals.
const CHARACTERS = {
  aanya: { skin: '#c98d66', hair: '#1b1410', top: '#3b3f8f', legs: '#26262b', extras: ['longHair', 'badge'], extraColors: { hair_long: '#1b1410', badge: '#f2f2f2' } },
  aditya: { skin: '#a8714d', hair: '#2a1b12', top: '#6b7280', legs: '#2b2b2e', extras: ['glasses'], extraColors: { glasses: '#1e1e1e' } },
  kabir: { skin: '#b97d55', hair: '#111111', top: '#c98a1b', legs: '#1f2937', extras: ['hoodie', 'phone'], extraColors: { hood: '#b07612', phone: '#222222' } },
  zoya: { skin: '#d39c78', hair: '#3a2416', top: '#0f766e', legs: '#262626', extras: ['longHair', 'glasses'], extraColors: { hair_long: '#3a2416', glasses: '#14b8a6' } },
  rohan: { skin: '#b4774f', hair: '#141414', top: '#e8603c', legs: '#1e1e24', extras: ['tie'], extraColors: { tie: '#f5f5f5' } },
  kavya: { skin: '#c98d66', hair: '#2b1a10', top: '#a21caf', legs: '#2a2a2a', extras: ['longHair', 'sash'], extraColors: { hair_long: '#2b1a10', sash: '#f0abfc' } },
  vikram: { skin: '#9f6844', hair: '#1a1a1a', top: '#6b6f2a', legs: '#25251f', extras: ['beard'], extraColors: { beard: '#1a1a1a' } },
  neha: { skin: '#cf9670', hair: '#2b1a10', top: '#7e22ce', legs: '#262626', extras: ['bun', 'headset'], extraColors: { hair_bun: '#2b1a10', headset_band: '#222222', headset_ear: '#222222', headset_mic: '#333333' } },
  sana: { skin: '#c08560', hair: '#1c1410', top: '#6b4423', legs: '#2a2420', extras: ['collar', 'briefcase'], extraColors: { collar: '#f5f5f5', briefcase: '#4a2f1a' } },
};

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Outward-facing (counter-clockwise from outside) triangles of an 8-vertex box.
const BOX_INDICES = [4, 5, 6, 4, 6, 7, 1, 0, 3, 1, 3, 2, 5, 1, 2, 5, 2, 6, 0, 4, 7, 0, 7, 3, 7, 6, 2, 7, 2, 3, 0, 1, 5, 0, 5, 4];

function boxVertices([[x0, y0, z0], [x1, y1, z1]]) {
  return [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1];
}

/** Minimal GLB writer: one node + mesh per part, POSITION/COLOR_0/indices only. */
function writeGlb(parts) {
  const chunks = [];
  let byteLength = 0;
  const bufferViews = [];
  const accessors = [];
  const add = (typed, target) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, target });
    chunks.push(bytes, Buffer.alloc(pad));
    byteLength += bytes.length + pad;
    return bufferViews.length - 1;
  };

  const meshes = [];
  const nodes = [];
  for (const { name, box, color } of parts) {
    const pos = new Float32Array(boxVertices(box));
    const [r, g, b] = hexToRgb(color);
    const col = new Float32Array(Array.from({ length: 8 }, () => [r, g, b]).flat());
    const idx = new Uint16Array(BOX_INDICES);
    const posAcc = accessors.push({ bufferView: add(pos, 34962), componentType: 5126, count: 8, type: 'VEC3', min: box[0], max: box[1] }) - 1;
    const colAcc = accessors.push({ bufferView: add(col, 34962), componentType: 5126, count: 8, type: 'VEC3' }) - 1;
    const idxAcc = accessors.push({ bufferView: add(idx, 34963), componentType: 5123, count: idx.length, type: 'SCALAR' }) - 1;
    meshes.push({ name, primitives: [{ attributes: { POSITION: posAcc, COLOR_0: colAcc }, indices: idxAcc }] });
    nodes.push({ name, mesh: meshes.length - 1 });
  }

  const json = {
    asset: { version: '2.0', generator: 'bharat-ai-office generate.mjs' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(json));
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8);
  const chunkHeader = (len, type) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(len, 0);
    h.writeUInt32LE(type, 4);
    return h;
  };
  return Buffer.concat([header, chunkHeader(jsonBuf.length, 0x4e4f534a), jsonBuf, chunkHeader(bin.length, 0x004e4942), bin]);
}

for (const [id, c] of Object.entries(CHARACTERS)) {
  const base = {
    leg_l: c.legs, leg_r: c.legs, torso: c.top, arm_l: c.top, arm_r: c.top, head: c.skin,
    hair_top: c.hair, hair_back: c.hair, hair_side_l: c.hair, hair_side_r: c.hair,
  };
  const parts = Object.entries(RIG).map(([name, box]) => ({ name, box, color: base[name] }));
  for (const extra of c.extras) {
    for (const [name, box] of Object.entries(ACCESSORY[extra])) parts.push({ name, box, color: c.extraColors[name] });
  }
  const glb = writeGlb(parts);
  fs.writeFileSync(path.join(publicDir, `${id}.glb`), glb);
  const srcDir = path.join(here, id);
  fs.mkdirSync(srcDir, { recursive: true });
  fs.writeFileSync(path.join(srcDir, `${id}.glb`), glb);
  console.log(`${id}.glb  ${parts.length} parts  ${glb.length} bytes`);
}
