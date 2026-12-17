// 좌표 변환 스크립트 (카카오 로컬 API)
// data.js의 축제·전통시장·관광지를 위도/경도로 변환해 '좌표결과.csv'로 저장합니다.
//
// 사용법 (프로젝트 폴더에서):
//   node scripts/geocode.mjs            전체 변환
//   node scripts/geocode.mjs --limit 10 종류별 10개씩만 테스트
//
// REST API 키는 .env의 KAKAO_REST_API_KEY에서 읽습니다. (GitHub에 올라가지 않음)
// 한 번 조회한 결과는 scripts/.geocode-cache.json에 저장되어, 다시 실행해도 API를 또 쓰지 않습니다.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_FILE = path.join(ROOT, 'scripts', '.geocode-cache.json');
const OUT_FILE = path.join(ROOT, '좌표결과.csv');

// ---------- 설정 읽기 ----------
function readKey() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) fail('.env 파일이 없습니다.');
  const line = fs.readFileSync(envPath, 'utf8').split(/\r?\n/).find(l => l.startsWith('KAKAO_REST_API_KEY='));
  const key = line ? line.slice('KAKAO_REST_API_KEY='.length).trim().replace(/^["']|["']$/g, '') : '';
  if (!key || key.includes('여기에')) fail('.env에 KAKAO_REST_API_KEY가 아직 입력되지 않았습니다.');
  return key;
}

function loadData() {
  const ctx = {};
  vm.createContext(ctx);
  const src = fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8')
    .replace(/^const (\w+_DATA)\s*=/gm, 'globalThis.$1 =');
  vm.runInContext(src, ctx);
  return { festivals: ctx.FESTIVALS_DATA, markets: ctx.MARKETS_DATA, tourists: ctx.TOURISTS_DATA };
}

function fail(msg) {
  console.error('❌ ' + msg);
  process.exit(1);
}

// ---------- 검색어 정리 ----------
// "금성관 및 나주향교 일원" → "금성관"
export function cleanLocation(loc = '') {
  return loc
    .split(/,| 및 |·|\/| 등 /)[0]
    .replace(/\(.*?\)/g, '')
    .replace(/\s*(일원|일대|주변|등|앞|광장)\s*$/, '')
    .trim();
}

// "자유로122(산정동)" → "자유로 122"
function cleanAddress(addr = '') {
  return addr
    .replace(/\(.*?\)/g, '')
    .replace(/\s+외\s*$/, '')
    .replace(/([가-힣])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function fullAddress(region, addr) {
  let a = cleanAddress(addr);
  if (!a.startsWith('전라남도') && !a.startsWith('전남')) {
    if (!a.startsWith(region)) a = `${region} ${a}`;
    a = `전남 ${a}`;
  }
  return a;
}

// ---------- 카카오 API ----------
let KEY;
let cache = {};
let apiCalls = 0;

async function kakao(kind, query) {
  const cacheKey = `${kind}:${query}`;
  if (cacheKey in cache) return cache[cacheKey];
  const url = kind === 'address'
    ? `https://dapi.kakao.com/v2/local/search/address.json?query=${encodeURIComponent(query)}&size=5`
    : `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(query)}&size=5`;
  await new Promise(r => setTimeout(r, 80)); // 과도한 호출 방지
  const res = await fetch(url, { headers: { Authorization: `KakaoAK ${KEY}` } });
  apiCalls++;
  if (!res.ok) {
    const body = await res.text();
    saveCache();
    if (res.status === 401) fail('키가 거부되었습니다(401). REST API 키가 맞는지 확인하세요.');
    if (res.status === 403) fail('권한이 없습니다(403). 카카오 앱에서 [카카오맵] 사용 설정이 ON인지 확인하세요.\n' + body);
    if (body.includes('-10')) fail('무료 쿼터를 모두 사용했습니다. 내일 다시 실행하면 이어서 진행됩니다.');
    fail(`API 오류 ${res.status}: ${body}`);
  }
  const json = await res.json();
  const docs = (json.documents || []).map(d => ({
    lat: Number(d.y),
    lng: Number(d.x),
    name: d.place_name || '',
    address: d.road_address_name || d.address_name || (d.road_address && d.road_address.address_name) || '',
    jibun: d.address_name || '',
  }));
  cache[cacheKey] = docs;
  return docs;
}

function saveCache() {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
}

// 결과 주소가 해당 시·군 안에 있는지
function inRegion(doc, region) {
  const short = region.replace(/(시|군)$/, '');
  const text = `${doc.address} ${doc.jibun}`;
  return text.includes(region) || text.includes(short + ' ') || text.includes(short + '시') || text.includes(short + '군');
}

const inJeonnam = d => /전남|전라남도|광주/.test(`${d.address} ${d.jibun}`);

// accept: 결과가 맞는지 판단하는 조건 (기본: 해당 시·군 안)
async function tryQuery(kind, query, region, accept = d => inRegion(d, region)) {
  if (!query) return null;
  const docs = await kakao(kind, query);
  const hit = docs.find(accept);
  return hit ? { ...hit, method: kind === 'address' ? '주소' : '키워드', query } : null;
}

// "진상5일" → "진상5일시장", "함평시장" → 그대로
function marketName(name) {
  const n = name.replace(/\(.*?\)/g, '').replace(/\s+/g, '');
  return /시장$/.test(n) ? n : `${n}시장`;
}

// ---------- 종류별 변환 규칙 ----------
async function geocodeItem(item) {
  const r = item.region;
  const steps = [];

  if (item.type === 'tourist') {
    const nm = item.name.replace(/\(.*?\)/g, '').trim();
    // 관광지 주소는 원본에 명시된 것이라, 시·군이 달라도(예: 진도대교 주소가 해남) 전남 안이면 인정
    steps.push(['address', fullAddress(r, item.address), inJeonnam]);
    steps.push(['keyword', `${r} ${nm}`]);
    const nmKey = nm.replace(/\s/g, '').slice(0, 3);
    steps.push(['keyword', nm, d => inJeonnam(d) && d.name.replace(/\s/g, '').includes(nmKey)]);
  } else if (item.type === 'market') {
    const mn = marketName(item.name);
    const stem = mn.replace(/(전통|재래|상설|정기)?시장$/, '').replace(/\d+일$/, '').slice(0, 2);
    const isMarket = d => inRegion(d, r) && /시장|장터/.test(d.name) && d.name.replace(/\s/g, '').includes(stem);
    steps.push(['address', fullAddress(r, item.address)]);
    steps.push(['keyword', `${r} ${mn}`, isMarket]);
    steps.push(['keyword', `${item.region_short} ${mn}`, isMarket]);
  } else if (item.type === 'festival') {
    const paren = (item.location.match(/\((.*?)\)/) || [])[1];
    if (paren && /[로길]\s*\d|[리동]\s*\d/.test(paren)) steps.push(['address', paren]);
    const loc = cleanLocation(item.location);
    if (/^관내/.test(loc)) steps.length = 0; // 장소 미정
    else if (/[읍면동]$/.test(loc)) {
      // "구례읍"처럼 행정구역이면 키워드(임의의 가게)보다 행정구역 중심 좌표가 정확함
      steps.push(['address', `전남 ${r} ${loc}`]);
      steps.push(['keyword', `${r} ${loc}`]);
    } else {
      steps.push(['keyword', `${r} ${loc}`]);
      steps.push(['address', `전남 ${r} ${loc}`]);
    }
    if (steps.length) {
      steps.push(['keyword', `${item.region_short} ${loc}`]);
      steps.push(['keyword', loc, inJeonnam]);
    }
  }

  // 축제는 앞의 두 방법이 기본, 관광지·시장은 첫 번째(주소)가 기본
  const primaryCount = item.type === 'festival' ? Math.max(steps.length - 1, 0) : 1;
  for (const [idx, [kind, q, accept]] of steps.entries()) {
    const hit = await tryQuery(kind, q, r, accept);
    if (hit) {
      const notes = [];
      if (idx >= primaryCount) notes.push('대체검색');
      if (item.type === 'festival' && /(일원|일대)/.test(item.location)) notes.push('넓은범위');
      if (item.type === 'festival' && /[읍면동]$/.test(cleanLocation(item.location))) notes.push('읍면단위');
      return { ...hit, notes };
    }
  }

  // 마지막 수단: 시·군청 위치 (반드시 확인 필요)
  const center = await tryQuery('keyword', `${r}청`, r);
  if (center) return { ...center, method: '시군청대체', notes: ['위치못찾음'] };
  return { lat: '', lng: '', name: '', address: '', method: '실패', query: '', notes: ['위치못찾음'] };
}

// ---------- 실행 ----------
function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function main() {
  KEY = readKey();
  if (fs.existsSync(CACHE_FILE)) cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));

  const limitIdx = process.argv.indexOf('--limit');
  const limit = limitIdx > -1 ? Number(process.argv[limitIdx + 1]) : Infinity;

  const { festivals, markets, tourists } = loadData();
  const items = [festivals, markets, tourists].flatMap(list => list.slice(0, limit));
  const TYPE_KO = { festival: '축제', market: '전통시장', tourist: '관광지' };

  const rows = [];
  let i = 0;
  for (const item of items) {
    i++;
    const g = await geocodeItem(item);
    const needsCheck = g.notes.some(n => ['대체검색', '읍면단위', '위치못찾음'].includes(n));
    rows.push([
      item.id, TYPE_KO[item.type], item.region, item.name,
      item.type === 'festival' ? item.location : item.address,
      g.lat, g.lng, g.name, g.address, g.method, g.query,
      needsCheck ? 'O' : '', g.notes.join(' '),
    ]);
    if (i % 50 === 0) { process.stdout.write(`  ${i}/${items.length}\n`); saveCache(); }
  }
  saveCache();

  const header = ['id', '종류', '시군', '이름', '원본주소/장소', '위도', '경도', '찾은장소명', '찾은주소', '변환방식', '사용검색어', '확인필요', '비고'];
  const csv = '﻿' + [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  fs.writeFileSync(OUT_FILE, csv);

  const count = (fn) => rows.filter(fn).length;
  console.log(`\n✅ 완료: ${rows.length}곳 → 좌표결과.csv  (이번 실행 API 호출 ${apiCalls}회)`);
  for (const t of ['축제', '전통시장', '관광지']) {
    const sub = rows.filter(r => r[1] === t);
    if (!sub.length) continue;
    console.log(`  ${t}: ${sub.length}곳 중 확인필요 ${sub.filter(r => r[11] === 'O').length}곳, 실패 ${sub.filter(r => r[9] === '실패').length}곳`);
  }
  console.log(`  시군청으로 대체: ${count(r => r[9] === '시군청대체')}곳`);
}

main().catch(e => fail(e.stack || e.message));
