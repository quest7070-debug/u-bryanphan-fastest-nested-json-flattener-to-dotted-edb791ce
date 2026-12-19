// Comma-Slice: intern dotted columns once, keep each row sparse, then
// emit sorted rows as runs of commas between the cells that exist.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const file = readdirSync(inDir).find((f) => f.endsWith('.in'));
const id = file.slice(0, -3);
const rows = JSON.parse(readFileSync(inDir + '/' + file, 'utf8'));

// Path trie: each node caches its children and (for leaves) its column
// index, so repeated row shapes never rebuild or re-hash a dotted name.
const colNames = [];
const colByName = Object.create(null);
const root = { ch: Object.create(null), idx: -1, name: '' };
const sparse = new Array(rows.length);
const NEED = /[",\n\r]/;

function cell(v) {
  if (v === null) return '';
  const t = typeof v;
  if (t === 'string') return NEED.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v;
  if (t === 'number' || t === 'boolean') return String(v);
  const s = JSON.stringify(v); // array
  return NEED.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
}

function walk(obj, node, out) {
  for (const k in obj) {
    let child = node.ch[k];
    if (child === undefined) {
      child = { ch: Object.create(null), idx: -1, name: node === root ? k : node.name + '.' + k };
      node.ch[k] = child;
    }
    const v = obj[k];
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      walk(v, child, out);
    } else {
      if (child.idx < 0) {
        // A dotted key and the same nested path are one column: a leaf
        // reached by a different route may already own this name.
        const existing = colByName[child.name];
        if (existing !== undefined) child.idx = existing;
        else { child.idx = colNames.length; colByName[child.name] = child.idx; colNames.push(child.name); }
      }
      out.push(child.idx, cell(v));
    }
  }
}

for (let r = 0; r < rows.length; r++) {
  const out = [];
  walk(rows[r], root, out);
  sparse[r] = out;
}

const order = colNames.map((n, i) => i).sort((a, b) =>
  colNames[a] < colNames[b] ? -1 : colNames[a] > colNames[b] ? 1 : 0);
const remap = new Int32Array(colNames.length);
for (let i = 0; i < order.length; i++) remap[order[i]] = i;
const ncols = colNames.length;

const parts = [];
parts.push(order.map((i) => {
  const n = colNames[i];
  return NEED.test(n) ? '"' + n.replaceAll('"', '""') + '"' : n;
}).join(',') + '\n');

const commas = ','.repeat(Math.max(ncols, 1));
for (let r = 0; r < sparse.length; r++) {
  const out = sparse[r];
  if (out.length === 0) { parts.push(commas.slice(0, Math.max(ncols - 1, 0)) + '\n'); continue; }
  // sort pairs by remapped index (insertion sort: rows are usually near-sorted)
  for (let i = 2; i < out.length; i += 2) {
    const idx = out[i], val = out[i + 1];
    let j = i - 2;
    while (j >= 0 && remap[out[j]] > remap[idx]) {
      out[j + 2] = out[j]; out[j + 3] = out[j + 1]; j -= 2;
    }
    out[j + 2] = idx; out[j + 3] = val;
  }
  let line = '';
  let prev = -1;
  for (let i = 0; i < out.length; i += 2) {
    const pos = remap[out[i]];
    line += commas.slice(0, prev < 0 ? pos : pos - prev) + out[i + 1];
    prev = pos;
  }
  line += commas.slice(0, ncols - 1 - prev) + '\n';
  parts.push(line);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(outDir + '/' + id + '.out', parts.join(''));
