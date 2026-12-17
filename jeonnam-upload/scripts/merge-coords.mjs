// 좌표결과.csv의 위도/경도를 data.js의 각 항목에 lat, lng로 넣습니다.
// CSV에서 좌표를 직접 고친 뒤 다시 실행하면 data.js에 반영됩니다.
//   node scripts/merge-coords.mjs

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseCsvLine(line) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

const csv = fs.readFileSync(path.join(ROOT, '좌표결과.csv'), 'utf8').replace(/^﻿/, '');
const [header, ...lines] = csv.split(/\r?\n/).filter(Boolean).map(parseCsvLine);
const col = name => header.indexOf(name);
const coords = new Map();
for (const r of lines) {
  const lat = parseFloat(r[col('위도')]);
  const lng = parseFloat(r[col('경도')]);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    coords.set(r[col('id')], { lat: +lat.toFixed(6), lng: +lng.toFixed(6), approx: r[col('확인필요')] === 'O' });
  }
}

const dataPath = path.join(ROOT, 'data.js');
const src = fs.readFileSync(dataPath, 'utf8');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src.replace(/^const (\w+_DATA)\s*=/gm, 'globalThis.$1 ='), ctx);

const names = ['FESTIVALS_DATA', 'MARKETS_DATA', 'TOURISTS_DATA'];
let merged = 0, missing = 0;
for (const n of names) {
  for (const item of ctx[n]) {
    delete item.lat; delete item.lng; delete item.geo_approx;
    const c = coords.get(item.id);
    if (c) {
      item.lat = c.lat;
      item.lng = c.lng;
      if (c.approx) item.geo_approx = true; // 대략적인 위치(확인 필요)
      merged++;
    } else missing++;
  }
}

const headerComment = src.split('\n')[0].startsWith('//') ? src.split('\n')[0] + '\n' : '';
const out = headerComment + names.map(n => `const ${n} = ${JSON.stringify(ctx[n], null, 2)};`).join('\n') + '\n';
fs.writeFileSync(dataPath, out);
console.log(`✅ data.js에 좌표 반영: ${merged}곳 (좌표 없음 ${missing}곳)`);
